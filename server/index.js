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
    const user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const validPassword = await bcrypt.compare(password || '', user.passwordHash);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (role && user.role !== role) {
      return res.status(401).json({ error: 'Invalid role selected for this account' });
    }

    if (!user.isVerified && user.role !== 'guest') {
      return res.status(403).json({ error: 'Account pending Admin approval. Please contact the GBMO.' });
    }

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


// POST /api/users - Registration Endpoint
app.post('/api/users', async (req, res) => {
  try {
    const { name, email, password, role, department } = req.body;

    // Check if user exists
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    // Hash the password
    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // Default subtype mapping for new users
    let subtype = undefined;
    if (role === 'student') subtype = 'college';
    if (role === 'faculty') subtype = 'regular';
    if (role === 'staff') subtype = 'technical';

    // Create the user
    const newUser = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        role: role || 'student',
        subtype,
        department: department || 'Unassigned',
      }
    });

    res.status(201).json({
      message: 'Account created successfully',
      user: {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role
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
  if (user.role === 'staff' && ['ict_head', 'safety_officer', 'venue_coordinator', 'accountant'].includes(user.subtype || '')) return true;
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

    // Build resource requests list
    let resourceData = [];
    let hasIctResource = false;
    const equipmentRequests = req.body.equipmentRequests || {};
    if (equipmentRequests && Object.keys(equipmentRequests).length > 0) {
      const requestedNames = Object.keys(equipmentRequests);
      const validResources = await prisma.resource.findMany({
        where: { name: { in: requestedNames } },
        select: { id: true, name: true, managedBy: true, category: true, rentalFee: true }
      });

      const nameToRes = new Map(validResources.map((r) => [r.name, r]));

      resourceData = requestedNames
        .filter(name => nameToRes.has(name) && Number(equipmentRequests[name]) > 0)
        .map(name => {
          const resObj = nameToRes.get(name);
          if (resObj.managedBy === 'ict' || resObj.category === 'ict') {
            hasIctResource = true;
          }
          return {
            resourceId: resObj.id,
            quantityRequested: Number(equipmentRequests[name]),
            feeSnapshot: resObj.rentalFee || 0,
          };
        });
    }

    // Build workflow stages data
    const stagesData = (workflowStages || []).map((stage) => ({
      stageOrder: stage.stageOrder,
      stageName: stage.stageName,
      roleType: stage.roleType,
      status: stage.status || 'waiting',
    }));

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

    // Create the reservation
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
        workflowStages: { create: stagesData },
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

    // Auto-create initial billing invoice/payment record for guest users upon booking submission
    if (activityType === 'guest' || user.role === 'guest') {
      try {
        let totalFee = 3500; // Base guest venue fee
        const items = [{ name: `${facility.name} Venue Rental`, qty: 1, fee: 3500 }];
        
        if (resourceData.length > 0) {
          const reqResources = await prisma.resource.findMany({
            where: { id: { in: resourceData.map(r => r.resourceId) } }
          });
          const resMap = new Map(reqResources.map(r => [r.id, r]));
          for (const rd of resourceData) {
            const resObj = resMap.get(rd.resourceId);
            const fee = resObj?.rentalFee || 50;
            items.push({ name: resObj?.name || 'Resource', qty: rd.quantityRequested, fee });
            totalFee += (fee * rd.quantityRequested);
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
    const { id, purpose, timeStart, timeEnd, expectedAttendees, personnelNeeded } = req.body;
    if (!id) return res.status(400).json({ error: 'Reservation ID required' });

    const reservation = await prisma.reservation.findUnique({
      where: { id },
      include: { workflowStages: true }
    });
    if (!reservation) return res.status(404).json({ error: 'Reservation not found' });
    if (reservation.status !== 'pending') {
      return res.status(400).json({ error: 'Only pending reservations can be edited' });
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

// DELETE /api/bookings - Cancel/delete a pending reservation
app.delete('/api/bookings', async (req, res) => {
  try {
    const { id } = req.body;
    if (!id) return res.status(400).json({ error: 'Reservation ID required' });

    const reservation = await prisma.reservation.findUnique({ where: { id } });
    if (!reservation) return res.status(404).json({ error: 'Reservation not found' });

    // Cascade delete related records first
    await prisma.workflowStage.deleteMany({ where: { reservationId: id } });
    await prisma.notification.deleteMany({ where: { reservationId: id } });
    await prisma.reservationPersonnel.deleteMany({ where: { reservationId: id } });
    await prisma.resourceRequest.deleteMany({ where: { reservationId: id } });
    await prisma.payment.deleteMany({ where: { reservationId: id } });
    await prisma.reservation.delete({ where: { id } });

    res.json({ success: true, message: 'Reservation cancelled' });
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

    const stage = await prisma.workflowStage.findUnique({
      where: { id: stageId },
      include: {
        reservation: {
          include: {
            user: true,
            facility: true,
            workflowStages: { orderBy: { stageOrder: 'asc' } },
            resourceRequests: true,
          },
        },
      },
    });

    if (!stage) {
      return res.status(404).json({ error: 'Workflow stage not found' });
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

    if (action === 'approve') {
      await prisma.workflowStage.update({
        where: { id: stageId },
        data: { status: 'approved', comments, approvedAt: new Date() },
      });

      // Check if there are any remaining 'pending' stages
      const remainingPending = allStages.filter(
        (s) => s.id !== stageId && s.status === 'pending'
      );

      if (remainingPending.length === 0) {
        // All parallel pending stages are approved. Find the next 'waiting' stage.
        const nextStage = allStages.find((s) => s.status === 'waiting');

        if (nextStage) {
          await prisma.workflowStage.update({
            where: { id: nextStage.id },
            data: { status: 'pending' },
          });

          // Notify the next approver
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

          // Notify requester of progress
          await prisma.notification.create({
            data: {
              type: 'approval',
              title: `Approvals Progressing`,
              message: `Your reservation for "${reservation.facility.name}" has been approved by ${stage.stageName}. Now pending: ${nextStage.stageName}.`,
              userId: reservation.userId,
              reservationId: reservation.id,
            },
          });
        } else {
          // Final stage - fully approved
          await prisma.reservation.update({
            where: { id: reservation.id },
            data: { status: 'approved' },
          });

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
            // Find staff whose subtype matches the requested roles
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
        }
      } else {
        // There are still pending parallel stages, so just notify the requester of this stage's approval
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
    const resources = await prisma.resource.findMany({ orderBy: { name: 'asc' } });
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
        available: goodQuantity + fairQuantity,
      };
    }));
  } catch (error) { res.status(500).json({ error: 'Failed to fetch resources' }); }
});

app.get('/api/equipment-requests', async (req, res) => {
  try {
    const reqs = await prisma.resourceRequest.findMany({
      include: {
        resource: true,
        reservation: {
          include: { user: true, facility: true }
        }
      }
    });
    const mappedReqs = reqs.map(r => ({ ...r, equipment: r.resource }));
    res.json(mappedReqs);
  } catch (error) { res.status(500).json({ error: 'Failed to fetch resource requests' }); }
});

app.patch('/api/equipment-requests', async (req, res) => {
  try {
    const { id, status } = req.body;
    if (!id) return res.status(400).json({ error: 'id is required' });
    const updated = await prisma.resourceRequest.update({
      where: { id },
      data: { status, updatedAt: new Date() }
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update resource request', details: String(error) });
  }
});

app.get('/api/inventory/availability', async (req, res) => {
  const { startDate, endDate } = req.query;
  if (!startDate || !endDate) return res.status(400).json({ error: 'Missing dates' });

  try {
    const start = new Date(startDate);
    const end = new Date(endDate);
    const allResources = await prisma.resource.findMany();
    const overlappingRequests = await prisma.resourceRequest.findMany({
      where: {
        status: { in: ['pending', 'approved'] },
        reservation: {
          status: { in: ['pending', 'approved', 'confirmed'] },
          timeStart: { lte: end },
          timeEnd: { gte: start },
        }
      },
      select: { resourceId: true, quantityRequested: true }
    });

    const inUseCounts = {};
    for (const req of overlappingRequests) {
      if (!inUseCounts[req.resourceId]) inUseCounts[req.resourceId] = 0;
      inUseCounts[req.resourceId] += req.quantityRequested;
    }

    const availabilityMap = {};
    for (const res of allResources) {
      const hasBreakdown = res.goodQuantity + res.fairQuantity +
        res.underRepairQuantity + res.damagedQuantity + res.unrepairableQuantity > 0;
      const usableQuantity = hasBreakdown
        ? res.goodQuantity + res.fairQuantity
        : Math.max(0, res.quantity - res.underRepairQuantity -
          res.damagedQuantity - res.unrepairableQuantity);
      availabilityMap[res.name] = Math.max(0, usableQuantity - (inUseCounts[res.id] || 0));
    }
    res.json({ availability: availabilityMap });
  } catch (error) { res.status(500).json({ error: 'Failed to fetch availability' }); }
});

app.post('/api/resources', async (req, res) => {
  try {
    const {
      name, category, quantity, condition, location, notes,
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

// POST /api/payments — Create payment record (GBMO triggers for approved guest reservations)
app.post('/api/payments', async (req, res) => {
  try {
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
      include: { user: true, facility: true }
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
app.patch('/api/payments', async (req, res) => {
  try {
    const { id, orNumber, amountPaid, paymentDate, receiptPhotoUrl, paymentStatus, performedBy } = req.body;
    if (!id) return res.status(400).json({ error: 'Payment ID required' });
    const data = {};
    if (orNumber !== undefined) data.orNumber = orNumber;
    if (amountPaid !== undefined) data.amountPaid = parseFloat(amountPaid);
    if (paymentDate) data.paymentDate = new Date(paymentDate);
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
        const stage6 = stages.find(s => s.roleType === 'accountant-revalidation');

        if (stage5 && stage5.status === 'pending') {
          await prisma.workflowStage.update({
            where: { id: stage5.id },
            data: { status: 'approved', comments: 'Receipt submitted by client.', approvedAt: new Date() }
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

// POST /api/payments/verify — GBMO verifies or rejects (SRS 3.1.5–3.1.6)
app.post('/api/payments/verify', async (req, res) => {
  try {
    const { id, action, rejectionReason, verifiedBy, performedBy } = req.body;
    if (!id || !action) return res.status(400).json({ error: 'id and action required' });

    const payment = await prisma.payment.findUnique({
      where: { id },
      include: {
        reservation: {
          include: { user: true, facility: true }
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

    // SRS 3.1.6: Change reservation status from 'approved' → 'confirmed' when verified
    if (action === 'verified') {
      await prisma.reservation.update({
        where: { id: payment.reservationId },
        data: { status: 'confirmed' },
      });
    }

    // SRS 4.1.3: Notify client of verification result
    const notifMessage = action === 'verified'
      ? `Your payment for "${payment.reservation.facility.name}" has been verified by ${verifiedBy}. Your reservation is now CONFIRMED. 🎉`
      : `Your payment proof for "${payment.reservation.facility.name}" was rejected. Reason: ${rejectionReason}. Please resubmit.`;

    await prisma.notification.create({
      data: {
        type: 'payment',
        title: action === 'verified' ? 'Payment Verified — Booking Confirmed!' : 'Payment Rejected — Action Required',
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

// ============================================================
// EQUIPMENT REQUESTS ROUTES (SRS Key Feature 1 & 2)
// ============================================================

// GET /api/equipment-requests — Staff dashboard view
app.get('/api/equipment-requests', async (req, res) => {
  try {
    const reqs = await prisma.equipmentRequest.findMany({
      include: {
        equipment: true,
        reservation: {
          include: {
            facility: { select: { name: true } },
            user: { select: { name: true, email: true } },
          },
        },
      },
      orderBy: { reservation: { timeStart: 'asc' } },
    });
    res.json(reqs);
  } catch (error) { res.status(500).json({ error: 'Failed to fetch equipment requests' }); }
});

// POST /api/equipment-requests — Create equipment request linked to reservation (SRS 1.1.7)
app.post('/api/equipment-requests', async (req, res) => {
  try {
    const { reservationId, items } = req.body;
    // items: [{ equipmentId, quantityRequested, specialInstructions }]
    if (!reservationId || !items || !Array.isArray(items))
      return res.status(400).json({ error: 'reservationId and items array required' });

    // SRS 1.1.2 + Non-Functional 1: Real-time availability check with concurrency lock
    const reservation = await prisma.reservation.findUnique({
      where: { id: reservationId },
      select: { timeStart: true, timeEnd: true },
    });
    if (!reservation) return res.status(404).json({ error: 'Reservation not found' });

    const created = [];
    for (const item of items) {
      const { equipmentId, quantityRequested, specialInstructions } = item;

      // SRS 1.1.2: Cross-reference requested date/time against approved reservations
      const conflicting = await prisma.equipmentRequest.findMany({
        where: {
          equipmentId,
          status: { notIn: ['returned_good', 'returned_damaged'] },
          reservation: {
            status: { in: ['approved', 'confirmed'] },
            AND: [
              { timeStart: { lt: reservation.timeEnd } },
              { timeEnd: { gt: reservation.timeStart } },
            ],
          },
        },
        select: { quantityRequested: true },
      });
      const alreadyReserved = conflicting.reduce((s, r) => s + r.quantityRequested, 0);
      const eq = await prisma.equipment.findUnique({ where: { id: equipmentId } });
      if (!eq) continue;

      const effectiveAvailable = eq.quantity - alreadyReserved;

      // SRS 1.1.3: Disable if out of stock; SRS 1.1.5: Block if exceeds available
      if (effectiveAvailable <= 0) {
        return res.status(409).json({ error: `"${eq.name}" is fully booked for this time slot. (SRS 1.1.3)` });
      }
      if (quantityRequested > effectiveAvailable) {
        return res.status(409).json({
          error: `Only ${effectiveAvailable} ${eq.name}(s) available for this time slot. You requested ${quantityRequested}. (SRS 1.1.5)`
        });
      }

      const req = await prisma.equipmentRequest.create({
        data: { reservationId, equipmentId, quantityRequested: parseInt(quantityRequested), specialInstructions },
        include: { equipment: true },
      });
      created.push(req);
    }
    res.status(201).json(created);
  } catch (error) {
    console.error('POST /api/equipment-requests error:', error);
    res.status(500).json({ error: 'Failed to create equipment requests' });
  }
});

// PATCH /api/equipment-requests — Update status, staff note, return status (SRS 2.1.2–2.1.6)
app.patch('/api/equipment-requests', async (req, res) => {
  try {
    const { id, status, staffNote, preparedBy, notifyClient, performedBy, quantityApproved } = req.body;
    if (!id) return res.status(400).json({ error: 'ID required' });

    const data = {};
    if (status) data.status = status;
    if (staffNote !== undefined) data.staffNote = staffNote;
    if (preparedBy) data.preparedBy = preparedBy;  // SRS 2.1.6: audit who prepared
    if (quantityApproved !== undefined) data.quantityApproved = quantityApproved;
    if (status === 'returned_good' || status === 'returned_damaged') data.returnedAt = new Date();

    const updated = await prisma.equipmentRequest.update({
      where: { id },
      data,
      include: {
        equipment: true,
        reservation: { include: { user: true, facility: true } },
      },
    });

    // SRS 2.1.4: If staff adds a note, notify the client
    if (notifyClient && staffNote) {
      await prisma.notification.create({
        data: {
          type: 'equipment',
          title: 'Equipment Update from GBMO',
          message: `Staff note for your "${updated.equipment.name}" request: "${staffNote}"`,
          userId: updated.reservation.userId,
          reservationId: updated.reservationId,
        },
      });
    }

    // SRS 2.1.5: If returned damaged, reduce inventory count
    if (status === 'returned_damaged') {
      const eq = await prisma.equipment.findUnique({ where: { id: updated.equipmentId } });
      if (eq) {
        await prisma.equipment.update({
          where: { id: updated.equipmentId },
          data: { quantity: Math.max(0, eq.quantity - updated.quantityRequested) },
        });
      }
    }

    // SRS Non-Functional 6: Audit log for every status change
    if (performedBy) {
      const performer = await prisma.user.findUnique({ where: { email: performedBy } });
      if (performer) {
        await prisma.auditLog.create({
          data: {
            action: `EQUIPMENT_${(status || 'NOTE_ADDED').toUpperCase().replace(/-/g, '_')}`,
            entityType: 'EquipmentRequest',
            entityId: id,
            newValue: JSON.stringify({ status, staffNote, preparedBy }),
            performedBy,
            userId: performer.id,
          },
        });
      }
    }
    res.json(updated);
  } catch (error) { res.status(500).json({ error: 'Failed to update equipment request' }); }
});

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

app.post('/api/users', async (req, res) => {
  try {
    const { name, email, role, subtype, department, password } = req.body;
    if (!name || !email || !role || !password)
      return res.status(400).json({ error: 'name, email, role, and password are required' });
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { name, email, role, subtype: subtype || null, department, passwordHash },
      select: { id: true, name: true, email: true, role: true, subtype: true, department: true, createdAt: true },
    });
    res.status(201).json(user);
  } catch (error) {
    if (error?.code === 'P2002') return res.status(409).json({ error: 'Email already in use' });
    res.status(500).json({ error: 'Failed to create user' });
  }
});

app.patch('/api/users', async (req, res) => {
  try {
    const { id, name, email, role, subtype, department, password } = req.body;
    if (!id) return res.status(400).json({ error: 'User ID required' });
    const updateData = {};
    if (name) updateData.name = name;
    if (email) updateData.email = email;
    if (role) updateData.role = role;
    if (subtype !== undefined) updateData.subtype = subtype || null;
    if (department !== undefined) updateData.department = department;
    if (password) updateData.passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.update({
      where: { id },
      data: updateData,
      select: { id: true, name: true, email: true, role: true, subtype: true, department: true, createdAt: true },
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
    return prisma.user.findMany({ where: { role: 'admin', subtype: { in: ['gbmo', 'sports_development_office'] } } });
  }
  if (name.includes('gbmo') || name.includes('final') || name.includes('administrator') || roleType === 'final-admin') {
    return prisma.user.findMany({ where: { role: 'admin', subtype: 'gbmo' } });
  }
  if (name.includes('accountant') || name.includes('cfo') || roleType === 'accountant' || roleType === 'accountant-revalidation') {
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
});
