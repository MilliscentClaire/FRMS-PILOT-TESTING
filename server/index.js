// ============================================================
// F.R.M.S. Backend API Server
// Express.js + Prisma ORM + MySQL
// ============================================================

import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { PrismaClient } from '@prisma/client';
import { expireOverduePendingReservations, isReservationExpired } from '../lib/expirationUtils.js';
import { cancelReservation } from '../lib/cancellationUtils.js';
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
  computeStageTransitionsAfterApproval,
  normalizeInitialWorkflowStages,
  serializePaymentNotes,
} from '../lib/paymentBillingUtils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const prisma = new PrismaClient();
const app = express();
const PORT = process.env.PORT || 3001;
const JWT_SECRET = process.env.JWT_SECRET || 'freas-unc-secret-key-2026';

// Middleware
app.use(cors());
app.use(express.json({ limit: '8mb' }));

// Serve the built React frontend
app.use('/venues', express.static(path.join(__dirname, '..', 'public', 'venues')));
app.use(express.static(path.join(__dirname, '..', 'dist')));

// ============================================================
// AUTH MIDDLEWARE
// ============================================================

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.status(401).json({ error: 'Access token required' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid token' });
    req.user = user;
    next();
  });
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
    const authResult = await authenticatePasswordUser({
      prisma,
      bcrypt,
      email,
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
      isEndorsed: false,
    };

    const token = jwt.sign(sessionUser, JWT_SECRET, { expiresIn: '8h' });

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

    // Default subtype mapping for new users when not explicitly provided
    let subtype = requestedSubtype || undefined;
    if (!subtype) {
      if (normalizedRole === 'student') subtype = 'college';
      if (normalizedRole === 'faculty') subtype = 'regular';
      if (normalizedRole === 'staff') subtype = 'technical';
    }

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
        ...(typeof isVerified === 'boolean' && { isVerified }),
      }
    });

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
      createdAt: newUser.createdAt,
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
  if (user.role === 'staff' && ['ict_head', 'safety_officer', 'venue_coordinator', 'accountant', 'sports_development_office'].includes(user.subtype || '')) return true;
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
    if (delegator.subtype === 'ict_head' || (delegator.department || '').toLowerCase().includes('information') || (delegator.department || '').toLowerCase().includes('ict')) {
      const ictUsers = allStaffAndFaculty.filter(u =>
        u.subtype === 'ict_technician' ||
        u.subtype === 'operator' ||
        u.subtype === 'sound_operator' ||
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

    // Compose email payload (and send via SMTP if configured in .env, otherwise return Gmail dispatch link + preview)
    const emailSubject = `[UNC F.R.M.S.] Temporary Approval Endorsement Code from ${delegator.name}`;
    const emailBody = `Hello ${assignedUser.name},\n\nYou have been officially assigned and endorsed by ${delegator.name} (${delegator.department || delegator.role}) to review and approve facility/resource reservation requests on their behalf in the UNC Facility Reservation Management System (F.R.M.S.).\n\n=== YOUR TEMPORARY APPROVAL CREDENTIALS ===\nAssigned Email: ${assignedUser.endorsedTargetEmail || assignedUser.email}\nEndorsement Code: ${temporaryCode}\nDelegating Official: ${delegator.name}\nExpires At: ${codeExpiresAt.toLocaleString()}\n\nHow to Access Your Temporary Dashboard:\n1. Go to the F.R.M.S. Sign In portal (http://localhost:5173)\n2. Select the "Endorsement Code" tab\n3. Enter your assigned email (${assignedUser.endorsedTargetEmail || assignedUser.email}) and Endorsement Code: ${temporaryCode}\n4. You will be logged directly into the Temporary Approval Dashboard for ${delegator.name}.\n\nThank you,\nUNC Facility Reservation Management System`;

    res.json({
      success: true,
      temporaryCode,
      codeExpiresAt,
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
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });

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
    const { name, type, capacity, description, amenities, imageUrl } = req.body;
    if (!name || !type) return res.status(400).json({ error: 'Name and type are required' });

    const facility = await prisma.facility.create({
      data: {
        name,
        type,
        capacity: capacity || 0,
        description,
        amenities,
        imageUrl,
      },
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
    const { id, name, type, capacity, isAvailable, description, amenities, imageUrl } = req.body;
    if (!id) return res.status(400).json({ error: 'Facility ID is required' });

    const updateData = {};
    if (name !== undefined) updateData.name = name;
    if (type !== undefined) updateData.type = type;
    if (capacity !== undefined) updateData.capacity = capacity;
    if (isAvailable !== undefined) updateData.isAvailable = isAvailable;
    if (description !== undefined) updateData.description = description;
    if (amenities !== undefined) updateData.amenities = amenities;
    if (imageUrl !== undefined) updateData.imageUrl = imageUrl;

    const facility = await prisma.facility.update({
      where: { id },
      data: updateData,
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

// GET /api/bookings - List all reservations with relations
app.get('/api/bookings', async (req, res) => {
  try {
    await expireOverduePendingReservations(prisma);
    const reservations = await prisma.reservation.findMany({
      include: {
        user: true,
        facility: true,
        workflowStages: { orderBy: { stageOrder: 'asc' } },
        personnel: true,
        payments: true,
        resourceRequests: { include: { resource: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(reservations);
  } catch (error) {
    console.error('GET /api/bookings error:', error);
    res.status(500).json({ error: 'Failed to fetch bookings' });
  }
});

// POST /api/bookings - Create a new reservation
app.post('/api/bookings', async (req, res) => {
  try {
    const {
      purpose,
      activityType,
      expectedAttendees,
      suspendClasses,
      timeStart,
      timeEnd,
      userEmail,
      facilityName,
      workflowStages,
      dates,
      dateTimes,
    } = req.body;

    // Validate required fields
    if (!purpose || !facilityName || !userEmail || !timeStart || !timeEnd) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const endMs = new Date(timeEnd || timeStart).getTime();
    if (Number.isNaN(endMs) || endMs <= Date.now()) {
      return res.status(400).json({
        error: 'Cannot submit a reservation request for an event date that has already passed.',
      });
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

    // Find the user
    const user = await prisma.user.findUnique({ where: { email: userEmail } });
    if (!user) {
      return res.status(404).json({ error: `User "${userEmail}" not found` });
    }

    // Prevent double-booking against already approved/confirmed reservations
    const approvedReservations = await prisma.reservation.findMany({
      where: { status: { in: ['approved', 'confirmed'] } },
      include: { facility: true },
    });
    const bookingConflict = findBookingConflict(
      {
        facilityName: facilityName || facility.name,
        timeStart,
        timeEnd,
        dates: dates || null,
        dateTimes: dateTimes || null,
      },
      approvedReservations
    );
    if (bookingConflict) {
      return res.status(409).json({
        error: formatConflictMessage(bookingConflict),
        conflict: bookingConflict,
      });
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

    // Build workflow stages data
    const stagesData = (workflowStages || []).map((stage) => ({
      stageOrder: stage.stageOrder,
      stageName: stage.stageName,
      roleType: stage.roleType,
      status: stage.status || 'waiting',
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

    // Ensure ICT Head / ICT Director approval stage exists whenever ICT resources are requested
    const alreadyHasIctStage = stagesData.some(
      (s) => s.roleType === 'ict-director' || s.roleType === 'resource-ict' || (s.stageName || '').toLowerCase().includes('ict')
    );
    if (hasIctResource && !alreadyHasIctStage) {
      stagesData.push({
        stageOrder: 1,
        stageName: 'ICT Head (ICT Resource Approval)',
        roleType: 'ict-director',
        status: 'pending',
      });
    }

    // Build personnel data
    const personnelNeeded = req.body.personnelNeeded || [];
    const personnelData = personnelNeeded.map((role) => ({
      role: role
    }));

    // Enforce deterministic stage ordering and initial statuses (no premature activation of receipt/revalidation/VP stages)
    const normalizedStagesData = normalizeInitialWorkflowStages(
      [...stagesData].sort((a, b) => {
        const rank = (r) => {
          if (r === 'client-receipt-submission') return 90;
          if (r === 'accountant-revalidation') return 91;
          if (r === 'vp-admin' || r === 'final-admin-final') return 99;
          return 10;
        };
        const ra = rank(a.roleType);
        const rb = rank(b.roleType);
        if (ra !== rb) return ra - rb;
        return (a.stageOrder || 0) - (b.stageOrder || 0);
      })
    ).map((stage, idx) => ({
      stageOrder: idx + 1,
      stageName: stage.stageName,
      roleType: stage.roleType,
      status: stage.status,
    }));

    // Create the reservation (without auto-creating/auto-pricing any Payment invoice)
    const requesterDept = user.department || req.body.requestingOrg || null;
    const reservation = await prisma.reservation.create({
      data: {
        purpose,
        activityType: activityType || 'student',
        requestingOrg: req.body.requestingOrg || user.department || null,
        expectedAttendees: parseInt(expectedAttendees) || 0,
        suspendClasses: suspendClasses || false,
        timeStart: new Date(timeStart),
        timeEnd: new Date(timeEnd),
        dates: dates || null,
        dateTimes: dateTimes || null,
        userId: user.id,
        facilityId: facility.id,
        workflowStages: { create: normalizedStagesData },
        personnel: { create: personnelData },
        resourceRequests: resourceData.length > 0 ? { create: resourceData } : undefined,
      },
      include: {
        facility: true,
        user: true,
        workflowStages: { orderBy: { stageOrder: 'asc' } },
        personnel: true,
      },
    });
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
      const approverUsers = await findApproversByStage(stage, requesterDept);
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

    res.status(201).json(reservation);
  } catch (error) {
    console.error('POST /api/bookings error:', error);
    res.status(500).json({ error: 'Failed to create booking', details: String(error) });
  }
});

// PATCH /api/bookings - Edit a pending reservation (requester edits before approval)
app.patch('/api/bookings', async (req, res) => {
  try {
    await expireOverduePendingReservations(prisma);
    const { id, purpose, timeStart, timeEnd, expectedAttendees, personnelNeeded } = req.body;
    if (!id) return res.status(400).json({ error: 'Reservation ID required' });

    const reservation = await prisma.reservation.findUnique({
      where: { id },
      include: { workflowStages: true, facility: true }
    });
    if (!reservation) return res.status(404).json({ error: 'Reservation not found' });
    if (reservation.status === 'cancelled') {
      return res.status(400).json({ error: 'Cancelled reservations cannot be edited' });
    }
    if (reservation.status === 'expired') {
      return res.status(400).json({ error: 'Expired reservations cannot be edited' });
    }
    if (reservation.status !== 'pending') {
      return res.status(400).json({ error: 'Only pending reservations can be edited' });
    }

    // If dates/times are being edited, check for schedule conflicts against approved/confirmed reservations
    if (timeStart || timeEnd) {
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
          facilityName: reservation.facility?.name || '',
          timeStart: timeStart || reservation.timeStart,
          timeEnd: timeEnd || reservation.timeEnd,
          dates: req.body.dates !== undefined ? req.body.dates : reservation.dates,
          dateTimes: req.body.dateTimes !== undefined ? req.body.dateTimes : reservation.dateTimes,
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
    if (timeStart) updateData.timeStart = new Date(timeStart);
    if (timeEnd) updateData.timeEnd = new Date(timeEnd);
    if (expectedAttendees !== undefined) updateData.expectedAttendees = parseInt(expectedAttendees);

    // Reset workflow to beginning since details changed
    for (const stage of reservation.workflowStages) {
      await prisma.workflowStage.update({
        where: { id: stage.id },
        data: { status: stage.stageOrder === 1 ? 'pending' : 'waiting', comments: null, approvedAt: null }
      });
    }

    // Update personnel if provided
    if (Array.isArray(personnelNeeded)) {
      await prisma.reservationPersonnel.deleteMany({ where: { reservationId: id } });
      if (personnelNeeded.length > 0) {
        await prisma.reservationPersonnel.createMany({
          data: personnelNeeded.map(role => ({ reservationId: id, role }))
        });
      }
    }

    const updated = await prisma.reservation.update({
      where: { id },
      data: updateData,
      include: { facility: true, user: true, workflowStages: { orderBy: { stageOrder: 'asc' } }, personnel: true }
    });

    res.json(updated);
  } catch (error) {
    console.error('PATCH /api/bookings error:', error);
    res.status(500).json({ error: 'Failed to update booking', details: String(error) });
  }
});

// DELETE /api/bookings - Cancel a pending reservation while preserving audit history and notifying approvers
app.delete('/api/bookings', async (req, res) => {
  try {
    await expireOverduePendingReservations(prisma);
    const id = req.body?.id || req.query?.id;
    const reason = req.body?.reason || '';
    if (!id) return res.status(400).json({ error: 'Reservation ID required' });

    let actorUser = null;
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (token) {
      try {
        actorUser = jwt.verify(token, JWT_SECRET);
      } catch {
        return res.status(403).json({ error: 'Invalid token' });
      }
    }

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
app.post('/api/approve', async (req, res) => {
  try {
    const { stageId, action, comments, userEmail } = req.body;

    if (!stageId || !action || !userEmail) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    await expireOverduePendingReservations(prisma);

    const stage = await prisma.workflowStage.findUnique({
      where: { id: stageId },
      include: {
        reservation: {
          include: {
            user: true,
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
    const requesterDept = reservation.user?.department || reservation.requestingOrg || '';

    // Enforce same-department scoping for Dean / Department Head (initial-faculty) stage
    const stageNameLower = (stage.stageName || '').toLowerCase();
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

    if (action === 'approve' && (stage.roleType === 'vp-admin' || stage.roleType === 'final-admin-final')) {
      const revalidationStage = allStages.find((s) => s.roleType === 'accountant-revalidation');
      if (revalidationStage && revalidationStage.status !== 'approved') {
        return res.status(400).json({
          error: 'Cannot approve yet. Accountant cross-reference re-validation must be completed after the client submits proof of payment before VPAA can give final approval.',
        });
      }
      const unfinishedEarlier = allStages.filter(
        (s) => s.id !== stageId && s.roleType !== 'vp-admin' && s.roleType !== 'final-admin-final' && s.status !== 'approved'
      );
      if (unfinishedEarlier.length > 0) {
        return res.status(400).json({
          error: `Cannot approve yet. Waiting for earlier stage(s) to finish: ${unfinishedEarlier.map((s) => s.stageName).join(', ')}`,
        });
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

      // Mark Payment verified when Accountant approves cross-reference re-validation
      if (stage.roleType === 'accountant-revalidation') {
        const paymentRecord = await prisma.payment.findFirst({
          where: { reservationId: reservation.id },
          orderBy: { createdAt: 'desc' },
        });
        if (paymentRecord) {
          await prisma.payment.update({
            where: { id: paymentRecord.id },
            data: {
              paymentStatus: 'verified',
              verifiedBy: userEmail,
              verifiedAt: new Date(),
              rejectionReason: null,
            },
          });
        }
      }

      const refreshedStages = await prisma.workflowStage.findMany({
        where: { reservationId: reservation.id },
        orderBy: { stageOrder: 'asc' },
      });

      const { stagesToActivate, isFullyApproved } = computeStageTransitionsAfterApproval({
        allStages: refreshedStages,
        approvedStageId: stageId,
        approvedRoleType: stage.roleType,
      });

      for (const nextStage of stagesToActivate) {
        await prisma.workflowStage.update({
          where: { id: nextStage.id },
          data: { status: 'pending' },
        });

        if (nextStage.roleType === 'client-receipt-submission') {
          await prisma.notification.create({
            data: {
              type: 'payment',
              title: 'Action Required: Submit Your Proof of Payment',
              message: `The Accountant has finalized your billing for "${reservation.facility.name}" and approved your request billing stage. Please pay at the University Cashier and upload your proof of payment in the Payments tab.`,
              userId: reservation.userId,
              reservationId: reservation.id,
            },
          });
        } else {
          const nextApprovers = await findApproversByStage(nextStage, requesterDept);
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
      }

      if (stage.roleType === 'accountant-revalidation') {
        await prisma.notification.create({
          data: {
            type: 'approval',
            title: 'Payment Proof Cross-Referenced & Verified',
            message: `The Accountant verified your proof of payment for "${reservation.facility.name}" against the issued invoice. It is now routed to VPAA for final approval.`,
            userId: reservation.userId,
            reservationId: reservation.id,
          },
        });
      }

      if (isFullyApproved) {
        // Final stage (VPAA) - fully approved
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

        // Notify all requested personnel (Janitors, Electricians, etc.)
        const personnelReqs = await prisma.reservationPersonnel.findMany({
          where: { reservationId: reservation.id }
        });

        if (personnelReqs.length > 0) {
          const requestedRoles = personnelReqs.map(p => p.role);
          const staffToNotify = await prisma.user.findMany({
            where: { role: 'staff', subtype: { in: requestedRoles } }
          });

          for (const staff of staffToNotify) {
            await prisma.notification.create({
              data: {
                type: 'pending',
                title: 'Support Service Required',
                message: `You have been assigned to provide support (${staff.subtype}) for an approved event at "${reservation.facility.name}".`,
                userId: staff.id,
                reservationId: reservation.id,
              },
            });
          }
        }
      } else if (stagesToActivate.every((s) => s.roleType !== 'client-receipt-submission') && stage.roleType !== 'accountant-revalidation') {
        const nextStageSummary = stagesToActivate.length > 0
          ? `Now pending: ${stagesToActivate.map((s) => s.stageName).join(', ')}.`
          : 'Waiting for remaining offices.';
        await prisma.notification.create({
          data: {
            type: 'approval',
            title: 'Stage Approved',
            message: `Your reservation for "${reservation.facility.name}" was approved by ${stage.stageName}. ${nextStageSummary}`,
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
        data: { status: 'rejected' },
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
        user: true,
        facility: true,
        workflowStages: { orderBy: { stageOrder: 'asc' } },
      },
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

app.get('/api/notifications', async (req, res) => {
  try {
    const { userEmail } = req.query;
    if (!userEmail) return res.status(400).json({ error: 'userEmail required' });

    const user = await prisma.user.findUnique({ where: { email: userEmail } });
    if (!user) return res.status(404).json({ error: 'User not found' });

    await expireOverduePendingReservations(prisma);

    const notifications = await prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json(notifications);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
});

app.patch('/api/notifications', async (req, res) => {
  try {
    const { id, markAll, userEmail } = req.body;

    if (markAll && userEmail) {
      const user = await prisma.user.findUnique({ where: { email: userEmail } });
      if (!user) return res.status(404).json({ error: 'User not found' });
      await prisma.notification.updateMany({
        where: { userId: user.id, read: false },
        data: { read: true },
      });
      return res.json({ success: true });
    }

    if (id) {
      const notification = await prisma.notification.update({
        where: { id },
        data: { read: true },
      });
      return res.json(notification);
    }

    res.status(400).json({ error: 'Missing id or markAll+userEmail' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update notification' });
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
        };
      }));
    }

    const resources = await prisma.resource.findMany({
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

app.get('/api/equipment-requests', async (req, res) => {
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
          include: { user: true, facility: true }
        }
      },
      orderBy: { id: 'desc' },
    });
    const mappedReqs = reqs.map(r => ({ ...r, equipment: r.resource }));
    res.json(mappedReqs);
  } catch (error) { res.status(500).json({ error: 'Failed to fetch resource requests' }); }
});

app.patch('/api/equipment-requests', async (req, res) => {
  try {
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

app.post('/api/resources', async (req, res) => {
  try {
    const {
      name, category, quantity, condition, location, notes, managedBy, rentalFee,
      goodQuantity, fairQuantity, underRepairQuantity, damagedQuantity, unrepairableQuantity,
    } = req.body;
    if (!name || !category) return res.status(400).json({ error: 'Name and category required' });
    const parsedQuantity = Number(quantity ?? 1);
    const counts = [goodQuantity, fairQuantity, underRepairQuantity, damagedQuantity, unrepairableQuantity]
      .map(value => Number(value ?? 0));
    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 0 ||
        counts.some(value => !Number.isInteger(value) || value < 0) ||
        (counts.some(value => value > 0) && counts.reduce((sum, value) => sum + value, 0) !== parsedQuantity)) {
      return res.status(400).json({ error: 'Condition counts must be non-negative integers that add up to the total quantity' });
    }
    const eq = await prisma.resource.create({
      data: {
        name,
        category,
        quantity: parsedQuantity,
        condition: condition || 'good',
        location,
        notes,
        managedBy: managedBy || (category === 'ict' ? 'ict' : 'gbmo'),
        ...(rentalFee !== undefined ? { rentalFee: Number(rentalFee) || 0 } : {}),
        goodQuantity: counts[0],
        fairQuantity: counts[1],
        underRepairQuantity: counts[2],
        damagedQuantity: counts[3],
        unrepairableQuantity: counts[4],
      },
    });
    res.status(201).json(eq);
  } catch (error) {
    if (error?.code === 'P2002') return res.status(409).json({ error: 'Resource with that name already exists' });
    res.status(500).json({ error: 'Failed to create resource' });
  }
});

app.patch('/api/resources', async (req, res) => {
  try {
    const {
      id, name, category, quantity, condition, location, notes,
      goodQuantity, fairQuantity, underRepairQuantity, damagedQuantity, unrepairableQuantity,
    } = req.body;
    if (!id) return res.status(400).json({ error: 'Resource ID required' });
    const current = await prisma.resource.findUnique({ where: { id } });
    if (!current) return res.status(404).json({ error: 'Resource not found' });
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
    const eq = await prisma.resource.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(category !== undefined && { category }),
        ...(quantity !== undefined && { quantity: nextQuantity }),
        ...(condition !== undefined && { condition }),
        ...(location !== undefined && { location }),
        ...(notes !== undefined && { notes }),
        ...(goodQuantity !== undefined && { goodQuantity: nextCounts[0] }),
        ...(fairQuantity !== undefined && { fairQuantity: nextCounts[1] }),
        ...(underRepairQuantity !== undefined && { underRepairQuantity: nextCounts[2] }),
        ...(damagedQuantity !== undefined && { damagedQuantity: nextCounts[3] }),
        ...(unrepairableQuantity !== undefined && { unrepairableQuantity: nextCounts[4] }),
      },
    });
    res.json(eq);
  } catch (error) { res.status(500).json({ error: 'Failed to update resource' }); }
});

app.delete('/api/resources', async (req, res) => {
  try {
    const { id } = req.body;
    if (!id) return res.status(400).json({ error: 'Resource ID required' });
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

app.post('/api/blocked-dates', async (req, res) => {
  try {
    const { facilityId, dateStart, dateEnd, reason, blockedBy } = req.body;
    if (!facilityId || !dateStart || !dateEnd || !reason || !blockedBy)
      return res.status(400).json({ error: 'All fields required' });
    const blocked = await prisma.blockedDate.create({
      data: { facilityId, dateStart: new Date(dateStart), dateEnd: new Date(dateEnd), reason, blockedBy },
      include: { facility: true },
    });
    res.status(201).json(blocked);
  } catch (error) { res.status(500).json({ error: 'Failed to block dates' }); }
});

app.delete('/api/blocked-dates', async (req, res) => {
  try {
    const { id } = req.body;
    if (!id) return res.status(400).json({ error: 'Block ID required' });
    await prisma.blockedDate.delete({ where: { id } });
    res.json({ success: true });
  } catch (error) { res.status(500).json({ error: 'Failed to remove block' }); }
});

// ============================================================
// PAYMENT ROUTES (SRS Key Feature 3 — External Clients Only)
// ============================================================

// GET /api/payments — GBMO sees all; external client sees only their own
app.get('/api/payments', async (req, res) => {
  try {
    const { userEmail } = req.query;
    const where = {};
    if (userEmail) {
      const user = await prisma.user.findUnique({ where: { email: userEmail } });
      if (user) where.reservation = { userId: user.id };
    }
    const payments = await prisma.payment.findMany({
      where,
      include: {
        reservation: {
          include: {
            user: { select: { name: true, email: true, role: true } },
            facility: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(payments);
  } catch (error) { res.status(500).json({ error: 'Failed to fetch payments' }); }
});

// POST /api/payments — Create or update Accountant billing/invoice record
app.post('/api/payments', async (req, res) => {
  try {
    const {
      reservationId,
      amountDue,
      notes,
      orNumber,
      items,
      issuedBy,
      accountantNotes,
      paymentDeadlineHours = 48,
      skipNotification = false,
    } = req.body;
    if (!reservationId || amountDue === undefined)
      return res.status(400).json({ error: 'reservationId and amountDue required' });

    const paymentDeadline = new Date();
    paymentDeadline.setHours(paymentDeadline.getHours() + paymentDeadlineHours);

    const serializedNotes = Array.isArray(items)
      ? serializePaymentNotes({
          invoiceOrNumber: orNumber || '',
          issuedBy: issuedBy || '',
          items,
          accountantNotes: accountantNotes || '',
        })
      : (notes || null);

    const existing = await prisma.payment.findFirst({
      where: { reservationId },
      orderBy: { createdAt: 'desc' },
    });

    const paymentData = {
      amountDue: parseFloat(amountDue),
      amountPaid: existing ? existing.amountPaid : 0,
      paymentStatus: existing && existing.paymentStatus === 'verified' ? 'verified' : 'unpaid',
      orNumber: orNumber !== undefined ? (String(orNumber).trim() || null) : existing?.orNumber || null,
      notes: serializedNotes,
      paymentDeadline,
    };

    const payment = existing
      ? await prisma.payment.update({
          where: { id: existing.id },
          data: paymentData,
          include: {
            reservation: {
              include: {
                user: { select: { name: true, email: true } },
                facility: { select: { name: true } },
              },
            },
          },
        })
      : await prisma.payment.create({
          data: {
            reservationId,
            ...paymentData,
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

    if (!skipNotification) {
      const reservation = await prisma.reservation.findUnique({
        where: { id: reservationId },
        include: { user: true, facility: true }
      });
      if (reservation) {
        await prisma.notification.create({
          data: {
            type: 'payment',
            title: 'Billing Invoice Ready — Submit Proof of Payment',
            message: `Your billing for "${reservation.facility.name}" (${orNumber ? `Ref/OR#: ${orNumber}, ` : ''}Amount Due: ₱${parseFloat(amountDue).toFixed(2)}) has been prepared by the Accountant. Please pay at the University Cashier and submit your receipt by ${paymentDeadline.toLocaleString('en-PH')}.`,
            userId: reservation.userId,
            reservationId: reservation.id,
          }
        });
      }
    }
    res.status(existing ? 200 : 201).json(payment);
  } catch (error) {
    console.error('POST /api/payments error:', error);
    res.status(500).json({ error: 'Failed to create payment' });
  }
});

// PATCH /api/payments — Client submits proof OR Accountant updates payment details
app.patch('/api/payments', async (req, res) => {
  try {
    const {
      id,
      orNumber,
      amountPaid,
      amountDue,
      paymentDate,
      receiptPhotoUrl,
      paymentStatus,
      notes,
      performedBy,
    } = req.body;
    if (!id) return res.status(400).json({ error: 'Payment ID required' });

    const data = {};
    if (orNumber !== undefined) data.orNumber = orNumber;
    if (amountPaid !== undefined) data.amountPaid = parseFloat(amountPaid);
    if (amountDue !== undefined) data.amountDue = parseFloat(amountDue);
    if (paymentDate) data.paymentDate = new Date(paymentDate);
    if (receiptPhotoUrl !== undefined) data.receiptPhotoUrl = receiptPhotoUrl;
    if (paymentStatus) data.paymentStatus = paymentStatus;
    if (notes !== undefined) data.notes = notes;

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

    // When client submits proof of payment, mark client receipt stage checked ('approved')
    // and activate Accountant cross-reference re-validation ('pending')
    if (paymentStatus === 'pending_verification') {
      try {
        const stages = await prisma.workflowStage.findMany({
          where: { reservationId: payment.reservationId },
          orderBy: { stageOrder: 'asc' }
        });
        const stage5 = stages.find(s => s.roleType === 'client-receipt-submission');
        const stage6 = stages.find(s => s.roleType === 'accountant-revalidation');

        if (stage5 && stage5.status !== 'approved') {
          await prisma.workflowStage.update({
            where: { id: stage5.id },
            data: {
              status: 'approved',
              comments: `Proof of payment submitted by client (OR#: ${orNumber || 'N/A'}, Amount: ₱${amountPaid ?? '0'}).`,
              approvedAt: new Date()
            }
          });
        }
        if (stage6 && stage6.status === 'waiting') {
          await prisma.workflowStage.update({
            where: { id: stage6.id },
            data: { status: 'pending' }
          });
        }
      } catch (wfErr) {
        console.error('Failed to advance client-receipt-submission stage:', wfErr);
      }

      const accountants = await prisma.user.findMany({ where: { role: 'staff', subtype: 'accountant' } });
      for (const acc of accountants) {
        await prisma.notification.create({
          data: {
            type: 'payment',
            title: 'Proof of Payment Ready for Cross-Reference',
            message: `${payment.reservation.user.name} submitted proof of payment for "${payment.reservation.facility.name}" (OR#: ${orNumber || 'N/A'}, Paid: ₱${parseFloat(amountPaid || 0).toFixed(2)}). Please cross-reference against your issued invoice in Approval Management.`,
            userId: acc.id,
            reservationId: payment.reservationId,
          },
        });
      }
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
  } catch (error) {
    console.error('PATCH /api/payments error:', error);
    res.status(500).json({ error: 'Failed to update payment' });
  }
});

// POST /api/payments/verify — Accountant/GBMO verifies (cross-references) or rejects payment proof
app.post('/api/payments/verify', async (req, res) => {
  try {
    const { id, action, rejectionReason, verifiedBy, performedBy } = req.body;
    if (!id || !action) return res.status(400).json({ error: 'id and action required' });

    const payment = await prisma.payment.findUnique({
      where: { id },
      include: {
        reservation: {
          include: {
            user: true,
            facility: true,
            workflowStages: { orderBy: { stageOrder: 'asc' } },
          }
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

    const stages = payment.reservation.workflowStages || [];
    const stage5 = stages.find(s => s.roleType === 'client-receipt-submission');
    const stage6 = stages.find(s => s.roleType === 'accountant-revalidation');

    if (action === 'verified') {
      if (stage6 && stage6.status !== 'approved') {
        await prisma.workflowStage.update({
          where: { id: stage6.id },
          data: {
            status: 'approved',
            comments: 'Proof of payment cross-referenced against invoice and verified.',
            approvedAt: new Date(),
          },
        });
      }

      const refreshedStages = await prisma.workflowStage.findMany({
        where: { reservationId: payment.reservationId },
        orderBy: { stageOrder: 'asc' },
      });
      const { stagesToActivate, isFullyApproved } = computeStageTransitionsAfterApproval({
        allStages: refreshedStages,
        approvedStageId: stage6?.id || '',
        approvedRoleType: 'accountant-revalidation',
      });

      for (const nextStage of stagesToActivate) {
        await prisma.workflowStage.update({
          where: { id: nextStage.id },
          data: { status: 'pending' },
        });
        const nextApprovers = await findApproversByStage(nextStage, payment.reservation.user?.department || '');
        for (const approver of nextApprovers) {
          await prisma.notification.create({
            data: {
              type: 'pending',
              title: 'Final Approval Required (VPAA)',
              message: `Payment proof for "${payment.reservation.facility.name}" has been verified by the Accountant. Final VPAA approval is now required.`,
              userId: approver.id,
              reservationId: payment.reservationId,
            },
          });
        }
      }

      if (isFullyApproved) {
        await prisma.reservation.update({
          where: { id: payment.reservationId },
          data: { status: 'confirmed' },
        });
      }
    } else if (action === 'rejected') {
      if (stage5) {
        await prisma.workflowStage.update({
          where: { id: stage5.id },
          data: {
            status: 'pending',
            comments: `Proof of payment mismatch/rejected: ${rejectionReason || 'Please resubmit valid receipt'}.`,
            approvedAt: null,
          },
        });
      }
      if (stage6) {
        await prisma.workflowStage.update({
          where: { id: stage6.id },
          data: {
            status: 'waiting',
            comments: 'Waiting for client to resubmit corrected proof of payment.',
            approvedAt: null,
          },
        });
      }
    }

    const notifMessage = action === 'verified'
      ? `Your proof of payment for "${payment.reservation.facility.name}" was verified against the invoice by ${verifiedBy || 'Accountant'} and forwarded to VPAA for final approval.`
      : `Your proof of payment for "${payment.reservation.facility.name}" was flagged for resubmission. Reason: ${rejectionReason}. Please upload an updated receipt.`;

    await prisma.notification.create({
      data: {
        type: 'payment',
        title: action === 'verified' ? 'Payment Proof Verified — Forwarded to VPAA' : 'Payment Proof Returned — Resubmission Required',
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
// AUDIT LOG ROUTE (SRS Non-Functional Req 6)
// ============================================================

app.get('/api/audit-logs', authenticateToken, async (req, res) => {
  if (!['admin'].includes(req.user.role)) return res.status(403).json({ error: 'Forbidden' });
  try {
    const logs = await prisma.auditLog.findMany({
      include: { user: { select: { name: true, email: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    res.json(logs);
  } catch (error) { res.status(500).json({ error: 'Failed to fetch audit logs' }); }
});

// ============================================================
// USER MANAGEMENT ROUTES (Full CRUD, Admin only)
// ============================================================

app.get('/api/users', async (req, res) => {
  try {
    const { email } = req.query;
    const users = await prisma.user.findMany({
      where: email ? { email: String(email) } : undefined,
      select: {
        id: true, name: true, email: true,
        role: true, subtype: true, department: true, idNumber: true, organizations: true, isVerified: true, createdAt: true,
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

app.patch('/api/users', async (req, res) => {
  try {
    const { id, name, email, role, subtype, department, idNumber, organizations, isVerified, password } = req.body;
    if (!id) return res.status(400).json({ error: 'User ID required' });
    const updateData = {};
    if (name) updateData.name = name;
    if (email) updateData.email = email;
    if (role) updateData.role = role.toLowerCase();
    if (subtype !== undefined) updateData.subtype = subtype || null;
    if (department !== undefined) updateData.department = department;
    if (idNumber !== undefined) updateData.idNumber = idNumber;
    if (organizations !== undefined) updateData.organizations = organizations;
    if (isVerified !== undefined) updateData.isVerified = isVerified;
    if (password) updateData.passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.update({
      where: { id },
      data: updateData,
      select: { id: true, name: true, email: true, role: true, subtype: true, department: true, idNumber: true, organizations: true, isVerified: true, createdAt: true },
    });
    res.json(user);
  } catch (error) {
    if (error?.code === 'P2002') return res.status(409).json({ error: 'Email already in use' });
    res.status(500).json({ error: 'Failed to update user' });
  }
});

app.delete('/api/users', async (req, res) => {
  try {
    const { id } = req.body;
    if (!id) return res.status(400).json({ error: 'User ID required' });
    await prisma.notification.deleteMany({ where: { userId: id } });
    await prisma.user.delete({ where: { id } });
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
          .map((d) => new Date(d))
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
    const dt = parsedTimes[dateKey];
    const startStr = (dt && dt.start) || defaultStart;
    const endStr = (dt && dt.end) || defaultEnd;
    const startMinutes = parseTimeToMinutes(startStr);
    const endMinutes = parseTimeToMinutes(endStr);
    if (startMinutes === null || endMinutes === null) continue;

    slots.push({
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

function findBookingConflict(candidate, existingReservations, statusesToCheck = ['approved', 'confirmed']) {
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
        if (reqSlot.startMinutes < exSlot.endMinutes && reqSlot.endMinutes > exSlot.startMinutes) {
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
  return `"${conflict.facilityName}" is already booked and approved on ${conflict.dateLabel} from ${start12} to ${end12}. Please select a different venue, date, or time.`;
}

async function findApproversByStage(stage, requesterDept = '') {
  const name = (stage.stageName || '').toLowerCase();
  const roleType = (stage.roleType || '').toLowerCase();

  if (name.includes('safety') || roleType === 'safety-officer') {
    return prisma.user.findMany({ where: { role: 'staff', subtype: 'safety_officer' } });
  }
  if (name.includes('ict') || roleType === 'ict-director' || roleType === 'resource-ict') {
    return prisma.user.findMany({
      where: {
        OR: [
          { role: 'staff', subtype: 'ict_head' },
          { department: { contains: 'Information and Communications Technology' } },
          { department: { contains: 'ICT' } },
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
  if (roleType === 'client-receipt-submission') {
    return [];
  }
  if (roleType === 'nstp-coordinator' || name.includes('nstp')) {
    return prisma.user.findMany({ where: { department: 'NSTP' } });
  }
  if (roleType === 'ict-director' || name.includes('ict')) {
    return prisma.user.findMany({
      where: {
        OR: [{ subtype: 'ict_head' }, { department: 'ICT' }],
      },
    });
  }
  if (name.includes('accountant') || name.includes('cfo') || name.includes('re-validation') || roleType === 'accountant' || roleType === 'accountant-revalidation') {
    return prisma.user.findMany({ where: { role: 'staff', subtype: 'accountant' } });
  }
  return prisma.user.findMany({ where: { role: 'admin' } });
}

// ============================================================
// CATCH-ALL: Serve React frontend for any non-API route
// ============================================================

app.get(/^\/(?!api).*/, (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'dist', 'index.html'));
});

// ============================================================
// START SERVER
// ============================================================

app.listen(PORT, () => {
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
