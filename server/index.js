// ============================================================
// F.R.M.S. Backend API Server
// Express.js + Prisma ORM + MySQL
// ============================================================

import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { PrismaClient } from '@prisma/client';
import { withNotificationMailer, sendEmail, getSmtpConfig } from '../lib/mailer.js';
import { buildAccountCreatedEmail, buildAccountVerifiedEmail } from '../lib/accountEmails.js';
import { parseOrganizationNames } from '../lib/rosterScopes.js';
import { getSmsConfig, sendFieldStaffSms } from '../lib/smsNotifier.js';
import { expireOverduePendingReservations, isReservationExpired } from '../lib/expirationUtils.js';
import { cancelReservation } from '../lib/cancellationUtils.js';
import { registerCollaborationRoutes } from './features/collaboration.js';
import { registerRosterRoutes } from './features/roster.js';
import { loadLiveOrgDirectory, registerOrgDirectoryRoutes } from './features/orgDirectory.js';
import { getUnlockableStages, isWorkflowComplete, getInitialStageStatus } from '../lib/workflowRules.js';
import { resolveSponsorRouting, resolveStudentBookingIdentity } from '../lib/sponsorRoutingUtils.js';
import {
  canPerformVipOverride,
  findAllBookingConflicts,
  preemptConflictingReservations,
} from '../lib/vipOverrideUtils.js';
import {
  authenticatePasswordUser,
  ensureDemoGuestAccounts,
  normalizeEmail,
} from '../lib/authUtils.js';
import {
  applyEquipmentRequestUpdate,
  computeInventoryAvailability,
  formatResourceConflictMessage,
  getUsableResourceQuantity,
  resolveRequestedResources,
  validateResourceAvailability,
} from '../lib/resourceAvailabilityUtils.js';
import {
  normalizeLocationAllocations,
  rollupResourceFromAllocations,
} from '../lib/resourceAllocationUtils.js';
import {
  SAFE_USER_SELECT,
  canCreatePrivilegedUser,
  canManageBlockedDates,
  canManagePaymentsAsStaff,
  canManageResourceRecord,
  canManageResources,
  canUserActOnWorkflowStage,
  isAccountingStaffUser,
  isGbmoAdminUser,
  isGlobalAdminUser,
} from '../lib/rbacUtils.js';
import {
  doesBlockApplyToEventCategory,
  formatBlockedEventTypesLabel,
  normalizeBlockedEventTypes,
  resolveBookingEventCategory,
} from '../lib/blockedDateUtils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const rawPrisma = new PrismaClient();
const prisma = withNotificationMailer(rawPrisma);
const app = express();
const PORT = process.env.PORT || 3001;
const JWT_SECRET = process.env.JWT_SECRET || 'freas-unc-secret-key-2026';

export function isComputerLabFacility(name) {
  return /computer lab|gh\s*(20|22|23|26|27|28|32|34|35)|\bams\b|\bam\b/i.test(String(name || ''));
}

// Middleware
app.use(cors());
app.use(express.json({ limit: '8mb' }));

// Serve the built React frontend & static assets
app.use('/venues', express.static(path.join(__dirname, '..', 'public', 'venues')));
app.use('/uploads', express.static(path.join(__dirname, '..', 'public', 'uploads')));
app.use(express.static(path.join(__dirname, '..', 'dist')));

// ============================================================
// AUTH MIDDLEWARE
// ============================================================

async function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.status(401).json({ error: 'Access token required' });

  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET);
  } catch {
    return res.status(403).json({ error: 'Invalid or expired token' });
  }

  try {
    const dbUser = decoded?.id
      ? await prisma.user.findUnique({ where: { id: String(decoded.id) }, select: SAFE_USER_SELECT })
      : decoded?.email
        ? await prisma.user.findUnique({ where: { email: String(decoded.email).trim().toLowerCase() }, select: SAFE_USER_SELECT })
        : null;

    if (!dbUser) {
      return res.status(401).json({ error: 'Account no longer exists' });
    }
    const status = String(dbUser.status || 'active').toLowerCase();
    if (status !== 'active') {
      return res.status(403).json({
        error: `Account (${dbUser.email}) is currently "${status.replace(/_/g, ' ')}". Only active users are allowed.`,
      });
    }

    req.user = {
      ...dbUser,
      isEndorsed: Boolean(decoded.isEndorsed),
    };
    next();
  } catch (err) {
    console.error('Auth middleware DB check error:', err);
    return res.status(500).json({ error: 'Authentication check failed' });
  }
}

async function resolveOptionalActor(req) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const dbUser = decoded?.id
      ? await prisma.user.findUnique({ where: { id: String(decoded.id) }, select: SAFE_USER_SELECT })
      : decoded?.email
        ? await prisma.user.findUnique({ where: { email: String(decoded.email).trim().toLowerCase() }, select: SAFE_USER_SELECT })
        : null;
    if (!dbUser || String(dbUser.status || 'active').toLowerCase() !== 'active') return null;
    return { ...dbUser, isEndorsed: Boolean(decoded.isEndorsed) };
  } catch {
    return null;
  }
}

// Helper: Safely write a row to AuditLog (Activity Logs)
async function logActivity(prismaClient, { action, entityType, entityId, oldValue, newValue, performedBy, userId }) {
  try {
    let resolvedUserId = userId;
    if (!resolvedUserId && performedBy) {
      const u = await prismaClient.user.findUnique({ where: { email: String(performedBy) }, select: { id: true } });
      resolvedUserId = u?.id;
    }
    if (!resolvedUserId) return;
    await prismaClient.auditLog.create({
      data: {
        action: String(action || 'SYSTEM_EVENT'),
        entityType: String(entityType || 'System'),
        entityId: String(entityId || ''),
        oldValue: oldValue !== undefined && oldValue !== null ? (typeof oldValue === 'string' ? oldValue : JSON.stringify(oldValue)) : null,
        newValue: newValue !== undefined && newValue !== null ? (typeof newValue === 'string' ? newValue : JSON.stringify(newValue)) : null,
        performedBy: String(performedBy || 'system'),
        userId: resolvedUserId,
      },
    });
  } catch (err) {
    console.error('AuditLog write warning:', err?.message || err);
  }
}

// Helper: Ensure only active, verified accounts can perform transactions
async function checkUserActiveForTransaction(prismaClient, emailOrId) {
  if (!emailOrId) return { ok: false, error: 'User identity is required to perform this transaction.' };
  const byEmail = String(emailOrId).includes('@');
  const user = await prismaClient.user.findUnique({
    where: byEmail ? { email: String(emailOrId).trim().toLowerCase() } : { id: String(emailOrId) },
    select: { id: true, email: true, role: true, status: true, isVerified: true, name: true },
  });
  if (!user) return { ok: false, error: `User "${emailOrId}" not found.` };
  const status = String(user.status || 'active').toLowerCase();
  if (status !== 'active') {
    return {
      ok: false,
      error: `Account (${user.email}) is currently "${status.replace(/_/g, ' ')}". Only active users are allowed to perform transactions.`,
    };
  }
  if (!user.isVerified && String(user.role || '').toLowerCase() !== 'guest') {
    return {
      ok: false,
      error: `Account (${user.email}) is not yet verified. Only verified active users can perform transactions.`,
    };
  }
  return { ok: true, user };
}

// ============================================================
// AUTH ROUTES
// ============================================================

async function handleLoginRequest(req, res) {
  try {
    const { email, password, endorsementCode, role } = req.body;

    // ── ENDORSEMENT CODE LOGIN (Temporary Approver Dashboard) ──────────
    if (endorsementCode) {
      const normalizedCode = String(endorsementCode).trim().toUpperCase();
      const endorsedUser = await prisma.user.findFirst({
        where: { temporaryCode: normalizedCode }
      });

      if (!endorsedUser) {
        return res.status(401).json({ error: 'Invalid endorsement code. Please check the code sent to your Gmail.' });
      }

      if (String(endorsedUser.status || 'active').toLowerCase() !== 'active') {
        return res.status(403).json({ error: 'This account is inactive or temporarily disabled. Only active users can perform transactions.' });
      }

      if (endorsedUser.codeExpiresAt && new Date(endorsedUser.codeExpiresAt) < new Date()) {
        return res.status(401).json({ error: 'This endorsement code has expired. Please request a new code from your assigning head.' });
      }

      // Verify that the email entered (if provided) matches the specific assigned user!
      if (email && String(email).trim()) {
        const enteredEmail = String(email).trim().toLowerCase();
        const allowedEmails = [
          endorsedUser.email?.toLowerCase(),
          endorsedUser.endorsedTargetEmail?.toLowerCase(),
        ].filter(Boolean);

        if (!allowedEmails.includes(enteredEmail)) {
          return res.status(403).json({
            error: 'This endorsement code is assigned exclusively to another user and cannot be used with this email address.'
          });
        }
      }

      // Fetch the delegating approver so the temporary dashboard inherits their exact approval authority
      let delegator = null;
      if (endorsedUser.endorsedByFacultyId) {
        delegator = await prisma.user.findUnique({ where: { id: endorsedUser.endorsedByFacultyId } });
      }

      const effectiveRole = endorsedUser.endorsedByRole || delegator?.role || endorsedUser.role;
      const effectiveSubtype = endorsedUser.endorsedBySubtype || delegator?.subtype || endorsedUser.subtype;
      const effectiveDepartment = endorsedUser.endorsedByDepartment || delegator?.department || endorsedUser.department;
      const endorsedByName = endorsedUser.endorsedByName || delegator?.name || 'Approving Head';
      const endorsedByEmail = endorsedUser.endorsedByEmail || delegator?.email || '';

      const sessionUser = {
        id: endorsedUser.id,
        name: endorsedUser.name,
        email: endorsedUser.email,
        role: effectiveRole,
        subtype: effectiveSubtype,
        department: effectiveDepartment,
        organizations: endorsedUser.organizations || null,
        idNumber: endorsedUser.idNumber || null,
        isEndorsed: true,
        endorsedByName,
        endorsedByEmail,
        endorsedByRole: effectiveRole,
        endorsedBySubtype: effectiveSubtype,
        endorsedByDepartment: effectiveDepartment,
        originalRole: endorsedUser.role,
        originalSubtype: endorsedUser.subtype,
        originalDepartment: endorsedUser.department,
        codeExpiresAt: endorsedUser.codeExpiresAt,
      };

      const token = jwt.sign(sessionUser, JWT_SECRET, { expiresIn: '24h' });

      return res.json({
        token,
        user: sessionUser,
      });
    }

    // ── STANDARD EMAIL + PASSWORD LOGIN ────────────────────────────────
    // Allow official CFO email alias from interview notes to resolve to the demo CFO account when absent
    let loginEmail = email;
    const lowerLogin = String(email || '').trim().toLowerCase();
    if (['sheryl.bascuña@unc.edu.ph', 'sheryl.bascuna@unc.edu.ph'].includes(lowerLogin)) {
      const directMatch = await prisma.user.findUnique({ where: { email: lowerLogin }, select: { id: true } });
      if (!directMatch) {
        loginEmail = 'accountant@unc.edu.ph';
      }
    }

    const authResult = await authenticatePasswordUser({
      prisma,
      bcrypt,
      email: loginEmail,
      password,
      role,
    });
    if (!authResult.ok) {
      return res.status(authResult.status).json({ error: authResult.error });
    }
    const { user } = authResult;

    const sessionUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      subtype: user.subtype,
      department: user.department,
      organizations: user.organizations || null,
      idNumber: user.idNumber || null,
      status: user.status || 'active',
      isSuperUser: Boolean(user.isSuperUser || user.subtype === 'global_admin'),
      createdAt: user.createdAt,
      isEndorsed: false,
    };

    const token = jwt.sign(sessionUser, JWT_SECRET, { expiresIn: '8h' });

    await logActivity(prisma, {
      action: 'USER_LOGIN',
      entityType: 'User',
      entityId: user.id,
      newValue: { email: user.email, role: user.role, subtype: user.subtype || null },
      performedBy: user.email,
      userId: user.id,
    });

    res.json({
      token,
      user: sessionUser,
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

// POST /api/auth/login
app.post('/api/auth/login', handleLoginRequest);

// POST /api/login (alternative short path)
app.post('/api/login', handleLoginRequest);

// POST /api/auth/change-password - Logged-in password update
app.post('/api/auth/change-password', authenticateToken, async (req, res) => {
  try {
    if (req.user?.isEndorsed) {
      return res.status(403).json({ error: 'Temporary endorsed sessions cannot change the delegator password.' });
    }
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current password and new password are required.' });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters long.' });
    }
    if (String(newPassword) === String(currentPassword)) {
      return res.status(400).json({ error: 'New password must be different from your current password.' });
    }

    const user = req.user?.id
      ? await prisma.user.findUnique({ where: { id: req.user.id } })
      : await prisma.user.findUnique({ where: { email: normalizeEmail(req.user?.email) } });

    if (!user) {
      return res.status(404).json({ error: 'User account not found.' });
    }

    const matches = await bcrypt.compare(String(currentPassword), user.passwordHash);
    if (!matches) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }

    const passwordHash = await bcrypt.hash(String(newPassword), 10);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    await logActivity(prisma, {
      action: 'PASSWORD_CHANGED',
      entityType: 'User',
      entityId: user.id,
      newValue: { email: user.email },
      performedBy: user.email,
      userId: user.id,
    });

    res.json({ ok: true, message: 'Password updated successfully.' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ error: 'Failed to update password.' });
  }
});


// POST /api/users - Registration & User Creation Endpoint
app.post('/api/users', async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      role,
      subtype: requestedSubtype,
      department,
      idNumber,
      organizations,
      isVerified,
    } = req.body;

    const normalizedEmail = normalizeEmail(email);

    if (!name || !normalizedEmail || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }

    // Check if user exists
    const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existingUser) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    // Hash the password
    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    const normalizedRole = (role || 'student').trim().toLowerCase();
    const actor = await resolveOptionalActor(req);
    const isPrivilegedCreator = canCreatePrivilegedUser(actor);

    // Public self-registration is strictly limited to student or external guest accounts
    if (!isPrivilegedCreator) {
      if (!['student', 'guest'].includes(normalizedRole)) {
        return res.status(403).json({
          error: 'Public registration is restricted to Student and External Guest accounts. Staff/Admin accounts must be created by an authorized administrator.',
        });
      }
    }

    // Default subtype mapping for new users when not explicitly provided
    let subtype = requestedSubtype || undefined;
    if (!subtype) {
      if (normalizedRole === 'student') subtype = 'college';
      if (normalizedRole === 'faculty') subtype = 'regular';
      if (normalizedRole === 'staff') subtype = 'technical';
    }

    // Only Global Admin may create a global_admin / super-user account
    const requestedGlobalSuper = Boolean(req.body.isSuperUser || (normalizedRole === 'admin' && String(subtype || '').toLowerCase() === 'global_admin'));
    if (requestedGlobalSuper && !isGlobalAdminUser(actor)) {
      return res.status(403).json({
        error: 'Only a Global Administrator can assign global_admin or super-user privileges.',
      });
    }

    // Student self-signups ALWAYS start unverified until verified by their Dean / Org Adviser / Unit Head
    const effectiveVerified = isPrivilegedCreator
      ? typeof isVerified === 'boolean'
        ? isVerified
        : normalizedRole === 'guest'
      : normalizedRole === 'guest';

    const effectiveStatus = isPrivilegedCreator ? (req.body.status || 'active') : 'active';
    const isGlobalSuper = isGlobalAdminUser(actor) ? requestedGlobalSuper : false;
    const effectivePerformedBy = actor ? actor.email : normalizedEmail;

    // Create the user
    const newUser = await prisma.user.create({
      data: {
        name,
        email: normalizedEmail,
        passwordHash,
        role: normalizedRole,
        subtype: subtype || null,
        department: department || 'Unassigned',
        ...(idNumber !== undefined && { idNumber: idNumber || null }),
        ...(organizations !== undefined && { organizations: organizations || null }),
        isVerified: effectiveVerified,
        status: effectiveStatus,
        isSuperUser: isGlobalSuper,
      }
    });

    await logActivity(prisma, {
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: newUser.id,
      newValue: { email: newUser.email, name: newUser.name, role: newUser.role, subtype: newUser.subtype, status: newUser.status, isSuperUser: newUser.isSuperUser },
      performedBy: effectivePerformedBy,
      userId: actor ? actor.id : newUser.id,
    });

    const isAdminCreated = Boolean(
      isPrivilegedCreator && (
        req.body.sendCredentialsEmail === true ||
        (actor && normalizeEmail(actor.email) !== normalizedEmail)
      ),
    );

    let emailDelivery = null;
    if (isAdminCreated) {
      try {
        const primaryOrg = parseOrganizationNames(newUser.organizations)[0] || '';
        const emailContent = buildAccountCreatedEmail({
          name: newUser.name,
          email: normalizedEmail,
          temporaryPassword: password,
          createdBy: req.body.performedBy,
          organization: primaryOrg,
          department: newUser.department,
        });
        emailDelivery = await sendEmail({
          to: normalizedEmail,
          ...emailContent,
        });
      } catch (mailErr) {
        console.error('[MAILER] Account-created email error:', mailErr?.message || mailErr);
        emailDelivery = { sent: false, reason: mailErr?.message || 'send_failed' };
      }
    }

    res.status(201).json({
      message: 'Account created successfully',
      id: newUser.id,
      name: newUser.name,
      email: newUser.email,
      role: newUser.role,
      subtype: newUser.subtype,
      department: newUser.department,
      idNumber: newUser.idNumber,
      organizations: newUser.organizations,
      isVerified: newUser.isVerified,
      status: newUser.status,
      isSuperUser: newUser.isSuperUser,
      createdAt: newUser.createdAt,
      emailDelivery,
      user: {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
        subtype: newUser.subtype,
        department: newUser.department,
      }
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Failed to create account' });
  }
});
// ============================================================
// ENDORSEMENTS & TEMPORARY APPROVER DELEGATION ROUTES
// ============================================================

// Helper: check if a user is an approver who can delegate/endorse someone
function isApproverUser(user) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'faculty' && user.subtype !== 'advisor') return true;
  if (user.role === 'staff' && ['ict_head', 'ict_tech_head', 'ict_supervisor', 'lab_custodian', 'mechanical_engineer', 'safety_officer', 'venue_coordinator', 'accountant', 'sports_development_office'].includes(user.subtype || '')) return true;
  return false;
}

// GET /api/endorsements - List active endorsements & eligible assignable users for the current approver
app.get('/api/endorsements', authenticateToken, async (req, res) => {
  try {
    const delegator = await prisma.user.findUnique({ where: { email: req.user.email } });
    if (!delegator || !isApproverUser(delegator)) {
      return res.status(403).json({ error: 'Only approving officials can manage endorsements' });
    }

    // Fetch endorsements created by this specific approver
    const endorsements = await prisma.user.findMany({
      where: {
        endorsedByFacultyId: delegator.id,
        temporaryCode: { not: null },
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        subtype: true,
        department: true,
        temporaryCode: true,
        codeExpiresAt: true,
        endorsedByName: true,
        endorsedByEmail: true,
        endorsedByRole: true,
        endorsedBySubtype: true,
        endorsedByDepartment: true,
        endorsedTargetEmail: true,
      },
      orderBy: { updatedAt: 'desc' },
    });

    // Fetch eligible faculty/staff that this approver can assign to approve on their behalf
    const allStaffAndFaculty = await prisma.user.findMany({
      where: {
        id: { not: delegator.id },
        role: { in: ['faculty', 'staff'] },
        NOT: { email: { endsWith: '@freas.tmp' } },
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        subtype: true,
        department: true,
      },
      orderBy: [{ department: 'asc' }, { name: 'asc' }],
    });

    // Prioritize/filter eligible users based on the delegator's office/department
    let eligibleUsers = allStaffAndFaculty;
    if (['ict_head', 'ict_tech_head', 'ict_supervisor'].includes(delegator.subtype || '') || (delegator.department || '').toLowerCase().includes('information') || (delegator.department || '').toLowerCase().includes('ict')) {
      const ictUsers = allStaffAndFaculty.filter(u =>
        ['ict_head', 'ict_tech_head', 'ict_supervisor', 'lab_custodian', 'ict_technician', 'operator', 'sound_operator'].includes(u.subtype || '') ||
        (u.department || '').toLowerCase().includes('ict') ||
        (u.department || '').toLowerCase().includes('computer') ||
        (u.department || '').toLowerCase().includes('technical')
      );
      if (ictUsers.length > 0) eligibleUsers = ictUsers;
    } else if (delegator.role === 'faculty' && delegator.department) {
      const deptUsers = allStaffAndFaculty.filter(u => u.department === delegator.department);
      if (deptUsers.length > 0) eligibleUsers = deptUsers;
    }

    res.json({
      endorsements,
      eligibleUsers,
      allStaffAndFaculty,
    });
  } catch (error) {
    console.error('GET /api/endorsements error:', error);
    res.status(500).json({ error: 'Failed to fetch endorsements' });
  }
});

// POST /api/endorsements - Assign a specific user to receive a temporary endorsement dashboard code
app.post('/api/endorsements', authenticateToken, async (req, res) => {
  try {
    const { targetUserId, targetEmail, targetName, gmailAddress, durationHours = 24 } = req.body;

    // Enforce Active-User-Only Transaction check on delegator
    const delegatorActive = await checkUserActiveForTransaction(prisma, req.user.email);
    if (!delegatorActive.ok) {
      return res.status(403).json({ error: delegatorActive.error });
    }

    const delegator = await prisma.user.findUnique({ where: { email: req.user.email } });
    if (!delegator || !isApproverUser(delegator)) {
      return res.status(403).json({ error: 'Only approving officials can issue endorsement codes' });
    }

    // Generate a 6-character alphanumeric endorsement code
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let temporaryCode = '';
    for (let i = 0; i < 6; i++) {
      temporaryCode += chars.charAt(Math.floor(Math.random() * chars.length));
    }

    const codeExpiresAt = new Date();
    codeExpiresAt.setHours(codeExpiresAt.getHours() + (Number(durationHours) || 24));

    const recipientGmail = (gmailAddress || targetEmail || '').trim();
    let assignedUser = null;

    if (targetUserId) {
      assignedUser = await prisma.user.findUnique({ where: { id: targetUserId } });
    } else if (targetEmail) {
      assignedUser = await prisma.user.findUnique({ where: { email: targetEmail.trim() } });
    }

    if (assignedUser) {
      if (['student', 'guest'].includes((assignedUser.role || '').toLowerCase())) {
        return res.status(403).json({
          error: 'Student Assistants and students cannot hold approval authority or endorsement codes due to equipment liability. Delegate strictly to a 2nd-level Faculty or Admin Staff member.',
        });
      }
      // Update the existing assigned Faculty/Staff user with the endorsement delegation
      assignedUser = await prisma.user.update({
        where: { id: assignedUser.id },
        data: {
          temporaryCode,
          codeExpiresAt,
          endorsedByFacultyId: delegator.id,
          endorsedByName: delegator.name,
          endorsedByEmail: delegator.email,
          endorsedByRole: delegator.role,
          endorsedBySubtype: delegator.subtype,
          endorsedByDepartment: delegator.department,
          endorsedTargetEmail: recipientGmail || assignedUser.email,
        },
      });
    } else {
      // If assigning by custom name + Gmail address not yet in DB
      if (!targetName && !recipientGmail) {
        return res.status(400).json({ error: 'Please select a specific Faculty/Staff member or provide their Name and Gmail.' });
      }
      const newEmail = recipientGmail || `endorsed_${temporaryCode.toLowerCase()}@freas.tmp`;
      const existingByEmail = await prisma.user.findUnique({ where: { email: newEmail } });
      if (existingByEmail) {
        if (['student', 'guest'].includes((existingByEmail.role || '').toLowerCase())) {
          return res.status(403).json({
            error: 'Student Assistants and students cannot hold approval authority or endorsement codes due to equipment liability. Delegate strictly to a 2nd-level Faculty or Admin Staff member.',
          });
        }
        assignedUser = await prisma.user.update({
          where: { id: existingByEmail.id },
          data: {
            temporaryCode,
            codeExpiresAt,
            endorsedByFacultyId: delegator.id,
            endorsedByName: delegator.name,
            endorsedByEmail: delegator.email,
            endorsedByRole: delegator.role,
            endorsedBySubtype: delegator.subtype,
            endorsedByDepartment: delegator.department,
            endorsedTargetEmail: recipientGmail || existingByEmail.email,
          },
        });
      } else {
        assignedUser = await prisma.user.create({
          data: {
            name: targetName || recipientGmail.split('@')[0],
            email: newEmail,
            passwordHash: await bcrypt.hash(temporaryCode, 10),
            role: delegator.role === 'admin' ? 'staff' : delegator.role,
            subtype: delegator.subtype,
            department: delegator.department || 'Assigned Representative',
            isVerified: true,
            temporaryCode,
            codeExpiresAt,
            endorsedByFacultyId: delegator.id,
            endorsedByName: delegator.name,
            endorsedByEmail: delegator.email,
            endorsedByRole: delegator.role,
            endorsedBySubtype: delegator.subtype,
            endorsedByDepartment: delegator.department,
            endorsedTargetEmail: recipientGmail || newEmail,
          },
        });
      }
    }

    // Create in-app notification for the assigned user so they also see it in-system
    await prisma.notification.create({
      data: {
        type: 'approval',
        title: '🔑 Temporary Approval Endorsement Assigned',
        message: `${delegator.name} (${delegator.department || delegator.subtype || delegator.role}) has assigned you to approve facility/resource requests on their behalf. Your Endorsement Code is: ${temporaryCode} (Valid until ${codeExpiresAt.toLocaleString()}).`,
        userId: assignedUser.id,
      },
    });

    // Compose email payload and dispatch via Gmail SMTP if configured in .env
    const emailSubject = `[UNC F.R.M.S.] Temporary Approval Endorsement Code from ${delegator.name}`;
    const portalUrl = process.env.APP_BASE_URL || 'http://localhost:5173';
    const emailBody = `Hello ${assignedUser.name},\n\nYou have been officially assigned and endorsed by ${delegator.name} (${delegator.department || delegator.role}) to review and approve facility/resource reservation requests on their behalf in the UNC Facility Reservation Management System (F.R.M.S.).\n\n=== YOUR TEMPORARY APPROVAL CREDENTIALS ===\nAssigned Email: ${assignedUser.endorsedTargetEmail || assignedUser.email}\nEndorsement Code: ${temporaryCode}\nDelegating Official: ${delegator.name}\nExpires At: ${codeExpiresAt.toLocaleString()}\n\nHow to Access Your Temporary Dashboard:\n1. Go to the F.R.M.S. Sign In portal (${portalUrl})\n2. Select the "Endorsement Code" tab\n3. Enter your assigned email (${assignedUser.endorsedTargetEmail || assignedUser.email}) and Endorsement Code: ${temporaryCode}\n4. You will be logged directly into the Temporary Approval Dashboard for ${delegator.name}.\n\nThank you,\nUNC Facility Reservation Management System`;

    const recipientAddr = assignedUser.endorsedTargetEmail || assignedUser.email;
    const mailResult = await sendEmail({ to: recipientAddr, subject: emailSubject, text: emailBody });

    res.json({
      success: true,
      temporaryCode,
      codeExpiresAt,
      smtpDispatched: mailResult.sent,
      smtpReason: mailResult.reason || null,
      assignedUser: {
        id: assignedUser.id,
        name: assignedUser.name,
        email: assignedUser.email,
        endorsedTargetEmail: assignedUser.endorsedTargetEmail || assignedUser.email,
        department: assignedUser.department,
      },
      emailPreview: {
        to: assignedUser.endorsedTargetEmail || assignedUser.email,
        subject: emailSubject,
        body: emailBody,
        gmailComposeUrl: `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(assignedUser.endorsedTargetEmail || assignedUser.email)}&su=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`,
      },
    });
  } catch (error) {
    console.error('POST /api/endorsements error:', error);
    res.status(500).json({ error: 'Failed to generate endorsement code' });
  }
});

// DELETE /api/endorsements - Revoke an active endorsement code
app.delete('/api/endorsements', authenticateToken, async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: 'userId is required' });

    const delegator = await prisma.user.findUnique({ where: { email: req.user.email } });
    if (!delegator) return res.status(403).json({ error: 'Forbidden' });

    const target = await prisma.user.findUnique({ where: { id: userId } });
    if (!target || target.endorsedByFacultyId !== delegator.id) {
      return res.status(403).json({ error: 'You can only revoke endorsements you issued' });
    }

    await prisma.user.update({
      where: { id: userId },
      data: {
        temporaryCode: null,
        codeExpiresAt: null,
        endorsedByFacultyId: null,
        endorsedByName: null,
        endorsedByEmail: null,
        endorsedByRole: null,
        endorsedBySubtype: null,
        endorsedByDepartment: null,
        endorsedTargetEmail: null,
      },
    });

    res.json({ success: true, message: 'Endorsement revoked successfully' });
  } catch (error) {
    console.error('DELETE /api/endorsements error:', error);
    res.status(500).json({ error: 'Failed to revoke endorsement' });
  }
});

// ============================================================
// FACILITY ROUTES
// ============================================================

app.post('/api/facility-images', authenticateToken, async (req, res) => {
  const isPropertyOffice = req.user.role === 'staff' && req.user.subtype === 'property_office';
  if (req.user.role !== 'admin' && !isPropertyOffice) return res.status(403).json({ error: 'Admin or Property Office access required' });

  const dataUrl = req.body?.dataUrl;
  const match = typeof dataUrl === 'string'
    ? dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/)
    : null;
  if (!match) return res.status(400).json({ error: 'Upload a valid PNG, JPG, or WebP image' });

  const [, mimeType, encodedImage] = match;
  const imageBuffer = Buffer.from(encodedImage, 'base64');
  if (imageBuffer.length === 0 || imageBuffer.length > 5 * 1024 * 1024) {
    return res.status(400).json({ error: 'Image must be larger than 0 bytes and no more than 5 MB' });
  }

  const signatures = {
    'image/png': imageBuffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    'image/jpeg': imageBuffer[0] === 0xff && imageBuffer[1] === 0xd8 && imageBuffer[2] === 0xff,
    'image/webp': imageBuffer.subarray(0, 4).toString() === 'RIFF' &&
      imageBuffer.subarray(8, 12).toString() === 'WEBP',
  };
  if (!signatures[mimeType]) return res.status(400).json({ error: 'Image content does not match its file type' });

  const extension = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[mimeType];
  const filename = `facility-${randomUUID()}.${extension}`;
  const uploadDirectory = path.join(__dirname, '..', 'public', 'venues');

  try {
    await mkdir(uploadDirectory, { recursive: true });
    await writeFile(path.join(uploadDirectory, filename), imageBuffer, { flag: 'wx' });
    return res.status(201).json({ imageUrl: `/venues/${filename}` });
  } catch (error) {
    console.error('POST /api/facility-images error:', error);
    return res.status(500).json({ error: 'Failed to save facility image' });
  }
});

app.get('/api/facilities', async (req, res) => {
  try {
    const facilities = await prisma.facility.findMany({ orderBy: { name: 'asc' } });
    res.json(facilities);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/facilities - Create a new facility
app.post('/api/facilities', authenticateToken, async (req, res) => {
  try {
    const isPropertyOffice = req.user.role === 'staff' && req.user.subtype === 'property_office';
    if (req.user.role !== 'admin' && !isPropertyOffice) {
      return res.status(403).json({ error: 'Only Admin or Property Office Custodian can create facilities.' });
    }
    const { name, type, capacity, description, amenities, imageUrl, socialMediaUrl, rentalFee, facilityStatus } = req.body;
    if (!name || !type) return res.status(400).json({ error: 'Name and type are required' });

    const resolvedStatus = facilityStatus || 'available';
    const facility = await prisma.facility.create({
      data: {
        name,
        type,
        capacity: Number(capacity) || 0,
        rentalFee: rentalFee !== undefined ? Number(rentalFee) || 0 : 0,
        facilityStatus: resolvedStatus,
        isAvailable: resolvedStatus === 'available',
        description,
        amenities,
        imageUrl,
        socialMediaUrl: socialMediaUrl || null,
      },
    });
    await logActivity(prisma, {
      action: 'FACILITY_CREATED',
      entityType: 'Facility',
      entityId: facility.id,
      newValue: { name: facility.name, type: facility.type, facilityStatus: facility.facilityStatus, rentalFee: facility.rentalFee },
      performedBy: req.user.email,
      userId: req.user.id,
    });
    res.status(201).json(facility);
  } catch (error) {
    console.error('POST /api/facilities error:', error);
    if (error.code === 'P2002') return res.status(409).json({ error: 'Facility name already exists' });
    res.status(500).json({ error: 'Failed to create facility' });
  }
});

// PATCH /api/facilities - Update facility fields
app.patch('/api/facilities', authenticateToken, async (req, res) => {
  try {
    const isPropertyOffice = req.user.role === 'staff' && req.user.subtype === 'property_office';
    const isAccounting = req.user.role === 'staff' && ['accountant', 'accounting_staff'].includes(req.user.subtype || '');
    if (req.user.role !== 'admin' && !isPropertyOffice && !isAccounting) {
      return res.status(403).json({ error: 'Only Admin, Property Office Custodian, or Accounting can edit facilities.' });
    }
    const { id, name, type, capacity, isAvailable, facilityStatus, rentalFee, description, amenities, imageUrl, socialMediaUrl } = req.body;
    if (!id) return res.status(400).json({ error: 'Facility ID is required' });

    if (isAccounting && req.user.role !== 'admin' && !isPropertyOffice) {
      if (rentalFee === undefined) {
        return res.status(403).json({ error: 'Accounting accounts can only update facility rental tariffs.' });
      }
      const existingFac = await prisma.facility.findUnique({ where: { id } });
      const facility = await prisma.facility.update({
        where: { id },
        data: { rentalFee: Number(rentalFee) || 0 },
      });
      await logActivity(prisma, {
        action: 'FACILITY_TARIFF_UPDATED',
        entityType: 'Facility',
        entityId: facility.id,
        oldValue: existingFac ? { rentalFee: existingFac.rentalFee } : null,
        newValue: { name: facility.name, rentalFee: facility.rentalFee },
        performedBy: req.user.email,
        userId: req.user.id,
      });
      return res.json(facility);
    }

    const existingFac = await prisma.facility.findUnique({ where: { id } });
    const updateData = {};
    if (name !== undefined) updateData.name = name;
    if (type !== undefined) updateData.type = type;
    if (capacity !== undefined) updateData.capacity = Number(capacity) || 0;
    if (rentalFee !== undefined) updateData.rentalFee = Number(rentalFee) || 0;
    if (facilityStatus !== undefined) {
      updateData.facilityStatus = facilityStatus;
      updateData.isAvailable = facilityStatus === 'available';
    } else if (isAvailable !== undefined) {
      updateData.isAvailable = Boolean(isAvailable);
      updateData.facilityStatus = Boolean(isAvailable) ? 'available' : 'unavailable';
    }
    if (description !== undefined) updateData.description = description;
    if (amenities !== undefined) updateData.amenities = amenities;
    if (imageUrl !== undefined) updateData.imageUrl = imageUrl;
    if (socialMediaUrl !== undefined) updateData.socialMediaUrl = socialMediaUrl || null;

    const facility = await prisma.facility.update({
      where: { id },
      data: updateData,
    });
    await logActivity(prisma, {
      action: 'FACILITY_UPDATED',
      entityType: 'Facility',
      entityId: facility.id,
      oldValue: existingFac ? { facilityStatus: existingFac.facilityStatus, isAvailable: existingFac.isAvailable, rentalFee: existingFac.rentalFee } : null,
      newValue: { name: facility.name, facilityStatus: facility.facilityStatus, isAvailable: facility.isAvailable, rentalFee: facility.rentalFee },
      performedBy: req.user.email,
      userId: req.user.id,
    });
    res.json(facility);
  } catch (error) {
    console.error('PATCH /api/facilities error:', error);
    if (error.code === 'P2025') return res.status(404).json({ error: 'Facility not found' });
    res.status(500).json({ error: 'Failed to update facility' });
  }
});

// DELETE /api/facilities - Soft-delete (default) or hard-delete
app.delete('/api/facilities', authenticateToken, async (req, res) => {
  try {
    const { id, hard } = req.body || {};
    if (!id) return res.status(400).json({ error: 'Facility ID is required' });

    if (hard) {
      const reservationCount = await prisma.reservation.count({ where: { facilityId: id } });
      if (reservationCount > 0) {
        return res.status(409).json({
          error: 'Cannot permanently delete facility with existing reservations. Use soft-delete instead.',
          reservationCount,
        });
      }
      await prisma.blockedDate.deleteMany({ where: { facilityId: id } });
      await prisma.facility.delete({ where: { id } });
      return res.json({ message: 'Facility permanently deleted' });
    }

    // Soft-delete: set isAvailable = false
    const facility = await prisma.facility.update({
      where: { id },
      data: { isAvailable: false },
    });
    res.json(facility);
  } catch (error) {
    console.error('DELETE /api/facilities error:', error);
    if (error.code === 'P2025') return res.status(404).json({ error: 'Facility not found' });
    res.status(500).json({ error: 'Failed to delete facility' });
  }
});

// GET /api/facilities/analytics - Facility utilization & booking frequency
app.get('/api/facilities/analytics', authenticateToken, async (req, res) => {
  try {
    await expireOverduePendingReservations(prisma);
    const facilities = await prisma.facility.findMany({ orderBy: { name: 'asc' } });

    // Get all reservations with facility info
    const reservations = await prisma.reservation.findMany({
      select: {
        id: true,
        facilityId: true,
        status: true,
        timeStart: true,
        timeEnd: true,
        createdAt: true,
      },
    });

    // Per-facility stats
    const facilityStats = facilities.map(f => {
      const facilityBookings = reservations.filter(r => r.facilityId === f.id);
      const approved = facilityBookings.filter(r => r.status === 'approved' || r.status === 'confirmed' || r.status === 'completed');
      const totalHours = approved.reduce((sum, r) => {
        const hours = (new Date(r.timeEnd).getTime() - new Date(r.timeStart).getTime()) / (1000 * 60 * 60);
        return sum + Math.max(0, hours);
      }, 0);

      return {
        facilityId: f.id,
        facilityName: f.name,
        facilityType: f.type,
        isAvailable: f.isAvailable,
        capacity: f.capacity,
        totalBookings: facilityBookings.length,
        approvedBookings: approved.length,
        rejectedBookings: facilityBookings.filter(r => r.status === 'rejected').length,
        pendingBookings: facilityBookings.filter(r => r.status === 'pending').length,
        totalBookedHours: Math.round(totalHours * 10) / 10,
        approvalRate: facilityBookings.length > 0
          ? Math.round((approved.length / facilityBookings.length) * 100)
          : 0,
      };
    });

    // Monthly breakdown (last 6 months)
    const monthlyData = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59);
      const monthBookings = reservations.filter(r => {
        const created = new Date(r.createdAt);
        return created >= monthStart && created <= monthEnd;
      });
      monthlyData.push({
        month: monthStart.toLocaleString('default', { month: 'short', year: 'numeric' }),
        bookings: monthBookings.length,
        approved: monthBookings.filter(r => r.status === 'approved' || r.status === 'confirmed' || r.status === 'completed').length,
      });
    }

    res.json({
      facilityStats,
      monthlyData,
      summary: {
        totalFacilities: facilities.length,
        activeFacilities: facilities.filter(f => f.isAvailable).length,
        totalBookings: reservations.length,
        totalBookedHours: facilityStats.reduce((sum, f) => sum + f.totalBookedHours, 0),
      },
    });
  } catch (error) {
    console.error('GET /api/facilities/analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch analytics' });
  }
});

// ============================================================
// BOOKINGS (Reservations) ROUTES - matches frontend API calls
// ============================================================

// GET /api/bookings - List all reservations with relations (or filter by ?type=adviser&email=...)
app.get('/api/bookings', authenticateToken, async (req, res) => {
  try {
    await expireOverduePendingReservations(prisma);
    const isAdviserQuery = req.query.type === 'adviser' && req.query.email;
    const adviserQueryEmail = isAdviserQuery ? String(req.query.email).trim().toLowerCase() : '';
    const reservations = await prisma.reservation.findMany({
      include: {
        user: { select: SAFE_USER_SELECT },
        facility: true,
        workflowStages: { orderBy: { stageOrder: 'asc' } },
        personnel: true,
        payments: true,
        resourceRequests: { include: { resource: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    const visibleReservations = isAdviserQuery
      ? reservations.filter(
          (r) =>
            (r.adviserEmail &&
              r.adviserEmail.toLowerCase() === adviserQueryEmail &&
              ['pending', 'confirmed', 'declined', 'endorsed', 'deadline_missed', 'overridden', 'gbmo_approved_no_adviser'].includes(
                r.adviserStatus || '',
              )) ||
            (r.endorsedAdviserEmail &&
              r.endorsedAdviserEmail.toLowerCase() === adviserQueryEmail &&
              ['endorsed', 'confirmed', 'declined', 'gbmo_approved_no_adviser'].includes(r.adviserStatus || '')),
        )
      : reservations;

    const [amenityNotes, jointNotes, letterNotes, formVariantNotes] = await Promise.all([
      prisma.reservationNote.findMany({
        where: { kind: 'venue-amenities' },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.reservationNote.findMany({
        where: { kind: 'joint-sponsorship' },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.reservationNote.findMany({
        where: { kind: 'supporting-letter' },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.reservationNote.findMany({
        where: { kind: 'form-variant' },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    const amenitiesByResId = new Map();
    for (const note of amenityNotes) {
      if (amenitiesByResId.has(note.reservationId)) continue;
      try {
        const parsed = JSON.parse(note.message);
        if (Array.isArray(parsed)) {
          amenitiesByResId.set(note.reservationId, parsed);
        }
      } catch {
        // Ignore malformed legacy entries
      }
    }
    const jointByResId = new Map();
    for (const note of jointNotes) {
      if (jointByResId.has(note.reservationId)) continue;
      try {
        const parsed = JSON.parse(note.message);
        if (parsed && parsed.isJointSponsored) {
          jointByResId.set(note.reservationId, parsed);
        }
      } catch {
        // Ignore malformed entries
      }
    }
    const letterByResId = new Map();
    for (const note of letterNotes) {
      if (letterByResId.has(note.reservationId)) continue;
      try {
        const parsed = JSON.parse(note.message);
        if (parsed && typeof parsed === 'object') {
          letterByResId.set(note.reservationId, parsed);
          continue;
        }
      } catch {
        // Legacy plain-text supporting letter note
      }
      if (note.message) {
        letterByResId.set(note.reservationId, {
          reference: String(note.message).replace(/^Supporting Event Letter \/ Proposal:\s*/i, '').trim(),
          fileName: null,
          fileUrl: null,
          uploadedAt: note.createdAt,
          uploadedBy: note.authorName,
        });
      }
    }

    const formVariantByResId = new Map();
    for (const note of formVariantNotes) {
      if (formVariantByResId.has(note.reservationId)) continue;
      try {
        const parsed = JSON.parse(note.message);
        if (parsed && parsed.formVariant) {
          formVariantByResId.set(note.reservationId, parsed);
        }
      } catch {
        // Ignore malformed entries
      }
    }

    res.json(
      visibleReservations.map((r) => {
        const fv = formVariantByResId.get(r.id);
        return {
          ...r,
          requestedAmenities: amenitiesByResId.get(r.id) || [],
          jointSponsorship: jointByResId.get(r.id) || null,
          supportingLetter: letterByResId.get(r.id) || null,
          ...(fv ? { formVariant: fv.formVariant, docControlNo: fv.docControlNo || null } : {}),
        };
      })
    );
  } catch (error) {
    console.error('GET /api/bookings error:', error);
    res.status(500).json({ error: 'Failed to fetch bookings' });
  }
});

// POST /api/bookings - Create a new reservation
app.post('/api/bookings', authenticateToken, async (req, res) => {
  try {
    const {
      purpose,
      activityType,
      expectedAttendees,
      suspendClasses,
      timeStart,
      timeEnd,
      facilityName,
      workflowStages,
      dates,
      dateTimes,
    } = req.body;
    // Always derive booking owner identity from verified JWT (never trust req.body.userEmail)
    const userEmail = req.user.email;

    // Validate required fields
    if (!purpose || !facilityName || !userEmail || !timeStart || !timeEnd) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Strict Active-User-Only Transaction Enforcement
    const activeCheck = await checkUserActiveForTransaction(prisma, userEmail);
    if (!activeCheck.ok) {
      return res.status(403).json({ error: activeCheck.error });
    }

    // Validate Jointly Sponsored outside partner requirement BEFORE any DB writes
    const isJointSponsored = Boolean(req.body.isJointSponsored);
    const outsidePartnerName = String(req.body.outsidePartnerName || '').trim();
    if (isJointSponsored && !outsidePartnerName) {
      return res.status(400).json({
        error: 'Outside co-sponsoring group / partner name is required for jointly sponsored activities (GBMO Guideline #8).',
      });
    }

    // General Guidelines Rule #2 + full multi-date schedule validation (end > start, no past dates, 5-day lead time)
    const isVipException = Boolean(req.body.isVipException);
    const vipAuthority = req.body.vipAuthority ? String(req.body.vipAuthority).trim() : 'University President / VIP Authority';
    const rawSpecialConsideration = req.body.specialConsideration ? String(req.body.specialConsideration).trim() : '';

    const scheduleCheck = validateBookingSchedule({
      dates,
      dateTimes,
      timeStart,
      timeEnd,
      isVipException,
      rawSpecialConsideration,
      enforceLeadTime: true,
    });
    if (!scheduleCheck.ok) {
      return res.status(400).json({ error: scheduleCheck.error });
    }

    // Find the facility, or create it if it's a dynamic venue (e.g. "Classroom 101")
    let facility = await prisma.facility.findUnique({ where: { name: facilityName } });
    if (!facility) {
      facility = await prisma.facility.create({
        data: {
          name: facilityName,
          type: 'academic', // default type for dynamic rooms
          capacity: parseInt(expectedAttendees) || 50,
          isAvailable: true,
        }
      });
    }

    // Enforce facility availability / maintenance status
    if (
      facility.isAvailable === false ||
      (facility.facilityStatus && facility.facilityStatus !== 'available')
    ) {
      return res.status(409).json({
        error: `"${facility.name}" is currently unavailable (${facility.facilityStatus || 'closed for booking'}) and cannot accept reservations.`,
      });
    }

    // Enforce administration Blocked Dates across all requested event dates (scoped by event type)
    const bookingEventCategory = resolveBookingEventCategory({
      userRole: req.user?.role,
      formVariant: req.body.formVariant,
      activityType,
    });
    const blockedConflict = await findBlockedDateConflict(prisma, facility.id, facilityName || facility.name, {
      timeStart,
      timeEnd,
      dates: dates || null,
      dateTimes: dateTimes || null,
      eventCategory: bookingEventCategory,
    });
    if (blockedConflict) {
      return res.status(409).json({
        error: `"${blockedConflict.facilityName}" is blocked on ${blockedConflict.slot.dateLabel} for ${formatBlockedEventTypesLabel(blockedConflict.blockedEventTypes)} (${blockedConflict.reason}). Please choose a different date or venue.`,
      });
    }

    // Find the user
    const user = await prisma.user.findUnique({ where: { email: userEmail } });
    if (!user) {
      return res.status(404).json({ error: `User "${userEmail}" not found` });
    }

    // Prevent double-booking against already approved/confirmed reservations,
    // UNLESS an authorized VPAA / GBMO admin invokes a documented VIP override preemption.
    const vipOverrideConflict = Boolean(req.body.vipOverrideConflict);
    const vipOverrideReason = String(req.body.vipOverrideReason || rawSpecialConsideration || '').trim();
    const approvedReservations = await prisma.reservation.findMany({
      where: { status: { in: ['approved', 'confirmed'] } },
      include: { facility: true, user: { select: SAFE_USER_SELECT } },
    });
    const conflictingEntries = findAllBookingConflicts(
      {
        facilityName: facilityName || facility.name,
        timeStart,
        timeEnd,
        dates: dates || null,
        dateTimes: dateTimes || null,
      },
      approvedReservations,
      findBookingConflict
    );
    const bookingConflict = conflictingEntries[0]?.conflict || null;
    if (bookingConflict) {
      if (!vipOverrideConflict) {
        return res.status(409).json({
          error: formatConflictMessage(bookingConflict),
          conflict: bookingConflict,
          canOverride: canPerformVipOverride(user),
          conflictingEvents: conflictingEntries.map((e) => ({
            id: e.reservation.id,
            purpose: e.reservation.purpose,
            facilityName: e.conflict.facilityName,
            requesterName: e.reservation.user?.name || null,
            dateLabel: e.conflict.dateLabel,
            existingStart: e.conflict.existingStart,
            existingEnd: e.conflict.existingEnd,
          })),
        });
      }
      if (!canPerformVipOverride(user)) {
        return res.status(403).json({
          error: 'Only VPAA, GBMO Superintendent, or Global Admin can override and displace an already-approved reservation.',
        });
      }
      if (!isVipException || vipOverrideReason.length < 10) {
        return res.status(400).json({
          error: 'A documented VIP / Higher Authority exception and an override justification (at least 10 characters) are required to displace an approved booking.',
        });
      }
    }

    // Build resource requests list and validate live schedule availability
    const resolvedResources = await resolveRequestedResources(prisma, {
      equipmentRequests: req.body.equipmentRequests,
      resourceRequests: req.body.resourceRequests,
    });
    const hasIctResource = resolvedResources.hasIctResource;
    const resourceData = resolvedResources.items.map((item) => ({
      resourceId: item.resourceId,
      quantityRequested: item.quantityRequested,
      feeSnapshot: item.feeSnapshot,
    }));

    const resourceValidation = await validateResourceAvailability(prisma, {
      requestedItems: resolvedResources.items,
      excludeReservationId:
        vipOverrideConflict && conflictingEntries.length === 1
          ? conflictingEntries[0].reservation.id
          : undefined,
      schedule: {
        dates: req.body.dates,
        dateTimes: req.body.dateTimes,
        timeStart: req.body.timeStart,
        timeEnd: req.body.timeEnd,
        startDate: req.body.startDate,
        endDate: req.body.endDate,
      },
    });
    if (!resourceValidation.ok) {
      const conflictMsg = formatResourceConflictMessage(resourceValidation.conflicts);
      return res.status(409).json({
        code: 'RESOURCE_CONFLICT',
        error: conflictMsg,
        message: conflictMsg,
        conflicts: resourceValidation.conflicts,
      });
    }

    // Authoritatively lock student requesting org & OSA directory adviser on the backend (using live directory)
    const liveOrgDirectory = await loadLiveOrgDirectory(prisma);
    let effectiveRequestingOrg = req.body.requestingOrg || user.department || null;
    let effectiveAdviserName = req.body.adviserName || null;
    let effectiveAdviserEmail = req.body.adviserEmail || null;
    let studentIdentity = null;

    if (user.role === 'student') {
      studentIdentity = resolveStudentBookingIdentity(user, req.body.requestingOrg, liveOrgDirectory);
      if (!studentIdentity.ok) {
        return res.status(403).json({ error: studentIdentity.error });
      }
      effectiveRequestingOrg = studentIdentity.requestingOrg || user.department || null;
      effectiveAdviserName = studentIdentity.adviserName;
      effectiveAdviserEmail = studentIdentity.adviserEmail;
    }

    // Resolve sponsoring department / university-wide org routing
    const sponsorRouting = resolveSponsorRouting(effectiveRequestingOrg, user.department, liveOrgDirectory);

    // Build workflow stages data (strip college Dean stage for university-wide orgs)
    const filteredClientStages = (workflowStages || [])
      .filter((stage) => !(sponsorRouting.shouldSkipDeanStage && stage.roleType === 'initial-faculty'))
      .filter((stage) => !(studentIdentity && !studentIdentity.includeOrganizationAdviser && stage.roleType === 'organization-adviser'));

    if (
      studentIdentity &&
      studentIdentity.includeOrganizationAdviser &&
      !filteredClientStages.some((s) => s.roleType === 'organization-adviser')
    ) {
      filteredClientStages.unshift({
        stageOrder: 1,
        stageName: 'Organization Adviser (Accountable Signatory)',
        roleType: 'organization-adviser',
      });
    }

    const rawStages = filteredClientStages.map((stage, idx) => ({
      stageOrder: idx + 1,
      stageName: stage.stageName,
      roleType: stage.roleType,
    }));
    // Initial status comes from the shared routing rules: simultaneous initial approvers (and the
    // Accountant invoice) start pending; GBMO, client receipt, cross-reference and VPAA stay locked.
    const stagesData = rawStages.map((stage) => ({
      ...stage,
      status: getInitialStageStatus(stage.roleType, rawStages),
    }));

    // Ensure NSTP Coordinator stage exists whenever LED Wall is requested
    const alreadyHasNstpStage = stagesData.some(
      (s) => s.roleType === 'nstp-coordinator' || (s.stageName || '').toLowerCase().includes('nstp')
    );
    if (resolvedResources.hasLedWall && !alreadyHasNstpStage) {
      stagesData.push({
        stageOrder: 1,
        stageName: 'NSTP Coordinator (LED Wall Approval)',
        roleType: 'nstp-coordinator',
        status: 'pending',
      });
    }

    // Ensure ICT Technical Services approval stage exists whenever ICT resources or ICT personnel are requested
    const rawPersonnelForIct = Array.isArray(req.body.personnelNeeded) ? req.body.personnelNeeded : [];
    const hasIctPersonnel = rawPersonnelForIct.some((entry) => {
      const role = String(typeof entry === 'string' ? entry : entry?.role || '').toLowerCase();
      return role === 'ict_technician' || role === 'sound_operator';
    });
    const alreadyHasIctStage = stagesData.some(
      (s) => s.roleType === 'ict-director' || s.roleType === 'resource-ict' || (s.stageName || '').toLowerCase().includes('ict')
    );
    if ((hasIctResource || hasIctPersonnel) && !alreadyHasIctStage) {
      stagesData.push({
        stageOrder: 1,
        stageName: 'ICT Technical Services (ICT Resource Approval)',
        roleType: 'resource-ict',
        status: 'pending',
      });
    }

    // Ensure Mechanical Engineer (Engr. Badiola) signatory stage exists when Standby Generator is requested
    const hasStandbyGenerator = resolvedResources.items.some((it) =>
      /standby generator|genset/i.test(String(it.resource?.name || it.resourceName || ''))
    );
    const alreadyHasMechStage = stagesData.some(
      (s) => s.roleType === 'mechanical-engineer' || (s.stageName || '').toLowerCase().includes('badiola')
    );
    if (hasStandbyGenerator && !alreadyHasMechStage) {
      stagesData.push({
        stageOrder: 1,
        stageName: 'Mechanical Engineer — Engr. Badiola (Standby Generator Approval)',
        roleType: 'mechanical-engineer',
        status: 'pending',
      });
    }

    // Build personnel data
    const personnelNeeded = req.body.personnelNeeded || [];
    // Each entry is either a role string or { role, min, max } (required staff headcount range)
    const personnelData = personnelNeeded.map((entry) => {
      if (typeof entry === 'string') return { role: entry };
      const min = Math.max(1, parseInt(entry.min ?? entry.minStaff, 10) || 1);
      const maxRaw = parseInt(entry.max ?? entry.maxStaff, 10);
      const max = Number.isNaN(maxRaw) ? null : Math.max(min, maxRaw);
      return { role: String(entry.role), minStaff: min, maxStaff: max };
    });

    // Create the reservation
    const requesterDept = sponsorRouting.shouldSkipDeanStage ? null : sponsorRouting.targetDepartment;
    const formattedSpecialConsideration = isVipException
      ? `[VIP / IMMEDIATE EVENT EXCEPTION — ${vipAuthority}] ${rawSpecialConsideration}`.trim()
      : rawSpecialConsideration || null;

    const reservation = await prisma.reservation.create({
      data: {
        purpose,
        activityType: activityType || 'student',
        requestingOrg: effectiveRequestingOrg,
        expectedAttendees: parseInt(expectedAttendees) || 0,
        suspendClasses: suspendClasses || false,
        timeStart: new Date(timeStart),
        timeEnd: new Date(timeEnd),
        dates: dates || null,
        dateTimes: dateTimes || null,
        userId: user.id,
        facilityId: facility.id,
        adviserName: effectiveAdviserName,
        adviserEmail: effectiveAdviserEmail,
        adviserStatus: effectiveAdviserName ? 'pending' : 'not_required',
        layoutFileUrl: req.body.layoutFileUrl || null,
        layoutDescription: req.body.layoutDescription || null,
        agreedToGuidelines: Boolean(req.body.agreedToGuidelines),
        specialConsideration: formattedSpecialConsideration,
        reconsiderationStatus: formattedSpecialConsideration ? 'requested' : null,
        workflowStages: { create: stagesData },
        personnel: { create: personnelData },
        resourceRequests: resourceData.length > 0 ? { create: resourceData } : undefined,
      },
      include: {
        facility: true,
        user: { select: SAFE_USER_SELECT },
        workflowStages: { orderBy: { stageOrder: 'asc' } },
        personnel: true,
        resourceRequests: { include: { resource: true } },
      },
    });

    const requestedVenueAmenities = Array.isArray(req.body.requestedVenueAmenities)
      ? Array.from(
          new Set(
            req.body.requestedVenueAmenities
              .map((a) => String(a || '').trim())
              .filter(Boolean)
          )
        )
      : [];
    if (requestedVenueAmenities.length > 0) {
      await prisma.reservationNote.create({
        data: {
          reservationId: reservation.id,
          kind: 'venue-amenities',
          authorEmail: user.email,
          authorName: user.name,
          authorRole: user.role,
          message: JSON.stringify(requestedVenueAmenities),
        },
      });
    }

    if (req.body.formVariant) {
      await prisma.reservationNote.create({
        data: {
          reservationId: reservation.id,
          kind: 'form-variant',
          authorEmail: user.email,
          authorName: user.name,
          authorRole: user.role,
          message: JSON.stringify({
            formVariant: String(req.body.formVariant),
            docControlNo: req.body.docControlNo ? String(req.body.docControlNo) : null,
          }),
        },
      });
    }

    let jointSponsorshipPayload = null;
    if (isJointSponsored) {
      jointSponsorshipPayload = {
        isJointSponsored: true,
        partnerName: outsidePartnerName,
        contractFileName: null,
        contractUrl: null,
        uploadedAt: null,
        uploadedBy: null,
      };
      await prisma.reservationNote.create({
        data: {
          reservationId: reservation.id,
          kind: 'joint-sponsorship',
          authorEmail: user.email,
          authorName: user.name,
          authorRole: user.role,
          message: JSON.stringify(jointSponsorshipPayload),
        },
      });
    }

    await logActivity(prisma, {
      action: isVipException ? 'VIP_EXCEPTION_BOOKING' : 'BOOKING_CREATED',
      entityType: 'Reservation',
      entityId: reservation.id,
      newValue: {
        purpose: reservation.purpose,
        facility: facility.name,
        activityType: reservation.activityType,
        formVariant: req.body.formVariant || null,
        docControlNo: req.body.docControlNo || null,
        isVipException,
        vipAuthority: isVipException ? vipAuthority : null,
      },
      performedBy: user.email,
      userId: user.id,
    });

    // Save supporting letter / activity proposal file & reference if attached (Interview 12 policy)
    if (req.body.supportingLetterName || req.body.supportingLetterUrl || req.body.supportingLetterFileName || req.body.supportingLetterDataUrl) {
      try {
        const refLabel = String(req.body.supportingLetterName || '').trim();
        const rawFileName = String(req.body.supportingLetterFileName || '').trim();
        let savedLetterUrl = req.body.supportingLetterUrl ? String(req.body.supportingLetterUrl).trim() : null;
        if (typeof req.body.supportingLetterDataUrl === 'string' && req.body.supportingLetterDataUrl.startsWith('data:')) {
          const m = req.body.supportingLetterDataUrl.match(/^data:([^;]+);base64,(.+)$/);
          if (m) {
            const safeBase = (rawFileName || refLabel || 'supporting_letter.pdf')
              .replace(/[^a-zA-Z0-9._-]/g, '_')
              .slice(0, 80);
            const filename = `${Date.now()}_${safeBase}`;
            const uploadDir = path.join(__dirname, '..', 'public', 'uploads', 'letters');
            await mkdir(uploadDir, { recursive: true });
            await writeFile(path.join(uploadDir, filename), Buffer.from(m[2], 'base64'));
            savedLetterUrl = `/uploads/letters/${filename}`;
          }
        }
        const letterMeta = {
          reference: refLabel || rawFileName || 'Supporting Event Letter',
          fileName: rawFileName || null,
          fileUrl: savedLetterUrl,
          uploadedAt: new Date().toISOString(),
          uploadedBy: user.name || user.email,
        };
        await prisma.reservationNote.create({
          data: {
            reservationId: reservation.id,
            kind: 'supporting-letter',
            authorEmail: user.email,
            authorName: user.name,
            authorRole: user.subtype || user.role,
            message: JSON.stringify(letterMeta),
          },
        });
      } catch (noteErr) {
        console.error('Failed to record supporting letter note:', noteErr);
      }
    }

    // Auto-create initial billing invoice/payment record for guest users upon booking submission
    if (activityType === 'guest' || user.role === 'guest') {
      try {
        // Draft invoice: every line is Quantity x Unit Rate x Duration multiplier (days).
        // The Accountant confirms / edits these figures early (Track B) while operational approvals run.
        let eventDays = 1;
        try {
          const parsedDates = typeof dates === 'string' ? JSON.parse(dates) : dates;
          if (Array.isArray(parsedDates) && parsedDates.length > 0) eventDays = parsedDates.length;
        } catch { /* keep 1 */ }
        const dailyVenueFee = Number(facility.rentalFee) > 0 ? Number(facility.rentalFee) : 3500;
        let totalFee = dailyVenueFee * eventDays; // Base guest venue fee per day
        const items = [{ name: `${facility.name} Venue Rental`, qty: 1, fee: dailyVenueFee, multiplier: eventDays }];
        
        if (resourceData.length > 0) {
          const reqResources = await prisma.resource.findMany({
            where: { id: { in: resourceData.map(r => r.resourceId) } }
          });
          const resMap = new Map(reqResources.map(r => [r.id, r]));
          for (const rd of resourceData) {
            const resObj = resMap.get(rd.resourceId);
            const fee = resObj?.rentalFee || 50;
            items.push({ name: resObj?.name || 'Resource', qty: rd.quantityRequested, fee, multiplier: eventDays });
            totalFee += (fee * rd.quantityRequested * eventDays);
          }
        }

        const paymentDeadline = new Date();
        paymentDeadline.setHours(paymentDeadline.getHours() + 48);

        await prisma.payment.create({
          data: {
            reservationId: reservation.id,
            amountDue: totalFee,
            amountPaid: 0,
            paymentStatus: 'unpaid',
            notes: JSON.stringify(items),
            paymentDeadline,
          }
        });
      } catch (payErr) {
        console.error('Auto payment creation error:', payErr);
      }
    }
    await prisma.notification.create({
      data: {
        type: 'submission',
        title: 'Request Submitted',
        message: `Your reservation for "${facility.name}" has been submitted and is pending approval.`,
        userId: user.id,
        reservationId: reservation.id,
      },
    });

    // SRS 1.4: Simultaneous Broadcast Notification
    // Notify ALL approving offices simultaneously upon submission
    const allApproverIds = new Set();
    for (const stage of reservation.workflowStages) {
      if (stage.roleType === 'client-receipt-submission') continue; // handled by the client, not an approver
      const approverUsers = await findApproversByStage(stage, requesterDept, reservation);
      for (const approver of approverUsers) {
        if (!allApproverIds.has(approver.id)) {
          allApproverIds.add(approver.id);
          
          // Determine if they are the first pending approver or downstream
          const isFirstApprover = stage.status === 'pending';
          const title = isFirstApprover ? 'New Request Needs Review' : 'New Request Advance Notice';
          const message = isFirstApprover 
            ? `A new reservation for "${facility.name}" by ${user.name} requires your approval (Stage: ${stage.stageName}).`
            : `A new reservation for "${facility.name}" has been filed by ${user.name} and will eventually require your review (Stage: ${stage.stageName}).`;

          await prisma.notification.create({
            data: {
              type: 'pending',
              title,
              message,
              userId: approver.id,
              reservationId: reservation.id,
            },
          });
        }
      }
    }

    // Notify field personnel (Generator Operators / Electricians) via SMS hook when Standby Generator or electrical support is requested
    const fieldRolesRequested = new Set((personnelData || []).map((p) => p.role));
    if (hasStandbyGenerator) fieldRolesRequested.add('generator_operator');
    if (fieldRolesRequested.has('generator_operator') || fieldRolesRequested.has('electrician')) {
      for (const roleKey of ['generator_operator', 'electrician']) {
        if (!fieldRolesRequested.has(roleKey)) continue;
        sendFieldStaffSms({
          role: roleKey,
          to: roleKey,
          message: `UNC F.R.M.S. Alert: ${reservation.purpose} at ${facility.name} (${new Date(timeStart).toLocaleDateString()}) requested ${roleKey.replace(/_/g, ' ')}.`,
        }).catch(() => {});
      }
    }

    // Interview 13: Send receiving/coordination copy to active Lab Custodians when a Computer Lab is booked (non-approver)
    if (isComputerLabFacility(facility.name)) {
      try {
        const custodians = await prisma.user.findMany({
          where: { role: 'staff', subtype: 'lab_custodian', status: 'active' },
        });
        for (const custodian of custodians) {
          await prisma.notification.create({
            data: {
              type: 'personnel',
              title: 'Computer Lab Schedule Copy Received',
              message: `Coordination copy: "${reservation.purpose}" scheduled at ${facility.name} on ${new Date(timeStart).toLocaleDateString()} by ${user.name}. (Receiving & internet/access coordination only — no approval signature required.)`,
              userId: custodian.id,
              reservationId: reservation.id,
            },
          });
        }
      } catch (labErr) {
        console.error('Lab custodian notification error:', labErr);
      }
    }

    // Execute controlled VIP preemption if an authorized admin confirmed overriding conflicting approved event(s)
    let preemptedEvents = [];
    if (vipOverrideConflict && conflictingEntries.length > 0) {
      const preemptResult = await preemptConflictingReservations({
        prisma,
        actorUser: user,
        conflictingEntries,
        vipEventPurpose: reservation.purpose,
        vipAuthority,
        overrideReason: vipOverrideReason,
        newReservationId: reservation.id,
        findBookingConflict,
      });
      preemptedEvents = preemptResult.displaced || [];
    }

    res.status(201).json({
      ...reservation,
      ...(jointSponsorshipPayload ? { jointSponsorship: jointSponsorshipPayload } : {}),
      ...(preemptedEvents.length > 0 ? { preemptedEvents } : {}),
    });
  } catch (error) {
    console.error('POST /api/bookings error:', error);
    res.status(500).json({ error: 'Failed to create booking', details: String(error) });
  }
});

// POST /api/joint-contract - Upload/attach a signed Facility Usage Contract (GBMO Guideline #8)
app.post('/api/joint-contract', authenticateToken, async (req, res) => {
  try {
    const { reservationId, contractFileName, contractDataUrl } = req.body || {};
    if (!reservationId || !contractFileName) {
      return res.status(400).json({ error: 'reservationId and contractFileName are required' });
    }
    const actor = req.user;

    const reservation = await prisma.reservation.findUnique({
      where: { id: String(reservationId) },
      include: { facility: true, user: { select: SAFE_USER_SELECT } },
    });
    if (!reservation) return res.status(404).json({ error: 'Reservation not found' });

    const isOwner = reservation.userId === actor.id;
    const isAdminOrAccountant =
      actor.role === 'admin' ||
      (actor.role === 'staff' && ['accountant', 'accounting_staff'].includes(String(actor.subtype || '').toLowerCase()));
    if (!isOwner && !isAdminOrAccountant) {
      return res.status(403).json({ error: 'Not authorized to upload a contract for this reservation' });
    }

    const latestNote = await prisma.reservationNote.findFirst({
      where: { reservationId: reservation.id, kind: 'joint-sponsorship' },
      orderBy: { createdAt: 'desc' },
    });
    let currentMeta = { isJointSponsored: true, partnerName: 'Outside Co-Sponsor' };
    if (latestNote) {
      try {
        currentMeta = { ...currentMeta, ...JSON.parse(latestNote.message) };
      } catch {
        // fallback
      }
    }

    let savedUrl = null;
    if (typeof contractDataUrl === 'string' && contractDataUrl.startsWith('data:')) {
      const m = contractDataUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (m) {
        const safeBase = String(contractFileName).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
        const filename = `${Date.now()}_${safeBase}`;
        const uploadDir = path.join(__dirname, '..', 'public', 'uploads', 'contracts');
        await mkdir(uploadDir, { recursive: true });
        await writeFile(path.join(uploadDir, filename), Buffer.from(m[2], 'base64'));
        savedUrl = `/uploads/contracts/${filename}`;
      }
    }

    const updatedMeta = {
      ...currentMeta,
      isJointSponsored: true,
      contractFileName: String(contractFileName).trim(),
      contractUrl: savedUrl || currentMeta.contractUrl || null,
      uploadedAt: new Date().toISOString(),
      uploadedBy: actor.name || actor.email,
    };

    await prisma.reservationNote.create({
      data: {
        reservationId: reservation.id,
        kind: 'joint-sponsorship',
        authorEmail: actor.email,
        authorName: actor.name,
        authorRole: actor.subtype || actor.role,
        message: JSON.stringify(updatedMeta),
      },
    });

    // Notify Accountant / CFO and GBMO that the signed contract is attached
    const reviewers = await prisma.user.findMany({
      where: {
        status: 'active',
        OR: [
          { role: 'admin', subtype: 'gbmo' },
          { role: 'staff', subtype: { in: ['accountant', 'accounting_staff'] } },
        ],
      },
    });
    for (const reviewer of reviewers) {
      if (reviewer.id === actor.id) continue;
      await prisma.notification.create({
        data: {
          type: 'pending',
          title: 'Signed Joint-Sponsorship Contract Uploaded',
          message: `${actor.name} uploaded the signed Facility Usage Contract (${updatedMeta.contractFileName}) for "${reservation.purpose}" (Co-sponsor: ${updatedMeta.partnerName}) at ${reservation.facility?.name || 'the venue'}.`,
          userId: reviewer.id,
          reservationId: reservation.id,
        },
      });
    }

    await logActivity(prisma, {
      action: 'JOINT_CONTRACT_UPLOADED',
      entityType: 'Reservation',
      entityId: reservation.id,
      newValue: updatedMeta,
      performedBy: actor.email,
      userId: actor.id,
    });

    res.json({ jointSponsorship: updatedMeta });
  } catch (error) {
    console.error('POST /api/joint-contract error:', error);
    res.status(500).json({ error: 'Failed to upload signed contract' });
  }
});

// PATCH /api/bookings - Edit a pending reservation OR handle ?type=adviser confirmation actions
app.patch('/api/bookings', authenticateToken, async (req, res) => {
  try {
    await expireOverduePendingReservations(prisma);

    if (req.query.type === 'adviser') {
      const {
        reservationId,
        action,
        declineReason,
        endorsedAdviserName,
        endorsedAdviserEmail,
        overrideAdviserName,
        overrideAdviserEmail,
        proceedReason,
      } = req.body;
      if (!reservationId || !action) {
        return res.status(400).json({ error: 'reservationId and action are required' });
      }
      const reservation = await prisma.reservation.findUnique({
        where: { id: reservationId },
        include: { facility: true, user: { select: SAFE_USER_SELECT }, workflowStages: { orderBy: { stageOrder: 'asc' } } },
      });
      if (!reservation) return res.status(404).json({ error: 'Reservation not found' });
      const actorEmailLower = String(req.user.email || '').trim().toLowerCase();
      const isGbmoActor = isGbmoAdminUser(req.user);
      const isAssignedAdviser =
        (reservation.adviserEmail && reservation.adviserEmail.toLowerCase() === actorEmailLower) ||
        (reservation.endorsedAdviserEmail && reservation.endorsedAdviserEmail.toLowerCase() === actorEmailLower);
      if (['gbmo_override', 'gbmo_proceed_without_adviser'].includes(action)) {
        if (!isGbmoActor) {
          return res.status(403).json({ error: 'Only GBMO / Global Admin can perform adviser overrides.' });
        }
      } else if (!isGbmoActor && !isAssignedAdviser) {
        return res.status(403).json({ error: 'Only the assigned Organization Adviser or GBMO Admin can perform this action.' });
      }
      if (['cancelled', 'rejected', 'expired'].includes(reservation.status)) {
        return res.status(400).json({ error: `Cannot perform adviser action on a ${reservation.status} reservation.` });
      }

      let updateData = {};
      const notifs = [];
      const gbmAdmins = await prisma.user.findMany({ where: { role: 'admin', subtype: 'gbmo' } });
      const isEndorsedActor = Boolean(
        reservation.endorsedAdviserEmail &&
          reservation.endorsedAdviserEmail.toLowerCase() === actorEmailLower,
      );
      const actingAdviserName = isEndorsedActor
        ? (req.user.name || reservation.endorsedAdviserName || reservation.adviserName || 'Replacement Adviser')
        : (reservation.adviserName || req.user.name || 'Adviser');

      if (action === 'confirm') {
        updateData = { adviserStatus: 'confirmed' };
        notifs.push({
          type: 'adviser',
          title: 'Adviser Confirmed Attendance',
          message: `Your adviser (${actingAdviserName}) confirmed attendance for "${reservation.facility.name}".`,
          userId: reservation.userId,
          reservationId,
        });
      } else if (action === 'decline') {
        if (!String(declineReason || '').trim()) {
          return res.status(400).json({ error: 'Please provide a reason for declining' });
        }
        updateData = {
          adviserStatus: endorsedAdviserEmail ? 'endorsed' : 'declined',
          adviserDeclineReason: String(declineReason).trim(),
          ...(endorsedAdviserName ? { endorsedAdviserName } : {}),
          ...(endorsedAdviserEmail ? { endorsedAdviserEmail } : {}),
        };
        notifs.push({
          type: 'adviser',
          title: 'Adviser Cannot Attend',
          message: `${actingAdviserName} cannot attend "${reservation.facility.name}". Reason: "${String(declineReason).trim()}"${endorsedAdviserName ? ` Endorsed replacement: ${endorsedAdviserName}.` : ' GBMO will be notified to assign one.'}`,
          userId: reservation.userId,
          reservationId,
        });
        for (const g of gbmAdmins) {
          notifs.push({
            type: 'adviser',
            title: 'Adviser Declined — Action May Be Needed',
            message: `Adviser ${actingAdviserName} declined "${reservation.facility.name}" (by ${reservation.user.name}). Reason: "${String(declineReason).trim()}"${endorsedAdviserName ? ` Endorsed: ${endorsedAdviserName}.` : ''}`,
            userId: g.id,
            reservationId,
          });
        }
        if (endorsedAdviserEmail) {
          const endorsed = await prisma.user.findFirst({ where: { email: endorsedAdviserEmail } });
          if (endorsed) {
            notifs.push({
              type: 'adviser',
              title: 'You Have Been Endorsed as Adviser',
              message: `${actingAdviserName} endorsed you as replacement adviser for "${reservation.facility.name}" (by ${reservation.user.name}).`,
              userId: endorsed.id,
              reservationId,
            });
          }
        }
      } else if (action === 'gbmo_override') {
        if (!overrideAdviserName || !overrideAdviserEmail) {
          return res.status(400).json({ error: 'New adviser name and email are required' });
        }
        updateData = {
          adviserName: overrideAdviserName,
          adviserEmail: overrideAdviserEmail,
          adviserStatus: 'pending',
          adviserDeclineReason: null,
          endorsedAdviserName: null,
          endorsedAdviserEmail: null,
        };
        const newAdv = await prisma.user.findFirst({ where: { email: overrideAdviserEmail } });
        if (newAdv) {
          notifs.push({
            type: 'adviser',
            title: 'Adviser Assignment',
            message: `GBMO assigned you as adviser for "${reservation.facility.name}" (by ${reservation.user.name}).`,
            userId: newAdv.id,
            reservationId,
          });
        }
        notifs.push({
          type: 'adviser',
          title: 'Adviser Reassigned by GBMO',
          message: `GBMO assigned ${overrideAdviserName} as adviser for your reservation at "${reservation.facility.name}".`,
          userId: reservation.userId,
          reservationId,
        });
      } else if (action === 'gbmo_proceed_without_adviser') {
        if (!String(proceedReason || '').trim()) {
          return res.status(400).json({ error: 'A reason for allowing the event to proceed without an adviser is required.' });
        }
        updateData = {
          adviserStatus: 'gbmo_approved_no_adviser',
          adviserDeclineReason: String(proceedReason).trim(),
        };
        notifs.push({
          type: 'adviser',
          title: 'Event Cleared to Proceed Without Adviser',
          message: `GBMO cleared your reservation at "${reservation.facility.name}" to proceed without an adviser. Reason: "${String(proceedReason).trim()}"`,
          userId: reservation.userId,
          reservationId,
        });
        if (reservation.adviserEmail) {
          const advUser = await prisma.user.findFirst({ where: { email: reservation.adviserEmail } });
          if (advUser) {
            notifs.push({
              type: 'adviser',
              title: 'Event Proceeding Without Your Attendance',
              message: `GBMO cleared ${reservation.user.name}'s event at "${reservation.facility.name}" to proceed without your confirmation. Reason: "${String(proceedReason).trim()}"`,
              userId: advUser.id,
              reservationId,
            });
          }
        }
      } else {
        return res.status(400).json({ error: 'Unknown adviser action' });
      }

      const updated = await prisma.reservation.update({
        where: { id: reservationId },
        data: updateData,
      });

      // Synchronize the parallel Organization Adviser workflow stage & unlock downstream stages when confirmed/cleared
      if (action === 'confirm' || action === 'gbmo_proceed_without_adviser') {
        const pendingAdviserStage = reservation.workflowStages.find(
          (s) =>
            s.status === 'pending' &&
            (s.roleType === 'organization-adviser' || (s.stageName || '').toLowerCase().includes('organization adviser')),
        );
        if (pendingAdviserStage) {
          await prisma.workflowStage.update({
            where: { id: pendingAdviserStage.id },
            data: {
              status: 'approved',
              approvedAt: new Date(),
              comments:
                action === 'confirm'
                  ? `Adviser attendance confirmed by ${actingAdviserName}.`
                  : `Cleared by GBMO without adviser attendance: ${String(proceedReason || '').trim()}`,
            },
          });
          const refreshedStages = await prisma.workflowStage.findMany({
            where: { reservationId },
            orderBy: { stageOrder: 'asc' },
          });
          const unlockable = getUnlockableStages(refreshedStages);
          const liveDir = await loadLiveOrgDirectory(prisma);
          const sp = resolveSponsorRouting(reservation.requestingOrg, reservation.user?.department, liveDir);
          const reqDept = sp.shouldSkipDeanStage ? '' : (sp.targetDepartment || '');
          for (const nextStage of unlockable) {
            await prisma.workflowStage.update({
              where: { id: nextStage.id },
              data: { status: 'pending' },
            });
            const nextApprovers = await findApproversByStage(nextStage, reqDept, reservation);
            for (const approver of nextApprovers) {
              notifs.push({
                type: 'pending',
                title: 'Request Ready for Your Review',
                message: `A reservation for "${reservation.facility.name}" by ${reservation.user.name} needs your approval (Stage ${nextStage.stageOrder}: ${nextStage.stageName}).`,
                userId: approver.id,
                reservationId,
              });
            }
          }
        }
      }

      for (const n of notifs) {
        await prisma.notification.create({ data: n });
      }
      return res.json({ success: true, reservation: updated });
    }

    const {
      id,
      purpose,
      facilityName,
      timeStart,
      timeEnd,
      dates,
      dateTimes,
      expectedAttendees,
      personnelNeeded,
      layoutFileUrl,
      layoutDescription,
    } = req.body;
    if (!id) return res.status(400).json({ error: 'Reservation ID required' });

    const reservation = await prisma.reservation.findUnique({
      where: { id },
      include: { workflowStages: { orderBy: { stageOrder: 'asc' } }, facility: true, user: { select: SAFE_USER_SELECT } }
    });
    if (!reservation) return res.status(404).json({ error: 'Reservation not found' });
    if (reservation.userId !== req.user.id && !isGbmoAdminUser(req.user)) {
      return res.status(403).json({ error: 'Only the reservation owner or GBMO Admin can edit this reservation.' });
    }
    if (reservation.status === 'cancelled') {
      return res.status(400).json({ error: 'Cancelled reservations cannot be edited' });
    }
    if (reservation.status === 'expired') {
      return res.status(400).json({ error: 'Expired reservations cannot be edited' });
    }
    if (reservation.status !== 'pending') {
      return res.status(400).json({ error: 'Only pending reservations can be edited' });
    }

    // Resolve target facility if requester changed venue
    let targetFacility = reservation.facility;
    if (facilityName && String(facilityName).trim() && String(facilityName).trim() !== reservation.facility?.name) {
      const cleanFacName = String(facilityName).trim();
      let foundFac = await prisma.facility.findUnique({ where: { name: cleanFacName } });
      if (!foundFac) {
        foundFac = await prisma.facility.create({
          data: {
            name: cleanFacName,
            type: 'academic',
            capacity: parseInt(expectedAttendees) || reservation.expectedAttendees || 50,
            isAvailable: true,
          },
        });
      }
      if (
        foundFac.isAvailable === false ||
        (foundFac.facilityStatus && foundFac.facilityStatus !== 'available')
      ) {
        return res.status(409).json({
          error: `"${foundFac.name}" is currently unavailable (${foundFac.facilityStatus || 'closed for booking'}) and cannot accept reservations.`,
        });
      }
      targetFacility = foundFac;
    }

    const effTimeStart = timeStart || reservation.timeStart;
    const effTimeEnd = timeEnd || reservation.timeEnd;
    const effDates = dates !== undefined ? dates : reservation.dates;
    const effDateTimes = dateTimes !== undefined ? dateTimes : reservation.dateTimes;
    const scheduleChanged = Boolean(timeStart || timeEnd || dates !== undefined || dateTimes !== undefined);

    if (scheduleChanged || facilityName) {
      const isExistingVip = String(reservation.specialConsideration || '').includes('[VIP / IMMEDIATE EVENT EXCEPTION');
      const scheduleCheck = validateBookingSchedule({
        dates: effDates,
        dateTimes: effDateTimes,
        timeStart: effTimeStart,
        timeEnd: effTimeEnd,
        isVipException: isExistingVip || Boolean(req.body.isVipException),
        rawSpecialConsideration: req.body.specialConsideration || reservation.specialConsideration || '',
        enforceLeadTime: scheduleChanged,
      });
      if (!scheduleCheck.ok) {
        return res.status(400).json({ error: scheduleCheck.error });
      }

      const blockedConflict = await findBlockedDateConflict(
        prisma,
        targetFacility?.id,
        targetFacility?.name || '',
        {
          timeStart: effTimeStart,
          timeEnd: effTimeEnd,
          dates: effDates,
          dateTimes: effDateTimes,
        }
      );
      if (blockedConflict) {
        return res.status(409).json({
          error: `"${blockedConflict.facilityName}" is blocked on ${blockedConflict.slot.dateLabel} (${blockedConflict.reason}). Please choose a different date or venue.`,
        });
      }

      const approvedReservations = await prisma.reservation.findMany({
        where: {
          id: { not: id },
          status: { in: ['approved', 'confirmed'] },
        },
        include: { facility: true },
      });
      const editConflict = findBookingConflict(
        {
          id,
          facilityName: targetFacility?.name || '',
          timeStart: effTimeStart,
          timeEnd: effTimeEnd,
          dates: effDates,
          dateTimes: effDateTimes,
        },
        approvedReservations
      );
      if (editConflict) {
        return res.status(409).json({
          error: formatConflictMessage(editConflict),
          conflict: editConflict,
        });
      }
    }

    const updateData = {};
    if (purpose) updateData.purpose = purpose;
    if (targetFacility && targetFacility.id !== reservation.facilityId) {
      updateData.facilityId = targetFacility.id;
    }
    if (timeStart) updateData.timeStart = new Date(timeStart);
    if (timeEnd) updateData.timeEnd = new Date(timeEnd);
    if (dates !== undefined) updateData.dates = dates;
    if (dateTimes !== undefined) updateData.dateTimes = dateTimes;
    if (expectedAttendees !== undefined) updateData.expectedAttendees = parseInt(expectedAttendees) || 0;
    if (layoutFileUrl !== undefined) updateData.layoutFileUrl = layoutFileUrl || null;
    if (layoutDescription !== undefined) updateData.layoutDescription = layoutDescription || null;
    if (reservation.adviserName) {
      updateData.adviserStatus = 'pending';
      updateData.adviserDeclineReason = null;
      updateData.endorsedAdviserName = null;
      updateData.endorsedAdviserEmail = null;
    }

    // Reset workflow stages using the shared simultaneous Track A / Track B initial-stage rules
    const reopenedInitialStages = [];
    for (const stage of reservation.workflowStages) {
      const nextStatus = getInitialStageStatus(stage.roleType, reservation.workflowStages);
      await prisma.workflowStage.update({
        where: { id: stage.id },
        data: { status: nextStatus, comments: null, approvedAt: null },
      });
      if (nextStatus === 'pending') {
        reopenedInitialStages.push(stage);
      }
    }

    // Update personnel if provided
    if (Array.isArray(personnelNeeded)) {
      await prisma.reservationPersonnel.deleteMany({ where: { reservationId: id } });
      if (personnelNeeded.length > 0) {
        await prisma.reservationPersonnel.createMany({
          data: personnelNeeded.map((entry) => {
            if (typeof entry === 'string') return { reservationId: id, role: entry };
            const min = Math.max(1, parseInt(entry.min ?? entry.minStaff, 10) || 1);
            const maxRaw = parseInt(entry.max ?? entry.maxStaff, 10);
            return { reservationId: id, role: String(entry.role), minStaff: min, maxStaff: Number.isNaN(maxRaw) ? null : Math.max(min, maxRaw) };
          })
        });
      }
    }

    const updated = await prisma.reservation.update({
      where: { id },
      data: updateData,
      include: { facility: true, user: { select: SAFE_USER_SELECT }, workflowStages: { orderBy: { stageOrder: 'asc' } }, personnel: true }
    });

    // Notify initial-stage approvers that the edited reservation requires re-review
    const editReqDept = updated.user?.department || updated.requestingOrg || '';
    const notifiedIds = new Set();
    for (const stage of reopenedInitialStages) {
      if (stage.roleType === 'client-receipt-submission') continue;
      const approvers = await findApproversByStage(stage, editReqDept, updated);
      for (const approver of approvers) {
        if (!approver?.id || approver.id === updated.userId || notifiedIds.has(approver.id)) continue;
        notifiedIds.add(approver.id);
        await prisma.notification.create({
          data: {
            type: 'pending',
            title: 'Reservation Updated — Re-review Needed',
            message: `${updated.user?.name || 'A requester'} edited their reservation "${updated.purpose}" at ${updated.facility?.name || 'the venue'}. Approval stages were refreshed for your review.`,
            userId: approver.id,
            reservationId: updated.id,
          },
        });
      }
    }

    res.json(updated);
  } catch (error) {
    console.error('PATCH /api/bookings error:', error);
    res.status(500).json({ error: 'Failed to update booking', details: String(error) });
  }
});

// DELETE /api/bookings - Cancel a pending reservation while preserving audit history and notifying approvers
app.delete('/api/bookings', authenticateToken, async (req, res) => {
  try {
    await expireOverduePendingReservations(prisma);
    const id = req.body?.id || req.query?.id;
    const reason = req.body?.reason || '';
    if (!id) return res.status(400).json({ error: 'Reservation ID required' });

    const actorUser = req.user;

    const result = await cancelReservation({
      prisma,
      reservationId: String(id),
      actorUser,
      reason,
      findApproversByStage,
    });

    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }

    res.json({
      success: true,
      message: 'Reservation cancelled',
      reservation: result.reservation,
    });
  } catch (error) {
    console.error('DELETE /api/bookings error:', error);
    res.status(500).json({ error: 'Failed to cancel booking', details: String(error) });
  }
});

// ============================================================
// APPROVAL ROUTES
// ============================================================

// POST /api/approve - Approve or reject a stage
app.post('/api/approve', authenticateToken, async (req, res) => {
  try {
    const { stageId, action, comments } = req.body;
    // Always derive approver identity from verified JWT (never trust req.body.userEmail)
    const userEmail = req.user.email;

    if (!stageId || !action || !userEmail) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const actorActiveCheck = await checkUserActiveForTransaction(prisma, userEmail);
    if (!actorActiveCheck.ok) {
      return res.status(403).json({ error: actorActiveCheck.error });
    }

    await expireOverduePendingReservations(prisma);

    const stage = await prisma.workflowStage.findUnique({
      where: { id: stageId },
      include: {
        reservation: {
          include: {
            user: { select: SAFE_USER_SELECT },
            facility: true,
            workflowStages: { orderBy: { stageOrder: 'asc' } },
            resourceRequests: { include: { resource: true } },
          },
        },
      },
    });

    if (!stage) {
      return res.status(404).json({ error: 'Workflow stage not found' });
    }

    if (stage.reservation.status === 'cancelled' || stage.status === 'cancelled') {
      return res.status(400).json({
        error: 'This reservation request was cancelled by the requester.',
      });
    }

    if (
      stage.reservation.status === 'expired' ||
      stage.status === 'expired' ||
      isReservationExpired(stage.reservation)
    ) {
      return res.status(400).json({
        error: 'This reservation request has expired because its scheduled event date has already passed without approval.',
      });
    }

    if (stage.status !== 'pending') {
      return res.status(400).json({ error: 'Only pending stages can be acted upon' });
    }

    const reservation = stage.reservation;
    const allStages = reservation.workflowStages;

    // Strict Stage-Role Authorization Matrix (supports both direct and endorsed approvers)
    const stageAuth = canUserActOnWorkflowStage(req.user, stage, reservation);
    if (!stageAuth.allowed) {
      return res.status(403).json({
        error: stageAuth.reason || 'You are not authorized to act on this workflow stage.',
      });
    }

    const liveOrgDirectory = await loadLiveOrgDirectory(prisma);
    const sponsorRouting = resolveSponsorRouting(reservation.requestingOrg, reservation.user?.department, liveOrgDirectory);
    const requesterDept = sponsorRouting.shouldSkipDeanStage ? '' : (sponsorRouting.targetDepartment || '');

    // Enforce organization-adviser ownership when stage is Organization Adviser
    const stageNameLower = (stage.stageName || '').toLowerCase();
    const isOrgAdviserStage =
      stage.roleType === 'organization-adviser' || stageNameLower.includes('organization adviser');
    if (isOrgAdviserStage && reservation.adviserEmail) {
      const actor = await prisma.user.findUnique({ where: { email: userEmail } });
      if (actor && actor.role !== 'admin') {
        const actorEmailLower = String(userEmail || '').trim().toLowerCase();
        const assignedLower = String(reservation.adviserEmail || '').trim().toLowerCase();
        const endorsedLower = String(reservation.endorsedAdviserEmail || '').trim().toLowerCase();
        if (actorEmailLower !== assignedLower && (!endorsedLower || actorEmailLower !== endorsedLower)) {
          return res.status(403).json({
            error: 'Organization Adviser approval conflict: Only the assigned organization adviser may approve or decline this stage.',
          });
        }
      }
    }

    // Enforce same-department scoping for Dean / Department Head (initial-faculty) stage
    const isFacultyStage =
      stage.roleType === 'initial-faculty' ||
      stageNameLower.includes('dean') ||
      stageNameLower.includes('department head');
    if (isFacultyStage) {
      const actor = await prisma.user.findUnique({ where: { email: userEmail } });
      if (actor && actor.role !== 'admin') {
        const approverDept = actor.endorsedByDepartment || actor.department || '';
        if (!isSameDepartment(approverDept, requesterDept)) {
          return res.status(403).json({
            error: 'Department Head approval conflict: You can only approve or decline requests from users in your own department.',
          });
        }
      }
    }

    if (action === 'approve') {
      // Prevent approving if another reservation for the same venue and overlapping schedule is already approved/confirmed
      const existingApproved = await prisma.reservation.findMany({
        where: {
          id: { not: reservation.id },
          status: { in: ['approved', 'confirmed'] },
        },
        include: { facility: true },
      });
      const existingConflict = findBookingConflict(
        {
          id: reservation.id,
          facilityName: reservation.facility?.name || '',
          timeStart: reservation.timeStart,
          timeEnd: reservation.timeEnd,
          dates: reservation.dates,
          dateTimes: reservation.dateTimes,
        },
        existingApproved
      );
      if (existingConflict) {
        return res.status(409).json({
          error: `Cannot approve: ${formatConflictMessage(existingConflict)}`,
          conflict: existingConflict,
        });
      }

      if (reservation.resourceRequests && reservation.resourceRequests.length > 0) {
        const resourceValidation = await validateResourceAvailability(prisma, {
          requestedItems: reservation.resourceRequests,
          schedule: {
            dates: reservation.dates,
            dateTimes: reservation.dateTimes,
            timeStart: reservation.timeStart,
            timeEnd: reservation.timeEnd,
          },
          excludeReservationId: reservation.id,
        });
        if (!resourceValidation.ok) {
          return res.status(409).json({
            error: `Cannot approve: ${formatResourceConflictMessage(resourceValidation.conflicts)}`,
            conflicts: resourceValidation.conflicts,
          });
        }
      }

      await prisma.workflowStage.update({
        where: { id: stageId },
        data: { status: 'approved', comments, approvedAt: new Date() },
      });

      if (isOrgAdviserStage) {
        await prisma.reservation.update({
          where: { id: reservation.id },
          data: { adviserStatus: 'confirmed' },
        });
      }

      // Re-read stage statuses and unlock any stage whose prerequisites are now approved
      // (GBMO waits for Safety + Venue Coordinator, client receipt waits for the invoice, etc.)
      const refreshedStages = await prisma.workflowStage.findMany({
        where: { reservationId: reservation.id },
        orderBy: { stageOrder: 'asc' },
      });
      const unlockable = getUnlockableStages(refreshedStages);

      if (unlockable.length > 0) {
        for (const nextStage of unlockable) {
          await prisma.workflowStage.update({
            where: { id: nextStage.id },
            data: { status: 'pending' },
          });
          nextStage.status = 'pending';

          if (nextStage.roleType === 'client-receipt-submission') {
            // If the client already uploaded proof before the Accountant finished invoicing,
            // auto-advance client-receipt-submission and unlock accountant-revalidation to prevent deadlock.
            const existingProof = await prisma.payment.findFirst({
              where: { reservationId: reservation.id, paymentStatus: 'pending_verification' },
            });
            if (existingProof) {
              await prisma.workflowStage.update({
                where: { id: nextStage.id },
                data: {
                  status: 'approved',
                  comments: 'Early payment proof already submitted by client.',
                  approvedAt: new Date(),
                },
              });
              nextStage.status = 'approved';
              const newlyUnlocked = getUnlockableStages(refreshedStages);
              for (const revalStage of newlyUnlocked) {
                await prisma.workflowStage.update({
                  where: { id: revalStage.id },
                  data: { status: 'pending' },
                });
                revalStage.status = 'pending';
                const revalApprovers = await findApproversByStage(revalStage, requesterDept, reservation);
                for (const approver of revalApprovers) {
                  await prisma.notification.create({
                    data: {
                      type: 'payment',
                      title: 'Official Receipt Ready for Cross-Referencing',
                      message: `The client submitted an Official Receipt for "${reservation.facility.name}". Please cross-reference it against the issued invoice.`,
                      userId: approver.id,
                      reservationId: reservation.id,
                    },
                  });
                }
              }
              continue;
            }
            await prisma.notification.create({
              data: {
                type: 'payment',
                title: 'Invoice Issued - Submit Your Official Receipt',
                message: `The Accountant has issued your invoice for "${reservation.facility.name}". Please review the total, pay at the UNC Cashier, then submit your Official Receipt (OR). If the amount is more than you can afford, use "Can't afford this amount?" on the Payments page to ask for a cost reduction or cancel.`,
                userId: reservation.userId,
                reservationId: reservation.id,
              },
            });
            continue;
          }

          // Notify the next approver(s)
          const nextApprovers = await findApproversByStage(nextStage, requesterDept, reservation);
          for (const approver of nextApprovers) {
            await prisma.notification.create({
              data: {
                type: 'pending',
                title: 'Request Ready for Your Review',
                message: `A reservation for "${reservation.facility.name}" by ${reservation.user.name} needs your approval (Stage ${nextStage.stageOrder}: ${nextStage.stageName}).`,
                userId: approver.id,
                reservationId: reservation.id,
              },
            });
          }
        }

        // Notify requester of progress
        await prisma.notification.create({
          data: {
            type: 'approval',
            title: `Approvals Progressing`,
            message: `Your reservation for "${reservation.facility.name}" has been approved by ${stage.stageName}. Now pending: ${unlockable.map((u) => u.stageName).join(', ')}.`,
            userId: reservation.userId,
            reservationId: reservation.id,
          },
        });
      } else if (isWorkflowComplete(refreshedStages)) {
        {
          // Final stage - fully approved
        // Final stage - fully approved
        await prisma.reservation.update({
          where: { id: reservation.id },
          data: { status: 'approved' },
        });

        await prisma.resourceRequest.updateMany({
          where: { reservationId: reservation.id, status: 'pending' },
          data: { status: 'approved' },
        });

        // Automatically reject any competing pending reservations that overlap with this newly approved booking
        const otherPending = await prisma.reservation.findMany({
          where: {
            id: { not: reservation.id },
            status: 'pending',
          },
          include: { facility: true },
        });
        for (const pendingRes of otherPending) {
          const conflictWithApproved = findBookingConflict(
            {
              id: pendingRes.id,
              facilityName: pendingRes.facility?.name || '',
              timeStart: pendingRes.timeStart,
              timeEnd: pendingRes.timeEnd,
              dates: pendingRes.dates,
              dateTimes: pendingRes.dateTimes,
            },
            [{ ...reservation, status: 'approved' }]
          );
          if (conflictWithApproved) {
            await prisma.reservation.update({
              where: { id: pendingRes.id },
              data: { status: 'rejected' },
            });
            await prisma.resourceRequest.updateMany({
              where: {
                reservationId: pendingRes.id,
                status: { in: ['pending', 'approved', 'prepared'] },
              },
              data: { status: 'rejected' },
            });
            await prisma.workflowStage.updateMany({
              where: {
                reservationId: pendingRes.id,
                status: { in: ['pending', 'waiting'] },
              },
              data: {
                status: 'rejected',
                comments: 'Automatically rejected due to schedule conflict with a confirmed booking.',
                approvedAt: new Date(),
              },
            });
            await prisma.notification.create({
              data: {
                type: 'rejection',
                title: 'Request Unavailable (Venue Conflict)',
                message: `Your pending reservation for "${pendingRes.facility?.name || reservation.facility.name}" was automatically declined because another request for the same venue and schedule (${conflictWithApproved.dateLabel}) received final approval.`,
                userId: pendingRes.userId,
                reservationId: pendingRes.id,
              },
            });
          }
        }

        await prisma.notification.create({
          data: {
            type: 'approval',
            title: 'Request Fully Approved! 🎉',
            message: `Your reservation for "${reservation.facility.name}" has been fully approved!`,
            userId: reservation.userId,
            reservationId: reservation.id,
          },
        });

        if (isComputerLabFacility(reservation.facility?.name)) {
          const custodians = await prisma.user.findMany({
            where: { role: 'staff', subtype: 'lab_custodian', status: 'active' },
          });
          for (const custodian of custodians) {
            await prisma.notification.create({
              data: {
                type: 'personnel',
                title: 'Confirmed Computer Lab Schedule Copy',
                message: `Confirmed schedule: "${reservation.purpose}" at ${reservation.facility.name} (${new Date(reservation.timeStart).toLocaleString()}). Ready for room & internet coordination.`,
                userId: custodian.id,
                reservationId: reservation.id,
              },
            });
          }
        }

        // Notify all requested personnel (Janitors, Electricians, etc.)
        const personnelReqs = await prisma.reservationPersonnel.findMany({
          where: { reservationId: reservation.id }
        });
        
        if (personnelReqs.length > 0) {
          const requestedRoles = personnelReqs.map(p => p.role);
            const rangeByRole = new Map(personnelReqs.map(p => [p.role, p.maxStaff && p.maxStaff !== p.minStaff ? `${p.minStaff}-${p.maxStaff}` : `${p.minStaff}`]));
          // Find staff whose subtype matches the requested roles
          const staffToNotify = await prisma.user.findMany({
            where: { role: 'staff', subtype: { in: requestedRoles } }
          });
          
          for (const staff of staffToNotify) {
            await prisma.notification.create({
              data: {
                type: 'pending',
                title: 'Support Service Required',
                message: `Support (${staff.subtype}) is required for an approved event at "${reservation.facility.name}": ${rangeByRole.get(staff.subtype) || 1} staff needed. Unit heads: please open the request and enter the NAMES of the staff you assign (for liability). If anything changes before the event (absence, shortage), post a heads-up note.`,
                userId: staff.id,
                reservationId: reservation.id,
              },
            });
            if (['generator_operator', 'electrician'].includes(staff.subtype || '')) {
              sendFieldStaffSms({
                role: staff.subtype,
                to: staff.email,
                message: `APPROVED DEPLOYMENT: ${reservation.purpose} at ${reservation.facility.name} (${new Date(reservation.timeStart).toLocaleString()}). Required: ${rangeByRole.get(staff.subtype) || 1} staff.`,
              }).catch(() => {});
            }
          }
        }
        }
      } else {
        // Other offices / tracks are still pending, so just notify the requester of this stage's approval
        await prisma.notification.create({
          data: {
            type: 'approval',
            title: `Stage Approved`,
            message: `Your reservation for "${reservation.facility.name}" has been approved by ${stage.stageName}. Still waiting for other offices.`,
            userId: reservation.userId,
            reservationId: reservation.id,
          },
        });
      }
    } else {
      // REJECT
      await prisma.workflowStage.update({
        where: { id: stageId },
        data: { status: 'rejected', comments, approvedAt: new Date() },
      });

      await prisma.reservation.update({
        where: { id: reservation.id },
        data: {
          status: 'rejected',
          ...(isOrgAdviserStage
            ? { adviserStatus: 'declined', adviserDeclineReason: comments || null }
            : {}),
        },
      });

      await prisma.resourceRequest.updateMany({
        where: {
          reservationId: reservation.id,
          status: { in: ['pending', 'approved', 'prepared'] },
        },
        data: { status: 'rejected' },
      });

      await prisma.notification.create({
        data: {
          type: 'rejection',
          title: 'Request Rejected',
          message: `Your reservation for "${reservation.facility.name}" has been rejected at Stage ${stage.stageOrder} (${stage.stageName}).${comments ? ' Reason: ' + comments : ''}`,
          userId: reservation.userId,
          reservationId: reservation.id,
        },
      });
    }

    const updated = await prisma.reservation.findUnique({
      where: { id: reservation.id },
      include: {
        user: { select: SAFE_USER_SELECT },
        facility: true,
        workflowStages: { orderBy: { stageOrder: 'asc' } },
      },
    });

    await logActivity(prisma, {
      action: action === 'approve' ? 'STAGE_APPROVED' : 'STAGE_REJECTED',
      entityType: 'Reservation',
      entityId: reservation.id,
      newValue: { stage: stage.stageName, status: updated?.status, comments: comments || null },
      performedBy: userEmail,
      userId: actorActiveCheck.user?.id,
    });

    res.json(updated);
  } catch (error) {
    console.error('POST /api/approve error:', error);
    res.status(500).json({ error: 'Failed to process approval' });
  }
});

// ============================================================
// NOTIFICATION ROUTES
// ============================================================

app.get('/api/notifications', authenticateToken, async (req, res) => {
  try {
    await expireOverduePendingReservations(prisma);

    const notifications = await prisma.notification.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json(notifications);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
});

app.patch('/api/notifications', authenticateToken, async (req, res) => {
  try {
    const { id, markAll } = req.body;

    if (markAll) {
      await prisma.notification.updateMany({
        where: { userId: req.user.id, read: false },
        data: { read: true },
      });
      return res.json({ success: true });
    }

    if (id) {
      const existing = await prisma.notification.findUnique({ where: { id: String(id) } });
      if (!existing) return res.status(404).json({ error: 'Notification not found' });
      if (existing.userId !== req.user.id) {
        return res.status(403).json({ error: 'Not authorized to modify this notification' });
      }
      const notification = await prisma.notification.update({
        where: { id: String(id) },
        data: { read: true },
      });
      return res.json(notification);
    }

    res.status(400).json({ error: 'Missing id or markAll' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update notification' });
  }
});

app.delete('/api/notifications', authenticateToken, async (req, res) => {
  try {
    const id = req.body?.id || req.query?.id;

    if (id) {
      const existing = await prisma.notification.findUnique({ where: { id: String(id) } });
      if (!existing) return res.status(404).json({ error: 'Notification not found' });
      if (existing.userId !== req.user.id) {
        return res.status(403).json({ error: 'Not authorized to delete this notification' });
      }
      await prisma.notification.delete({ where: { id: String(id) } });
      return res.json({ success: true, deletedCount: 1 });
    }

    const result = await prisma.notification.deleteMany({ where: { userId: req.user.id } });
    return res.json({ success: true, deletedCount: result.count });
  } catch (error) {
    console.error('DELETE /api/notifications error:', error);
    res.status(500).json({ error: 'Failed to clear notifications' });
  }
});

// ============================================================
// EQUIPMENT ROUTES
// ============================================================

app.get('/api/equipment', async (req, res) => {
  try {
    const resources = await prisma.resource.findMany({ orderBy: { name: 'asc' } });
    res.json(resources);
  } catch (error) { res.status(500).json({ error: 'Failed to fetch equipment' }); }
});

app.get('/api/resources', async (req, res) => {
  try {
    await expireOverduePendingReservations(prisma);
    const { dateStart, dateEnd, startDate, endDate, dates, dateTimes } = req.query;
    const effStart = dateStart || startDate;
    const effEnd = dateEnd || endDate;

    if ((effStart && effEnd) || dates) {
      const { availabilityById, resources: enriched } = await computeInventoryAvailability(prisma, {
        startDate: effStart ? String(effStart) : undefined,
        endDate: effEnd ? String(effEnd) : undefined,
        dates: dates ? String(dates) : undefined,
        dateTimes: dateTimes ? String(dateTimes) : undefined,
      });

      const allAllocations = prisma.resourceLocationAllocation
        ? await prisma.resourceLocationAllocation.findMany({ orderBy: { location: 'asc' } })
        : [];
      const allocationsByResourceId = new Map();
      for (const alloc of allAllocations) {
        if (!allocationsByResourceId.has(alloc.resourceId)) {
          allocationsByResourceId.set(alloc.resourceId, []);
        }
        allocationsByResourceId.get(alloc.resourceId).push(alloc);
      }

      return res.json(enriched.map(resource => {
        const hasBreakdown = resource.goodQuantity + resource.fairQuantity +
          resource.underRepairQuantity + resource.damagedQuantity +
          resource.unrepairableQuantity > 0;
        const goodQuantity = hasBreakdown
          ? resource.goodQuantity
          : Math.max(0, resource.quantity - resource.underRepairQuantity -
            resource.damagedQuantity - resource.unrepairableQuantity);
        const fairQuantity = hasBreakdown ? resource.fairQuantity : 0;
        return {
          ...resource,
          goodQuantity,
          fairQuantity,
          needsRepairQuantity: resource.underRepairQuantity,
          missingQuantity: resource.unrepairableQuantity,
          available: availabilityById[resource.id] ?? resource.availableQuantity,
          locationAllocations: allocationsByResourceId.get(resource.id) || [],
        };
      }));
    }

    const resources = await prisma.resource.findMany({
      include: prisma.resourceLocationAllocation
        ? { locationAllocations: { orderBy: { location: 'asc' } } }
        : undefined,
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
    res.json(resources.map(resource => {
      const hasBreakdown = resource.goodQuantity + resource.fairQuantity +
        resource.underRepairQuantity + resource.damagedQuantity +
        resource.unrepairableQuantity > 0;
      const goodQuantity = hasBreakdown
        ? resource.goodQuantity
        : Math.max(0, resource.quantity - resource.underRepairQuantity -
          resource.damagedQuantity - resource.unrepairableQuantity);
      const fairQuantity = hasBreakdown ? resource.fairQuantity : 0;
      return {
        ...resource,
        goodQuantity,
        fairQuantity,
        needsRepairQuantity: resource.underRepairQuantity,
        missingQuantity: resource.unrepairableQuantity,
        available: getUsableResourceQuantity(resource),
      };
    }));
  } catch (error) { res.status(500).json({ error: 'Failed to fetch resources' }); }
});

app.get('/api/equipment-requests', authenticateToken, async (req, res) => {
  try {
    await expireOverduePendingReservations(prisma);
    const { category, status, reservationId } = req.query;
    const where = {};
    if (reservationId) where.reservationId = String(reservationId);
    if (status && status !== 'all') where.status = String(status);
    if (category && category !== 'all') {
      where.resource = { category: String(category) };
    }
    const reqs = await prisma.resourceRequest.findMany({
      where,
      include: {
        resource: true,
        reservation: {
          include: { user: { select: SAFE_USER_SELECT }, facility: true }
        }
      },
      orderBy: { id: 'desc' },
    });
    const mappedReqs = reqs.map(r => ({ ...r, equipment: r.resource }));
    res.json(mappedReqs);
  } catch (error) { res.status(500).json({ error: 'Failed to fetch resource requests' }); }
});

app.patch('/api/equipment-requests', authenticateToken, async (req, res) => {
  try {
    if (!canManageResources(req.user)) {
      return res.status(403).json({ error: 'Only authorized inventory managers (GBMO, ICT, or Property Office) can update equipment requests.' });
    }
    const { id, status } = req.body;
    const result = await applyEquipmentRequestUpdate(prisma, {
      id,
      status,
      user: req.user,
    });
    if (result.error) {
      return res.status(result.errorStatus || 400).json({ error: result.error });
    }
    res.json(result.updated);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update resource request', details: String(error) });
  }
});

app.get('/api/inventory/availability', async (req, res) => {
  const { startDate, endDate, dates, dateTimes, excludeReservationId } = req.query;
  if (!startDate && !endDate && !dates) {
    return res.status(400).json({ error: 'Missing dates' });
  }

  try {
    await expireOverduePendingReservations(prisma);
    const result = await computeInventoryAvailability(prisma, {
      startDate: startDate ? String(startDate) : undefined,
      endDate: endDate ? String(endDate) : undefined,
      dates: dates ? String(dates) : undefined,
      dateTimes: dateTimes ? String(dateTimes) : undefined,
      excludeReservationId: excludeReservationId ? String(excludeReservationId) : undefined,
    });
    res.json({
      availability: result.availability,
      availabilityById: result.availabilityById,
      resources: result.resources,
    });
  } catch (error) { res.status(500).json({ error: 'Failed to fetch availability' }); }
});

app.post('/api/resources', authenticateToken, async (req, res) => {
  try {
    if (!canManageResources(req.user)) {
      return res.status(403).json({ error: 'Only Admin, ICT Office, or Property Office can add inventory resources.' });
    }
    const {
      name, category, quantity, condition, location, notes, managedBy, rentalFee, isShareable,
      goodQuantity, fairQuantity, underRepairQuantity, damagedQuantity, unrepairableQuantity,
      locationAllocations,
    } = req.body;
    if (!name || !category) return res.status(400).json({ error: 'Name and category required' });

    const normalizedCategory = category === 'quantity' ? 'physical' : category;
    if (!canManageResourceRecord(req.user, { category: normalizedCategory, managedBy })) {
      return res.status(403).json({ error: 'You are not authorized to create resources for this office category.' });
    }
    let createData;

    if (Array.isArray(locationAllocations) && locationAllocations.length > 0) {
      const { allocations, error } = normalizeLocationAllocations(locationAllocations);
      if (error) return res.status(400).json({ error });
      const rollup = rollupResourceFromAllocations(allocations);
      createData = {
        name: String(name).trim(),
        category: normalizedCategory,
        quantity: rollup.quantity,
        condition: rollup.condition,
        location: rollup.locationSummary || location || null,
        notes,
        managedBy: managedBy || (normalizedCategory === 'ict' ? 'ict' : 'gbmo'),
        ...(isShareable !== undefined ? { isShareable: Boolean(isShareable) } : {}),
        ...(rentalFee !== undefined ? { rentalFee: Number(rentalFee) || 0 } : {}),
        goodQuantity: rollup.goodQuantity,
        fairQuantity: rollup.fairQuantity,
        underRepairQuantity: rollup.underRepairQuantity,
        damagedQuantity: rollup.damagedQuantity,
        unrepairableQuantity: rollup.unrepairableQuantity,
        locationAllocations: {
          create: allocations,
        },
      };
    } else {
      const parsedQuantity = Number(quantity ?? 1);
      const counts = [goodQuantity, fairQuantity, underRepairQuantity, damagedQuantity, unrepairableQuantity]
        .map(value => Number(value ?? 0));
      if (!Number.isInteger(parsedQuantity) || parsedQuantity < 0 ||
          counts.some(value => !Number.isInteger(value) || value < 0) ||
          (counts.some(value => value > 0) && counts.reduce((sum, value) => sum + value, 0) !== parsedQuantity)) {
        return res.status(400).json({ error: 'Condition counts must be non-negative integers that add up to the total quantity' });
      }
      createData = {
        name: String(name).trim(),
        category: normalizedCategory,
        quantity: parsedQuantity,
        condition: condition || 'good',
        location,
        notes,
        managedBy: managedBy || (normalizedCategory === 'ict' ? 'ict' : 'gbmo'),
        ...(isShareable !== undefined ? { isShareable: Boolean(isShareable) } : {}),
        ...(rentalFee !== undefined ? { rentalFee: Number(rentalFee) || 0 } : {}),
        goodQuantity: counts[0],
        fairQuantity: counts[1],
        underRepairQuantity: counts[2],
        damagedQuantity: counts[3],
        unrepairableQuantity: counts[4],
      };
    }

    const eq = await prisma.resource.create({
      data: createData,
      include: prisma.resourceLocationAllocation
        ? { locationAllocations: { orderBy: { location: 'asc' } } }
        : undefined,
    });
    res.status(201).json(eq);
  } catch (error) {
    if (error?.code === 'P2002') return res.status(409).json({ error: 'Resource with that name already exists' });
    res.status(500).json({ error: 'Failed to create resource' });
  }
});

app.patch('/api/resources', authenticateToken, async (req, res) => {
  try {
    if (!canManageResources(req.user)) {
      return res.status(403).json({ error: 'Only Admin, ICT Office, or Property Office can update inventory resources.' });
    }
    const {
      id, name, category, quantity, condition, location, notes, rentalFee, isShareable,
      goodQuantity, fairQuantity, underRepairQuantity, damagedQuantity, unrepairableQuantity,
      locationAllocations,
    } = req.body;
    if (!id) return res.status(400).json({ error: 'Resource ID required' });
    const current = await prisma.resource.findUnique({ where: { id } });
    if (!current) return res.status(404).json({ error: 'Resource not found' });
    if (!canManageResourceRecord(req.user, current)) {
      return res.status(403).json({ error: 'You are not authorized to modify resources managed by another office.' });
    }
    let nextName;
    if (name !== undefined) {
      const trimmed = String(name).trim();
      if (!trimmed) return res.status(400).json({ error: 'Resource name cannot be empty' });
      if (trimmed.toLowerCase() !== current.name.toLowerCase()) {
        const duplicate = await prisma.resource.findFirst({
          where: { name: trimmed, id: { not: id } },
        });
        if (duplicate) {
          return res.status(409).json({ error: `A resource named "${trimmed}" already exists` });
        }
      }
      nextName = trimmed;
    }
    const normalizedCategory = category === 'quantity' ? 'physical' : category;

    let updateData;
    if (Array.isArray(locationAllocations) && locationAllocations.length > 0) {
      const { allocations, error } = normalizeLocationAllocations(locationAllocations);
      if (error) return res.status(400).json({ error });
      const rollup = rollupResourceFromAllocations(allocations);
      updateData = {
        ...(nextName !== undefined && { name: nextName }),
        ...(normalizedCategory !== undefined && { category: normalizedCategory }),
        quantity: rollup.quantity,
        condition: rollup.condition,
        location: rollup.locationSummary || location || current.location,
        ...(notes !== undefined && { notes }),
        ...(isShareable !== undefined && { isShareable: Boolean(isShareable) }),
        ...(rentalFee !== undefined && { rentalFee: Number(rentalFee) || 0 }),
        goodQuantity: rollup.goodQuantity,
        fairQuantity: rollup.fairQuantity,
        underRepairQuantity: rollup.underRepairQuantity,
        damagedQuantity: rollup.damagedQuantity,
        unrepairableQuantity: rollup.unrepairableQuantity,
        locationAllocations: {
          deleteMany: {},
          create: allocations,
        },
      };
    } else {
      const nextQuantity = quantity === undefined ? current.quantity : Number(quantity);
      const countInputs = [goodQuantity, fairQuantity, underRepairQuantity, damagedQuantity, unrepairableQuantity];
      const suppliedBreakdown = countInputs.some(value => value !== undefined);
      const currentCounts = [
        current.goodQuantity, current.fairQuantity, current.underRepairQuantity,
        current.damagedQuantity, current.unrepairableQuantity,
      ];
      const nextCounts = countInputs.map((value, index) => Number(value ?? currentCounts[index]));
      if (!Number.isInteger(nextQuantity) || nextQuantity < 0 ||
          nextCounts.some(value => !Number.isInteger(value) || value < 0) ||
          (suppliedBreakdown && nextCounts.reduce((sum, value) => sum + value, 0) !== nextQuantity)) {
        return res.status(400).json({ error: 'Condition counts must be non-negative integers that add up to the total quantity' });
      }
      updateData = {
        ...(nextName !== undefined && { name: nextName }),
        ...(normalizedCategory !== undefined && { category: normalizedCategory }),
        ...(quantity !== undefined && { quantity: nextQuantity }),
        ...(condition !== undefined && { condition }),
        ...(location !== undefined && { location }),
        ...(notes !== undefined && { notes }),
        ...(isShareable !== undefined && { isShareable: Boolean(isShareable) }),
        ...(rentalFee !== undefined && { rentalFee: Number(rentalFee) || 0 }),
        ...(goodQuantity !== undefined && { goodQuantity: nextCounts[0] }),
        ...(fairQuantity !== undefined && { fairQuantity: nextCounts[1] }),
        ...(underRepairQuantity !== undefined && { underRepairQuantity: nextCounts[2] }),
        ...(damagedQuantity !== undefined && { damagedQuantity: nextCounts[3] }),
        ...(unrepairableQuantity !== undefined && { unrepairableQuantity: nextCounts[4] }),
        ...(Array.isArray(locationAllocations) && locationAllocations.length === 0
          ? { locationAllocations: { deleteMany: {} } }
          : {}),
      };
    }

    const eq = await prisma.resource.update({
      where: { id },
      data: updateData,
      include: prisma.resourceLocationAllocation
        ? { locationAllocations: { orderBy: { location: 'asc' } } }
        : undefined,
    });
    res.json(eq);
  } catch (error) { res.status(500).json({ error: 'Failed to update resource' }); }
});

app.delete('/api/resources', authenticateToken, async (req, res) => {
  try {
    if (!canManageResources(req.user)) {
      return res.status(403).json({ error: 'Only Admin, ICT Office, or Property Office can delete inventory resources.' });
    }
    const { id } = req.body;
    if (!id) return res.status(400).json({ error: 'Resource ID required' });
    const current = await prisma.resource.findUnique({ where: { id } });
    if (!current) return res.status(404).json({ error: 'Resource not found' });
    if (!canManageResourceRecord(req.user, current)) {
      return res.status(403).json({ error: 'You are not authorized to delete resources managed by another office.' });
    }
    await prisma.resource.delete({ where: { id } });
    res.json({ success: true });
  } catch (error) { res.status(500).json({ error: 'Failed to delete resource' }); }
});

// ============================================================
// BLOCKED DATES ROUTES
// ============================================================

app.get('/api/blocked-dates', async (req, res) => {
  try {
    const blocked = await prisma.blockedDate.findMany({
      include: { facility: true },
      orderBy: { dateStart: 'desc' },
    });
    res.json(blocked);
  } catch (error) { res.status(500).json({ error: 'Failed to fetch blocked dates' }); }
});

app.post('/api/blocked-dates', authenticateToken, async (req, res) => {
  try {
    if (!canManageBlockedDates(req.user)) {
      return res.status(403).json({ error: 'Only Administrators can block facility dates.' });
    }
    const { facilityId, dateStart, dateEnd, reason, blockedEventTypes } = req.body;
    const blockedBy = req.user.name || req.user.email;
    const normalizedEventTypes = normalizeBlockedEventTypes(blockedEventTypes);
    if (!facilityId || !dateStart || !dateEnd || !reason)
      return res.status(400).json({ error: 'All fields required' });
    const parsedStart = new Date(dateStart);
    const parsedEnd = new Date(dateEnd);
    if (Number.isNaN(parsedStart.getTime()) || Number.isNaN(parsedEnd.getTime())) {
      return res.status(400).json({ error: 'Invalid start or end date' });
    }
    if (formatBlockBoundaryYmd(parsedEnd) < formatBlockBoundaryYmd(parsedStart)) {
      return res.status(400).json({ error: 'End date cannot be earlier than start date' });
    }
    const blocked = await prisma.blockedDate.create({
      data: {
        facilityId,
        dateStart: parsedStart,
        dateEnd: parsedEnd,
        reason,
        blockedEventTypes: normalizedEventTypes,
        blockedBy,
      },
      include: { facility: true },
    });
    res.status(201).json(blocked);
  } catch (error) { res.status(500).json({ error: 'Failed to block dates' }); }
});

app.patch('/api/blocked-dates', authenticateToken, async (req, res) => {
  try {
    if (!canManageBlockedDates(req.user)) {
      return res.status(403).json({ error: 'Only Administrators can edit blocked dates.' });
    }
    const { ids, id, facilityIds, dateStart, dateEnd, reason, blockedEventTypes } = req.body;
    const targetIds = Array.isArray(ids) ? ids.filter(Boolean) : id ? [id] : [];
    if (!dateStart || !dateEnd || !reason) {
      return res.status(400).json({ error: 'Start date, end date, and reason are required' });
    }
    const parsedStart = new Date(dateStart);
    const parsedEnd = new Date(dateEnd);
    if (Number.isNaN(parsedStart.getTime()) || Number.isNaN(parsedEnd.getTime())) {
      return res.status(400).json({ error: 'Invalid start or end date' });
    }
    if (formatBlockBoundaryYmd(parsedEnd) < formatBlockBoundaryYmd(parsedStart)) {
      return res.status(400).json({ error: 'End date cannot be earlier than start date' });
    }
    const normalizedEventTypes = normalizeBlockedEventTypes(blockedEventTypes);
    const blockedBy = req.user.name || req.user.email;

    if (Array.isArray(facilityIds) && facilityIds.length > 0) {
      // Replace the group atomically with the updated facility list, dates, event types, and reason
      await prisma.$transaction(async (tx) => {
        if (targetIds.length > 0) {
          await tx.blockedDate.deleteMany({ where: { id: { in: targetIds } } });
        }
        await tx.blockedDate.createMany({
          data: facilityIds.map((facilityId) => ({
            facilityId: String(facilityId),
            dateStart: parsedStart,
            dateEnd: parsedEnd,
            reason: String(reason).trim(),
            blockedEventTypes: normalizedEventTypes,
            blockedBy,
          })),
        });
      });
      return res.json({ success: true, count: facilityIds.length });
    }

    if (targetIds.length === 0) {
      return res.status(400).json({ error: 'Block ID(s) required' });
    }

    await prisma.blockedDate.updateMany({
      where: { id: { in: targetIds } },
      data: {
        dateStart: parsedStart,
        dateEnd: parsedEnd,
        reason: String(reason).trim(),
        blockedEventTypes: normalizedEventTypes,
        blockedBy,
      },
    });
    res.json({ success: true, count: targetIds.length });
  } catch (error) {
    console.error('PATCH /api/blocked-dates error:', error);
    res.status(500).json({ error: 'Failed to update blocked dates' });
  }
});

app.delete('/api/blocked-dates', authenticateToken, async (req, res) => {
  try {
    if (!canManageBlockedDates(req.user)) {
      return res.status(403).json({ error: 'Only Administrators can remove blocked dates.' });
    }
    const { id, ids } = req.body;
    const targetIds = Array.isArray(ids) ? ids.filter(Boolean) : id ? [id] : [];
    if (targetIds.length === 0) return res.status(400).json({ error: 'Block ID required' });
    await prisma.blockedDate.deleteMany({ where: { id: { in: targetIds } } });
    res.json({ success: true, deletedCount: targetIds.length });
  } catch (error) { res.status(500).json({ error: 'Failed to remove block' }); }
});

// ============================================================
// PAYMENT ROUTES (SRS Key Feature 3 — External Clients Only)
// ============================================================

// GET /api/payments — GBMO/Accounting sees all; external client sees only their own
app.get('/api/payments', authenticateToken, async (req, res) => {
  try {
    const where = {};
    if (!canManagePaymentsAsStaff(req.user)) {
      where.reservation = { userId: req.user.id };
    } else if (req.query.userEmail) {
      const user = await prisma.user.findUnique({ where: { email: String(req.query.userEmail) } });
      if (user) where.reservation = { userId: user.id };
    }
    const payments = await prisma.payment.findMany({
      where,
      include: {
        reservation: {
          include: {
            user: { select: { name: true, email: true, role: true } },
            facility: { select: { name: true } },
            workflowStages: { orderBy: { stageOrder: 'asc' } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(payments);
  } catch (error) { res.status(500).json({ error: 'Failed to fetch payments' }); }
});

// POST /api/payments — Create payment record (GBMO/Accounting triggers for approved guest reservations)
app.post('/api/payments', authenticateToken, async (req, res) => {
  try {
    if (!canManagePaymentsAsStaff(req.user)) {
      return res.status(403).json({ error: 'Only Admin or Accounting staff can create payment invoices.' });
    }
    const { reservationId, amountDue, notes, paymentDeadlineHours = 48 } = req.body;
    if (!reservationId || amountDue === undefined)
      return res.status(400).json({ error: 'reservationId and amountDue required' });

    // SRS 3.1.7: Set payment deadline
    const paymentDeadline = new Date();
    paymentDeadline.setHours(paymentDeadline.getHours() + paymentDeadlineHours);

    const payment = await prisma.payment.create({
      data: {
        reservationId,
        amountDue: parseFloat(amountDue),
        notes,
        paymentDeadline,
      },
      include: {
        reservation: {
          include: {
            user: { select: { name: true, email: true } },
            facility: { select: { name: true } },
          },
        },
      },
    });

    // SRS 4.1.1: Notify client that payment is required
    const reservation = await prisma.reservation.findUnique({
      where: { id: reservationId },
      include: { user: { select: SAFE_USER_SELECT }, facility: true }
    });
    if (reservation) {
      await prisma.notification.create({
        data: {
          type: 'payment',
          title: 'Payment Required to Confirm Booking',
          message: `Your reservation for "${reservation.facility.name}" is approved. Please pay ₱${parseFloat(amountDue).toFixed(2)} and submit your receipt by ${paymentDeadline.toLocaleString('en-PH')}. (SRS 3.1.7)`,
          userId: reservation.userId,
          reservationId: reservation.id,
        }
      });
    }
    res.status(201).json(payment);
  } catch (error) { res.status(500).json({ error: 'Failed to create payment' }); }
});

// PATCH /api/payments — External client submits proof (SRS 3.1.3–3.1.4)
app.patch('/api/payments', authenticateToken, async (req, res) => {
  try {
    const { id, orNumber, amountPaid, paymentDate, paymentMethod, receiptPhotoUrl, paymentStatus } = req.body;
    if (!id) return res.status(400).json({ error: 'Payment ID required' });

    const existingPayment = await prisma.payment.findUnique({
      where: { id },
      include: { reservation: { select: { userId: true } } },
    });
    if (!existingPayment) return res.status(404).json({ error: 'Payment not found' });

    const isOwner = existingPayment.reservation?.userId === req.user.id;
    const isFinanceStaff = canManagePaymentsAsStaff(req.user);
    if (!isOwner && !isFinanceStaff) {
      return res.status(403).json({ error: 'Not authorized to update this payment record.' });
    }
    // Non-finance owners may only submit proof (pending_verification), never self-verify
    if (!isFinanceStaff && paymentStatus && paymentStatus !== 'pending_verification') {
      return res.status(403).json({ error: 'Only Accounting or Admin can change payment verification status.' });
    }
    const performedBy = req.user.email;
    const data = {};
    if (orNumber !== undefined) data.orNumber = orNumber;
    if (amountPaid !== undefined) data.amountPaid = parseFloat(amountPaid);
    if (paymentDate) data.paymentDate = new Date(paymentDate);
    if (paymentMethod !== undefined) data.paymentMethod = String(paymentMethod);
    if (receiptPhotoUrl !== undefined) data.receiptPhotoUrl = receiptPhotoUrl;
    if (paymentStatus) data.paymentStatus = paymentStatus;

    const payment = await prisma.payment.update({
      where: { id },
      data,
      include: {
        reservation: {
          include: {
            user: { select: { name: true, email: true } },
            facility: { select: { name: true } },
          },
        },
      },
    });

    // SRS 4.1.2: Alert GBMO staff when client submits payment proof
    if (paymentStatus === 'pending_verification') {
      // Auto-advance workflow Stage 5 (Client Receipt Submission) to approved
      try {
        const stages = await prisma.workflowStage.findMany({
          where: { reservationId: payment.reservationId },
          orderBy: { stageOrder: 'asc' }
        });
        const stage5 = stages.find(s => s.roleType === 'client-receipt-submission');

        if (stage5 && stage5.status === 'pending') {
          await prisma.workflowStage.update({
            where: { id: stage5.id },
            data: { status: 'approved', comments: 'Receipt submitted by client.', approvedAt: new Date() }
          });
          stage5.status = 'approved';
        }
        // Unlock the Accountant's cross-referencing stage (and anything else now unblocked)
        for (const next of getUnlockableStages(stages)) {
          await prisma.workflowStage.update({ where: { id: next.id }, data: { status: 'pending' } });
          if (next.roleType === 'accountant-revalidation') {
            const accountants = await prisma.user.findMany({ where: { role: 'staff', subtype: { in: ['accountant', 'accounting_staff'] } } });
            for (const acc of accountants) {
              await prisma.notification.create({
                data: {
                  type: 'payment',
                  title: 'Official Receipt Ready for Cross-Referencing',
                  message: `The client submitted an Official Receipt for "${payment.reservation.facility.name}". Please cross-reference it against the issued invoice.`,
                  userId: acc.id,
                  reservationId: payment.reservationId,
                },
              });
            }
          }
        }
      } catch (wfErr) {
        console.error('Failed to advance client-receipt-submission stage:', wfErr);
      }

      const gbmoUsers = await prisma.user.findMany({ where: { role: 'admin', subtype: 'gbmo' } });
      for (const gbmo of gbmoUsers) {
        await prisma.notification.create({
          data: {
            type: 'payment',
            title: 'New Payment Proof Submitted',
            message: `A payment receipt for "${payment.reservation.facility.name}" by ${payment.reservation.user.name} has been submitted for verification. OR#: ${orNumber || 'N/A'}`,
            userId: gbmo.id,
            reservationId: payment.reservationId,
          },
        });
      }
      // SRS Non-Functional 6: Audit log
      if (performedBy) {
        const performer = await prisma.user.findUnique({ where: { email: performedBy } });
        if (performer) {
          await prisma.auditLog.create({
            data: {
              action: 'PAYMENT_PROOF_SUBMITTED',
              entityType: 'Payment',
              entityId: id,
              newValue: JSON.stringify({ orNumber, amountPaid, paymentDate }),
              performedBy,
              userId: performer.id,
            },
          });
        }
      }
    }
    res.json(payment);
  } catch (error) { res.status(500).json({ error: 'Failed to update payment' }); }
});

// POST /api/payments/verify — GBMO/Accounting verifies or rejects (SRS 3.1.5–3.1.6)
app.post('/api/payments/verify', authenticateToken, async (req, res) => {
  try {
    if (!canManagePaymentsAsStaff(req.user)) {
      return res.status(403).json({ error: 'Only Admin or Accounting staff can verify or reject payments.' });
    }
    const { id, action, rejectionReason } = req.body;
    const verifiedBy = req.user.name || req.user.email;
    const performedBy = req.user.email;
    if (!id || !action) return res.status(400).json({ error: 'id and action required' });

    const payment = await prisma.payment.findUnique({
      where: { id },
      include: {
        reservation: {
          include: { user: { select: SAFE_USER_SELECT }, facility: true }
        }
      }
    });
    if (!payment) return res.status(404).json({ error: 'Payment not found' });

    const newStatus = action === 'verified' ? 'verified' : 'rejected';
    const updatedPayment = await prisma.payment.update({
      where: { id },
      data: {
        paymentStatus: newStatus,
        verifiedBy: action === 'verified' ? verifiedBy : null,
        verifiedAt: action === 'verified' ? new Date() : null,
        rejectionReason: action === 'rejected' ? rejectionReason : null,
      },
    });

    let bookingConfirmed = false;
    const allStages = await prisma.workflowStage.findMany({
      where: { reservationId: payment.reservationId },
      orderBy: { stageOrder: 'asc' },
    });

    if (action === 'verified') {
      // Advance pending Track B receipt/revalidation stages without bypassing Track A or VPAA
      for (const st of allStages) {
        if (
          (st.roleType === 'client-receipt-submission' || st.roleType === 'accountant-revalidation') &&
          st.status !== 'approved'
        ) {
          await prisma.workflowStage.update({
            where: { id: st.id },
            data: {
              status: 'approved',
              approvedAt: new Date(),
              comments: `Payment verified by ${verifiedBy || 'Accountant / GBMO'}.`,
            },
          });
          st.status = 'approved';
        }
      }

      // Unlock downstream stages (e.g., VPAA) if all prerequisites are now satisfied
      const newlyUnlocked = getUnlockableStages(allStages);
      for (const nextStage of newlyUnlocked) {
        await prisma.workflowStage.update({
          where: { id: nextStage.id },
          data: { status: 'pending' },
        });
        nextStage.status = 'pending';
        const nextApprovers = await findApproversByStage(nextStage, payment.reservation.user?.department || '', payment.reservation);
        for (const approver of nextApprovers) {
          await prisma.notification.create({
            data: {
              type: 'pending',
              title: 'Request Ready for Your Review',
              message: `Payment was verified for "${payment.reservation.facility.name}" (${payment.reservation.user.name}). Now ready for your approval (Stage ${nextStage.stageOrder}: ${nextStage.stageName}).`,
              userId: approver.id,
              reservationId: payment.reservationId,
            },
          });
        }
      }

      // Only mark reservation confirmed when ALL workflow stages are approved (or already approved)
      if (allStages.length === 0 || isWorkflowComplete(allStages) || payment.reservation.status === 'approved') {
        await prisma.reservation.update({
          where: { id: payment.reservationId },
          data: { status: 'confirmed' },
        });
        bookingConfirmed = true;
      }
    } else {
      // Payment rejected: reopen client-receipt-submission so client can resubmit proof cleanly
      const receiptSt = allStages.find((s) => s.roleType === 'client-receipt-submission');
      const revalSt = allStages.find((s) => s.roleType === 'accountant-revalidation');
      if (receiptSt && receiptSt.status === 'approved') {
        await prisma.workflowStage.update({
          where: { id: receiptSt.id },
          data: { status: 'pending', approvedAt: null, comments: `Payment proof rejected: ${rejectionReason || 'Please resubmit.'}` },
        });
      }
      if (revalSt && revalSt.status === 'pending') {
        await prisma.workflowStage.update({
          where: { id: revalSt.id },
          data: { status: 'waiting', approvedAt: null },
        });
      }
    }

    // SRS 4.1.3: Notify client of verification result
    const notifMessage = action === 'verified'
      ? bookingConfirmed
        ? `Your payment for "${payment.reservation.facility.name}" has been verified by ${verifiedBy}. Your reservation is now CONFIRMED.`
        : `Your payment for "${payment.reservation.facility.name}" has been verified by ${verifiedBy}. Remaining operational/VPAA approval stages are now proceeding.`
      : `Your payment proof for "${payment.reservation.facility.name}" was rejected. Reason: ${rejectionReason}. Please resubmit.`;

    await prisma.notification.create({
      data: {
        type: 'payment',
        title: action === 'verified'
          ? (bookingConfirmed ? 'Payment Verified — Booking Confirmed!' : 'Payment Verified — Proceeding to Final Approval')
          : 'Payment Rejected — Action Required',
        message: notifMessage,
        userId: payment.reservation.userId,
        reservationId: payment.reservationId,
      },
    });

    // SRS Non-Functional 6: Audit log
    if (performedBy) {
      const performer = await prisma.user.findUnique({ where: { email: performedBy } });
      if (performer) {
        await prisma.auditLog.create({
          data: {
            action: action === 'verified' ? 'PAYMENT_VERIFIED' : 'PAYMENT_REJECTED',
            entityType: 'Payment',
            entityId: id,
            oldValue: JSON.stringify({ status: 'pending_verification' }),
            newValue: JSON.stringify({ status: newStatus, verifiedBy, rejectionReason }),
            performedBy,
            userId: performer.id,
          },
        });
      }
    }
    res.json(updatedPayment);
  } catch (error) {
    console.error('POST /api/payments/verify error:', error);
    res.status(500).json({ error: 'Failed to verify payment' });
  }
});

// Removed shadowed legacy equipment-requests endpoints that referenced non-existent prisma.equipment/equipmentRequest models.
// Active routes are defined above using prisma.resource / prisma.resourceRequest.

// ============================================================
// AUDIT LOG ROUTE (SRS Non-Functional Req 6 & Defense User Logs)
// ============================================================

app.get('/api/audit-logs', authenticateToken, async (req, res) => {
  const isGlobal = req.user.subtype === 'global_admin' || req.user.isSuperUser;
  if (!['admin'].includes(req.user.role) && !isGlobal) return res.status(403).json({ error: 'Forbidden' });
  try {
    const logs = await prisma.auditLog.findMany({
      include: { user: { select: { id: true, name: true, email: true, role: true, subtype: true, department: true } } },
      orderBy: { createdAt: 'desc' },
      take: 300,
    });
    res.json(logs);
  } catch (error) { res.status(500).json({ error: 'Failed to fetch audit logs' }); }
});

// ============================================================
// USER MANAGEMENT ROUTES (Full CRUD, Admin & Scoped Heads)
// ============================================================

app.get('/api/users', authenticateToken, async (req, res) => {
  try {
    const { email } = req.query;
    const reqEmailLower = email ? String(email).trim().toLowerCase() : '';
    const isSelfQuery = Boolean(reqEmailLower && reqEmailLower === String(req.user.email || '').trim().toLowerCase());
    if (!isSelfQuery && !['admin', 'faculty', 'staff'].includes(String(req.user.role || '').toLowerCase())) {
      return res.status(403).json({ error: 'You are not authorized to list user directory records.' });
    }
    const users = await prisma.user.findMany({
      where: email ? { email: String(email) } : undefined,
      select: {
        id: true, name: true, email: true,
        role: true, subtype: true, department: true, idNumber: true, organizations: true,
        isVerified: true, status: true, deactivatedAt: true, isSuperUser: true, createdAt: true, updatedAt: true,
        _count: { select: { reservations: true } }
      },
      orderBy: [{ role: 'asc' }, { name: 'asc' }],
    });
    if (email) {
      return res.json(users.length > 0 ? users[0] : null);
    }
    res.json(users);
  } catch (error) { res.status(500).json({ error: 'Failed to fetch users' }); }
});

const UNIT_MANAGED_SUBTYPES = new Set([
  'ict_technician',
  'ict_tech_head',
  'ict_supervisor',
  'lab_custodian',
  'accounting_staff',
]);

function checkAdminSubProfileGuard(req, targetUser) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token || !targetUser) return null;
  try {
    const actor = jwt.verify(token, JWT_SECRET);
    const actorSub = String(actor?.subtype || '').toLowerCase();
    // Global Administrator / Super-User can manage everything including super-user assignments & subordinates
    if (actorSub === 'global_admin' || actor?.isSuperUser === true) {
      return null;
    }
    if (String(actor?.role || '').toLowerCase() === 'admin' && actorSub === 'gbmo') {
      const targetRole = String(targetUser.role || '').toLowerCase();
      const targetSub = String(targetUser.subtype || '').toLowerCase();
      if (targetRole === 'student' || (targetRole === 'staff' && UNIT_MANAGED_SUBTYPES.has(targetSub))) {
        return 'GBMO can view but cannot directly edit members managed under an Organization Adviser or Unit Head. Contact the Global Administrator or the unit head.';
      }
    }
  } catch {
    // Ignore invalid/legacy header for unauthenticated test helpers
  }
  return null;
}

app.patch('/api/users', authenticateToken, async (req, res) => {
  try {
    const { id, name, email, role, subtype, department, idNumber, organizations, isVerified, status, isSuperUser, password } = req.body;
    if (!id) return res.status(400).json({ error: 'User ID required' });
    const existing = await prisma.user.findUnique({ where: { id }, select: { email: true, name: true, role: true, subtype: true, status: true, isSuperUser: true, isVerified: true } });
    if (!existing) return res.status(404).json({ error: 'User not found' });

    const isSelfEdit = String(req.user.id) === String(id);
    const isManager = canCreatePrivilegedUser(req.user);
    if (!isSelfEdit && !isManager) {
      return res.status(403).json({ error: 'You are not authorized to modify other user accounts.' });
    }
    const guardError = isSelfEdit ? null : checkAdminSubProfileGuard(req, existing);
    if (guardError) return res.status(403).json({ error: guardError });

    const actorEmail = req.user.email;
    const actorId = req.user.id;
    const isActorGlobal = isGlobalAdminUser(req.user);

    // Prevent non-managers editing their own profile from escalating role/verification/status/super-user
    if (isSelfEdit && !isManager) {
      if (role !== undefined || subtype !== undefined || isVerified !== undefined || status !== undefined || isSuperUser !== undefined) {
        return res.status(403).json({ error: 'You cannot change your own role, verification, or status.' });
      }
    }

    const updateData = {};
    if (name) updateData.name = name;
    if (email && isManager) updateData.email = email;
    if (role && isManager) updateData.role = role.toLowerCase();
    if (subtype !== undefined && isManager) updateData.subtype = subtype || null;
    if (department !== undefined) updateData.department = department;
    if (idNumber !== undefined) updateData.idNumber = idNumber;
    if (organizations !== undefined) updateData.organizations = organizations;
    if (isVerified !== undefined && isManager) updateData.isVerified = isVerified;
    if (status !== undefined && isManager) {
      const normStatus = String(status).trim().toLowerCase();
      updateData.status = normStatus;
      updateData.deactivatedAt = normStatus === 'active' ? null : new Date();
    }
    if (isSuperUser !== undefined) {
      if (!isActorGlobal && existing?.isSuperUser !== Boolean(isSuperUser)) {
        return res.status(403).json({ error: 'Only a Global Administrator can assign or revoke super-user privileges.' });
      }
      updateData.isSuperUser = Boolean(isSuperUser);
    }
    if (password && (isManager || isSelfEdit)) updateData.passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.user.update({
      where: { id },
      data: updateData,
      select: { id: true, name: true, email: true, role: true, subtype: true, department: true, idNumber: true, organizations: true, isVerified: true, status: true, deactivatedAt: true, isSuperUser: true, createdAt: true, updatedAt: true },
    });

    await logActivity(prisma, {
      action: status !== undefined && status !== existing?.status ? 'USER_STATUS_CHANGED' : (isSuperUser !== undefined && Boolean(isSuperUser) !== existing?.isSuperUser ? 'SUPERUSER_UPDATED' : 'USER_UPDATED'),
      entityType: 'User',
      entityId: user.id,
      oldValue: existing ? { status: existing.status, isVerified: existing.isVerified, isSuperUser: existing.isSuperUser, role: existing.role, subtype: existing.subtype } : null,
      newValue: { email: user.email, status: user.status, deactivatedAt: user.deactivatedAt, isVerified: user.isVerified, isSuperUser: user.isSuperUser, role: user.role, subtype: user.subtype },
      performedBy: actorEmail,
      userId: actorId,
    });

    let emailDelivery = null;
    if (isVerified === true && existing?.isVerified === false) {
      await prisma.notification.createMany({
        data: [
          {
            userId: user.id,
            type: 'approval',
            title: 'Account Verified',
            message:
              'Your UNC F.R.M.S. account has been verified. You can now sign in with your registered email and password.',
          },
        ],
      });
      try {
        const emailContent = buildAccountVerifiedEmail({
          name: user.name,
          email: user.email,
          verifiedBy: actorEmail,
        });
        emailDelivery = await sendEmail({
          to: user.email,
          ...emailContent,
        });
      } catch (mailErr) {
        console.error('[MAILER] Account-verified email error:', mailErr?.message || mailErr);
        emailDelivery = { sent: false, reason: mailErr?.message || 'send_failed' };
      }
    }

    res.json({ ...user, emailDelivery });
  } catch (error) {
    if (error?.code === 'P2002') return res.status(409).json({ error: 'Email already in use' });
    res.status(500).json({ error: 'Failed to update user' });
  }
});

app.delete('/api/users', authenticateToken, async (req, res) => {
  try {
    if (!canCreatePrivilegedUser(req.user)) {
      return res.status(403).json({ error: 'You are not authorized to delete user accounts.' });
    }
    const { id } = req.body;
    if (!id) return res.status(400).json({ error: 'User ID required' });
    const existing = await prisma.user.findUnique({ where: { id }, select: { email: true, name: true, role: true, subtype: true, isSuperUser: true } });
    if (!existing) return res.status(404).json({ error: 'User not found' });
    if (existing.isSuperUser && !isGlobalAdminUser(req.user)) {
      return res.status(403).json({ error: 'Only a Global Administrator can delete a super-user account.' });
    }
    const guardError = checkAdminSubProfileGuard(req, existing);
    if (guardError) return res.status(403).json({ error: guardError });

    const actorEmail = req.user.email;
    const actorId = req.user.id;

    await prisma.notification.deleteMany({ where: { userId: id } });
    await prisma.auditLog.deleteMany({ where: { userId: id } });
    await prisma.user.delete({ where: { id } });

    if (actorId && actorId !== id) {
      await logActivity(prisma, {
        action: 'USER_DELETED',
        entityType: 'User',
        entityId: id,
        oldValue: existing,
        performedBy: actorEmail,
        userId: actorId,
      });
    }
    res.json({ success: true });
  } catch (error) { res.status(500).json({ error: 'Failed to delete user' }); }
});

// ============================================================
// HELPER: Department normalization & Find approver users by stage info
// ============================================================
function normalizeDepartment(dept) {
  if (!dept) return '';
  const d = String(dept).trim().toLowerCase();
  if (!d) return '';
  if (d.includes('computer') || d.includes('information science') || d.includes('scis') || d === 'ccs') return 'scis';
  if (d.includes('business') || d.includes('accountancy') || d.includes('sba') || d === 'cba') return 'sba';
  if (d.includes('engineering') || d.includes('architecture') || d.includes('cea')) return 'cea';
  if (d.includes('arts and sciences') || d.includes('social and natural') || d.includes('ssns') || d === 'cas') return 'ssns';
  if (d.includes('nursing') || d.includes('allied health') || d.includes('snahs') || d === 'con') return 'snahs';
  if (d.includes('criminal justice') || d.includes('criminology') || d.includes('ccje')) return 'ccje';
  if (d.includes('teacher education') || d.includes('college of education') || d.includes('school of education') || d.includes('sted') || d === 'coed' || d === 'education') return 'sted';
  if (d.includes('school of law') || d.includes('college of law') || d === 'law') return 'law';
  if (d.includes('elementary')) return 'elementary';
  if (d.includes('junior high') || d === 'jhs') return 'jhs';
  if (d.includes('senior high') || d === 'shs') return 'shs';
  if (d.includes('student affairs') || d === 'osa') return 'osa';
  return d;
}

function isSameDepartment(deptA, deptB) {
  const normA = normalizeDepartment(deptA);
  const normB = normalizeDepartment(deptB);
  if (!normA || !normB) return false;
  return normA === normB;
}

// ============================================================
// HELPER: Venue Schedule Conflict Detection
// ============================================================
function padHM(h, m) {
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function parseTimeToMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const parts = timeStr.trim().split(':');
  if (parts.length < 2) return null;
  const hours = Number(parts[0]);
  const minutes = Number(parts[1]);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return null;
  return hours * 60 + minutes;
}

function formatTime12Hour(timeStr) {
  const mins = parseTimeToMinutes(timeStr);
  if (mins === null) return timeStr;
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

function normalizeVenueTokens(venueName) {
  if (!venueName) return [];
  return String(venueName)
    .split(/\s*(?:\||&)\s*/)
    .map((part) =>
      part
        .trim()
        .toLowerCase()
        .replace(/^lobby\s*-\s*/i, '')
        .replace(/^grounds\s+in\s+front\s+of\s+/i, '')
        .trim()
    )
    .filter(Boolean);
}

function isSameOrOverlappingVenue(venueA, venueB) {
  const tokensA = normalizeVenueTokens(venueA);
  const tokensB = normalizeVenueTokens(venueB);
  if (tokensA.length === 0 || tokensB.length === 0) return false;
  return tokensA.some((a) => tokensB.includes(a));
}

function parseDateLocalSafe(raw) {
  if (raw instanceof Date) return raw;
  const str = String(raw || '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 0, 0, 0, 0);
  }
  return new Date(str);
}

function formatLocalYmd(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatBlockBoundaryYmd(rawDate) {
  const d = new Date(rawDate);
  if (Number.isNaN(d.getTime())) return '';
  if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0) {
    return d.toISOString().slice(0, 10);
  }
  return formatLocalYmd(d);
}

function extractReservationTimeSlots(reservation) {
  let datesList = [];
  let parsedTimes = {};

  try {
    if (reservation.dates) {
      const parsed =
        typeof reservation.dates === 'string'
          ? JSON.parse(reservation.dates)
          : reservation.dates;
      if (Array.isArray(parsed) && parsed.length > 0) {
        datesList = parsed
          .map((d) => parseDateLocalSafe(d))
          .filter((d) => !Number.isNaN(d.getTime()));
      }
    }
  } catch {
    // Fallback to timeStart
  }

  try {
    if (reservation.dateTimes) {
      const parsed =
        typeof reservation.dateTimes === 'string'
          ? JSON.parse(reservation.dateTimes)
          : reservation.dateTimes;
      if (parsed && typeof parsed === 'object') {
        parsedTimes = parsed;
      }
    }
  } catch {
    // Ignore malformed dateTimes
  }

  const startObj = new Date(reservation.timeStart);
  const endObj = new Date(reservation.timeEnd);
  if (datesList.length === 0 && !Number.isNaN(startObj.getTime())) {
    datesList = [startObj];
  }

  const defaultStart = !Number.isNaN(startObj.getTime())
    ? padHM(startObj.getHours(), startObj.getMinutes())
    : '00:00';
  const defaultEnd = !Number.isNaN(endObj.getTime())
    ? padHM(endObj.getHours(), endObj.getMinutes())
    : '23:59';

  const slots = [];
  for (const date of datesList) {
    const dateKey = date.toDateString();
    const ymdKey = formatLocalYmd(date);
    const dt = parsedTimes[ymdKey] || parsedTimes[dateKey];
    const startStr = (dt && dt.start) || defaultStart;
    const endStr = (dt && dt.end) || defaultEnd;
    const startMinutes = parseTimeToMinutes(startStr);
    const endMinutes = parseTimeToMinutes(endStr);
    if (startMinutes === null || endMinutes === null) continue;

    slots.push({
      date,
      ymdKey,
      dateKey,
      dateLabel: date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      startStr,
      endStr,
      startMinutes,
      endMinutes,
    });
  }

  return slots;
}

function validateBookingSchedule({
  dates,
  dateTimes,
  timeStart,
  timeEnd,
  isVipException = false,
  rawSpecialConsideration = '',
  enforceLeadTime = true,
}) {
  const startObj = new Date(timeStart);
  const endObj = new Date(timeEnd);
  if (Number.isNaN(startObj.getTime()) || Number.isNaN(endObj.getTime())) {
    return { ok: false, error: 'Invalid event start or end time.' };
  }
  if (endObj.getTime() <= startObj.getTime()) {
    return { ok: false, error: 'Event end time must be after start time.' };
  }

  const slots = extractReservationTimeSlots({ dates, dateTimes, timeStart, timeEnd });
  if (slots.length === 0) {
    return { ok: false, error: 'At least one valid event date and time range is required.' };
  }

  const todayOnly = new Date();
  todayOnly.setHours(0, 0, 0, 0);
  const minLeadDate = new Date(todayOnly);
  minLeadDate.setDate(minLeadDate.getDate() + 5);
  const hasVipJustification = Boolean(isVipException && String(rawSpecialConsideration || '').trim().length > 0);

  for (const slot of slots) {
    if (slot.endMinutes <= slot.startMinutes) {
      return {
        ok: false,
        error: `End time must be after start time for ${slot.dateLabel}.`,
      };
    }

    const slotEndTs = new Date(
      slot.date.getFullYear(),
      slot.date.getMonth(),
      slot.date.getDate(),
      Math.floor(slot.endMinutes / 60),
      slot.endMinutes % 60,
      0,
      0
    ).getTime();
    if (slotEndTs <= Date.now()) {
      return {
        ok: false,
        error: `Cannot submit a reservation request for an event date that has already passed (${slot.dateLabel}).`,
      };
    }

    const slotDay = new Date(slot.date.getFullYear(), slot.date.getMonth(), slot.date.getDate(), 0, 0, 0, 0);
    if (enforceLeadTime && slotDay < minLeadDate) {
      if (!(hasVipJustification && slotDay >= todayOnly)) {
        return {
          ok: false,
          error: 'Per General Guidelines for University Activities (Rule #2), filing must be done at least five (5) days prior to the start of the activity unless submitted under a documented VIP / Higher Authority immediate-event exception.',
        };
      }
    }
  }

  return { ok: true, slots };
}

async function findBlockedDateConflict(prismaClient, facilityId, facilityName, candidate) {
  const slots = extractReservationTimeSlots(candidate);
  if (slots.length === 0) return null;

  const blocks = await prismaClient.blockedDate.findMany({
    include: { facility: true },
  });
  for (const block of blocks) {
    const matchesFacility =
      (facilityId && block.facilityId === facilityId) ||
      isSameOrOverlappingVenue(facilityName, block.facility?.name);
    if (!matchesFacility) continue;

    if (candidate?.eventCategory && !doesBlockApplyToEventCategory(block.blockedEventTypes, candidate.eventCategory)) {
      continue;
    }

    const startYmd = formatBlockBoundaryYmd(block.dateStart);
    const endYmd = formatBlockBoundaryYmd(block.dateEnd);
    if (!startYmd || !endYmd) continue;

    for (const slot of slots) {
      if (slot.ymdKey >= startYmd && slot.ymdKey <= endYmd) {
        return {
          block,
          slot,
          facilityName: block.facility?.name || facilityName,
          reason: block.reason || 'Facility blocked by administration',
          blockedEventTypes: block.blockedEventTypes || 'all',
        };
      }
    }
  }
  return null;
}

function findBookingConflict(candidate, existingReservations, statusesToCheck = ['approved', 'confirmed'], turnaroundBufferMinutes = 60) {
  const candidateSlots = extractReservationTimeSlots(candidate);
  if (candidateSlots.length === 0 || !candidate.facilityName) return null;

  for (const existing of existingReservations) {
    if (candidate.id && existing.id && candidate.id === existing.id) continue;

    const status = (existing.status || '').toLowerCase();
    if (!statusesToCheck.includes(status)) continue;

    const existingFacilityName =
      typeof existing.facility === 'string'
        ? existing.facility
        : (existing.facility && existing.facility.name) || existing.facilityName || '';

    if (!isSameOrOverlappingVenue(candidate.facilityName, existingFacilityName)) {
      continue;
    }

    const existingSlots = extractReservationTimeSlots(existing);
    for (const reqSlot of candidateSlots) {
      for (const exSlot of existingSlots) {
        if (reqSlot.dateKey !== exSlot.dateKey) continue;
        const directOverlap = reqSlot.startMinutes < exSlot.endMinutes && reqSlot.endMinutes > exSlot.startMinutes;
        const bufferedOverlap =
          reqSlot.startMinutes < exSlot.endMinutes + turnaroundBufferMinutes &&
          reqSlot.endMinutes + turnaroundBufferMinutes > exSlot.startMinutes;
        if (bufferedOverlap) {
          return {
            reservationId: existing.id,
            facilityName: existingFacilityName || candidate.facilityName,
            purpose: existing.purpose,
            dateKey: reqSlot.dateKey,
            dateLabel: reqSlot.dateLabel,
            existingStart: exSlot.startStr,
            existingEnd: exSlot.endStr,
            requestedStart: reqSlot.startStr,
            requestedEnd: reqSlot.endStr,
            isTurnaroundConflict: !directOverlap,
          };
        }
      }
    }
  }

  return null;
}

function formatConflictMessage(conflict) {
  const start12 = formatTime12Hour(conflict.existingStart);
  const end12 = formatTime12Hour(conflict.existingEnd);
  if (conflict.isTurnaroundConflict) {
    return `"${conflict.facilityName}" is booked on ${conflict.dateLabel} from ${start12} to ${end12} and requires a mandatory 1-hour preparation and reset interval between events.`;
  }
  return `"${conflict.facilityName}" is already booked and approved on ${conflict.dateLabel} from ${start12} to ${end12}. Please select a different venue, date, or time.`;
}

async function findApproversByStage(stage, requesterDept = '', reservation = null) {
  const name = (stage.stageName || '').toLowerCase();
  const roleType = (stage.roleType || '').toLowerCase();

  if (roleType === 'organization-adviser' || name.includes('organization adviser')) {
    if (reservation?.endorsedAdviserEmail) {
      const endorsedTarget = await prisma.user.findUnique({
        where: { email: String(reservation.endorsedAdviserEmail).toLowerCase() },
      });
      if (endorsedTarget) return [endorsedTarget];
    }
    const advisers = await prisma.user.findMany({
      where: { role: 'faculty', subtype: { in: ['advisor', 'sac'] } },
    });
    const named = reservation?.adviserEmail
      ? advisers.filter(
          (a) => String(a.email || '').toLowerCase() === String(reservation.adviserEmail).toLowerCase()
        )
      : [];
    if (named.length > 0) return named;
    const onlyAdvisors = advisers.filter((a) => a.subtype === 'advisor');
    const org = (reservation?.requestingOrg || requesterDept || '').toLowerCase();
    const byOrg = org
      ? onlyAdvisors.filter((a) => (a.organizations || '').toLowerCase().includes(org) || isSameDepartment(a.department, requesterDept))
      : [];
    return byOrg.length > 0 ? byOrg : onlyAdvisors;
  }
  if (name.includes('safety') || roleType === 'safety-officer') {
    return prisma.user.findMany({ where: { role: 'staff', subtype: 'safety_officer' } });
  }
  if (roleType === 'mechanical-engineer' || name.includes('badiola') || name.includes('mechanical engineer')) {
    return prisma.user.findMany({ where: { role: 'staff', subtype: 'mechanical_engineer' } });
  }
  if (roleType === 'resource-ict') {
    return prisma.user.findMany({
      where: {
        role: 'staff',
        subtype: { in: ['ict_tech_head', 'ict_supervisor'] },
      },
    });
  }
  if (name.includes('ict') || roleType === 'ict-director') {
    return prisma.user.findMany({
      where: {
        OR: [
          { role: 'staff', subtype: 'ict_head' },
          { department: { contains: 'Information and Communications Technology' } },
        ],
      },
    });
  }
  if (name.includes('nstp') || roleType === 'nstp-coordinator' || roleType === 'resource-nstp') {
    return prisma.user.findMany({ where: { department: { contains: 'NSTP' } } });
  }
  if (name.includes('student activities') || name.includes('sac') || name.includes('department head') || name.includes('dean') || roleType === 'initial-faculty') {
    const facultyUsers = await prisma.user.findMany({ where: { role: 'faculty' } });
    return facultyUsers.filter((u) => {
      if (u.subtype === 'advisor') return false;
      if (!requesterDept) return true;
      return isSameDepartment(u.endorsedByDepartment || u.department, requesterDept);
    });
  }
  if (name.includes('vp') || name.includes('vice president') || name.includes('vp for administration') || roleType === 'vp-admin') {
    return prisma.user.findMany({ where: { role: 'admin', subtype: 'vp_administration' } });
  }
  if (name.includes('venue') || name.includes('coordinator') || roleType === 'venue-coordinator') {
    return prisma.user.findMany({ where: { role: 'staff', subtype: 'venue_coordinator' } });
  }
  if (roleType === 'sports-development-office' || name.includes('sports development office') || name.includes('sports palace co-approval')) {
    return prisma.user.findMany({
      where: {
        OR: [
          { role: 'staff', subtype: 'sports_development_office' },
          ...(name.includes('gbmo') ? [{ role: 'admin', subtype: 'gbmo' }] : []),
        ],
      },
    });
  }
  if (name.includes('gbmo') || name.includes('final') || name.includes('administrator') || roleType === 'final-admin') {
    return prisma.user.findMany({ where: { role: 'admin', subtype: 'gbmo' } });
  }
  if (name.includes('accountant') || name.includes('cfo') || roleType === 'accountant' || roleType === 'accountant-revalidation') {
    return prisma.user.findMany({ where: { role: 'staff', subtype: { in: ['accountant', 'accounting_staff'] } } });
  }
  return prisma.user.findMany({ where: { role: 'admin' } });
}

// Post-defense feature routes (notes / follow-up / invoice / staff capacity / suggestions)
registerCollaborationRoutes(app, {
  prisma,
  authenticateToken,
  findApproversByStage,
  findBookingConflict,
  cancelReservation,
});

// Member roster ("sub-profile") management: owners edit, GBMO / VPAA / OSA view only
registerRosterRoutes(app, { prisma, authenticateToken });

// Live OSA Accredited Organizations Directory (editable by OSA Director & Global Admin)
registerOrgDirectoryRoutes(app, { prisma, authenticateToken, logActivity });

// POST /api/bookings/:id/clear - Mark a completed event as "Cleared" (GBMO, Global Admin, Security, Safety Officer)
app.post('/api/bookings/:id/clear', authenticateToken, async (req, res) => {
  try {
    const actor = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!actor) return res.status(404).json({ error: 'User not found' });
    const canClear =
      (actor.role === 'admin' && ['gbmo', 'global_admin'].includes(actor.subtype || 'gbmo')) ||
      (actor.role === 'staff' && ['security', 'safety_officer'].includes(actor.subtype || ''));
    if (!canClear) {
      return res.status(403).json({ error: 'Only GBMO Admin, Global Admin, Security Head, or Safety Officer can mark events as Cleared.' });
    }
    const existing = await prisma.reservation.findUnique({
      where: { id: req.params.id },
      include: { facility: true },
    });
    if (!existing) return res.status(404).json({ error: 'Reservation not found' });

    const notesText = String(req.body?.notes || '').trim();
    const updated = await prisma.reservation.update({
      where: { id: existing.id },
      data: { status: 'completed' },
    });

    await prisma.reservationNote.create({
      data: {
        reservationId: existing.id,
        kind: 'approver-note',
        authorEmail: actor.email,
        authorName: actor.name,
        authorRole: actor.subtype || actor.role,
        message: `Post-Event Clearance: Marked as Cleared${notesText ? ` — ${notesText}` : '.'}`,
      },
    });

    await prisma.notification.create({
      data: {
        type: 'approval',
        title: 'Event Marked as Cleared',
        message: `Your completed event "${existing.purpose}" at ${existing.facility?.name || 'the venue'} has been marked as Cleared by ${actor.name}.`,
        userId: existing.userId,
        reservationId: existing.id,
      },
    });

    await logActivity(prisma, {
      action: 'EVENT_CLEARED',
      entityType: 'Reservation',
      entityId: existing.id,
      oldValue: { status: existing.status },
      newValue: { status: 'completed', clearedBy: actor.email },
      performedBy: actor.email,
      userId: actor.id,
    });

    res.json(updated);
  } catch (error) {
    console.error('POST /api/bookings/:id/clear error:', error);
    res.status(500).json({ error: 'Failed to mark reservation as cleared' });
  }
});

// Mailer & SMS status check (admin only)
app.get('/api/system/mail-status', authenticateToken, (req, res) => {
  if (String(req.user.role || '').toLowerCase() !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  const cfg = getSmtpConfig();
  const smsCfg = getSmsConfig();
  res.json({
    configured: cfg.configured,
    host: cfg.host,
    port: cfg.port,
    sender: cfg.user ? cfg.user : null,
    safeMode: cfg.safeMode,
    allowedRecipients: cfg.safeMode ? cfg.allowedRecipients : 'all',
    sms: smsCfg,
  });
});

// Healthcheck endpoint for Railway / container uptime monitors
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, status: 'up' });
});

// ============================================================
// CATCH-ALL: Serve React frontend for any non-API route
// ============================================================

app.get(/^\/(?!api).*/, (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'dist', 'index.html'));
});

// ============================================================
// START SERVER
// ============================================================

app.listen(PORT, '0.0.0.0', () => {
  console.log(`
  ╔═══════════════════════════════════════════════════╗
  ║   F.R.M.S. API Server :>                          ║
  ║   Running on http://localhost:${PORT}             ║
  ║   Database: MySQL (Local)                         ║
  ║   Frontend: Serving from /dist                    ║
  ╚═══════════════════════════════════════════════════╝
  `);

  const runAutoExpiration = () => {
    expireOverduePendingReservations(prisma).catch((err) => {
      console.error('Automatic reservation expiration failed:', err);
    });
  };
  ensureDemoGuestAccounts(prisma, bcrypt).catch((err) => {
    console.error('Failed to ensure demo guest accounts:', err);
  });
  runAutoExpiration();
  const expirationInterval = setInterval(runAutoExpiration, 60 * 1000);
  if (typeof expirationInterval.unref === 'function') {
    expirationInterval.unref();
  }
});
