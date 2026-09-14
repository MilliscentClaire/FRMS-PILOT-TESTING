// ============================================================
// F.R.E.A.S. Backend API Server
// Express.js + Prisma ORM + PostgreSQL (Neon)
// ============================================================

import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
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
app.use(express.json());

// Serve the built React frontend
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

// POST /api/auth/login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password, endorsementCode, role } = req.body;
    let user = null;

    if (endorsementCode) {
      user = await prisma.user.findFirst({
        where: { temporaryCode: endorsementCode }
      });
      if (!user) {
        return res.status(401).json({ error: 'Invalid endorsement code' });
      }
      if (user.codeExpiresAt && new Date(user.codeExpiresAt) < new Date()) {
        return res.status(401).json({ error: 'Endorsement code has expired' });
      }
    } else {
      user = await prisma.user.findUnique({ where: { email } });
      if (!user) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }
      if (role && user.role !== role) {
        return res.status(401).json({ error: 'Invalid role selected for this account' });
      }
      const validPassword = await bcrypt.compare(password, user.passwordHash);
      if (!validPassword) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }
    }

    const token = jwt.sign(
      { userId: user.id, role: user.role, subtype: user.subtype, email: user.email },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        subtype: user.subtype,
        department: user.department,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/login (alternative short path)
app.post('/api/login', async (req, res) => {
  try {
    const { email, password, endorsementCode, role } = req.body;
    let user = null;

    if (endorsementCode) {
      user = await prisma.user.findFirst({
        where: { temporaryCode: endorsementCode }
      });
      if (!user) {
        return res.status(401).json({ error: 'Invalid endorsement code' });
      }
      if (user.codeExpiresAt && new Date(user.codeExpiresAt) < new Date()) {
        return res.status(401).json({ error: 'Endorsement code has expired' });
      }
    } else {
      user = await prisma.user.findUnique({ where: { email } });
      if (!user) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }
      const validPassword = await bcrypt.compare(password, user.passwordHash);
      if (!validPassword) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }
      if (role && user.role !== role) {
        return res.status(401).json({ error: 'Invalid role selected for this account' });
      }
      if (!user.isVerified && user.role !== 'guest') {
        return res.status(403).json({ error: 'Account pending Admin approval. Please contact the GBMO.' });
      }
    }

    // Sign JWT — same shape as api/login.ts (Vercel)
    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        role: user.role,
        subtype: user.subtype,   // ← critical for role-based UI
        name: user.name,
        department: user.department,
      },
      JWT_SECRET,
      { expiresIn: '8h' }
    );

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        subtype: user.subtype,        // ← was MISSING — this caused the "Support Staff" bug
        department: user.department,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});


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
// ENDORSEMENTS API
// ============================================================
app.get('/api/endorsements', authenticateToken, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { email: req.user.email } });
    if (!user || user.role !== 'faculty') return res.status(403).json({ error: 'Forbidden' });

    const endorsements = await prisma.user.findMany({
      where: {
        endorsedByFacultyId: user.id,
        temporaryCode: { not: null },
      },
      select: { id: true, name: true, temporaryCode: true, codeExpiresAt: true },
      orderBy: { createdAt: 'desc' }
    });
    res.json(endorsements);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch endorsements' });
  }
});

app.post('/api/endorsements', authenticateToken, async (req, res) => {
  try {
    const { studentName } = req.body;
    if (!studentName) return res.status(400).json({ error: 'Student name required' });

    const user = await prisma.user.findUnique({ where: { email: req.user.email } });
    if (!user || user.role !== 'faculty') return res.status(403).json({ error: 'Forbidden' });

    // Generate a random 6-character code
    const temporaryCode = Math.random().toString(36).substring(2, 8).toUpperCase();
    
    // Valid for 24 hours
    const codeExpiresAt = new Date();
    codeExpiresAt.setHours(codeExpiresAt.getHours() + 24);

    const newUser = await prisma.user.create({
      data: {
        name: studentName,
        email: `temp_${temporaryCode}@freas.tmp`,
        passwordHash: 'temp', // Not used for login
        role: 'student',
        subtype: 'college', // Default
        temporaryCode,
        codeExpiresAt,
        endorsedByFacultyId: user.id,
      }
    });

    res.json({ success: true, temporaryCode });
  } catch (error) {
    console.error('Error creating endorsement:', error);
    res.status(500).json({ error: 'Failed to create endorsement code' });
  }
});

// ============================================================
// GET /api/facilities/analytics - Facility utilization & booking frequency
// IMPORTANT: must be registered BEFORE GET /api/facilities to avoid route conflict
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

// GET /api/facilities - List all facilities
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
    const { name, type, capacity } = req.body;
    if (!name) return res.status(400).json({ error: 'Facility name is required' });
    const facility = await prisma.facility.create({
      data: { name, type: type || 'events', capacity: Number(capacity) || 0 },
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
    const { id, name, type, capacity, isAvailable } = req.body;
    if (!id) return res.status(400).json({ error: 'Facility ID is required' });

    const updateData = {};
    if (name !== undefined) updateData.name = name;
    if (type !== undefined) updateData.type = type;
    if (capacity !== undefined) updateData.capacity = capacity;
    if (isAvailable !== undefined) updateData.isAvailable = isAvailable;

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
        resourceRequests: { include: { resource: true } },
        personnel: true,
        payments: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    
    // Map backend relations to frontend-expected format
    const mappedReservations = reservations.map(r => ({
      ...r,
      equipmentNeeded: r.resourceRequests.map(rr => `${rr.resource.name}${rr.quantityRequested > 1 ? `: ${rr.quantityRequested}` : ''}`),
      personnelNeeded: r.personnel.map(p => p.role),
    }));
    
    res.json(mappedReservations);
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
      dates,
      dateTimes,
      userEmail,
      facilityName,
      workflowStages,
      adviserName,
      adviserEmail,
      layoutFileUrl,
      layoutDescription,
      agreedToGuidelines,
      programDetails,
      contactPerson,
      contactPhone,
      contactEmail,
      participants,
      requestingOrg,
      requestingDepartment,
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

    // Build resource requests list and find unique managers
    let resourceData = [];
    let uniqueManagers = [];
    let totalResourceFee = 0; // Auto-computed from resource fees
    const equipmentRequests = req.body.equipmentRequests || {};
    if (equipmentRequests && Object.keys(equipmentRequests).length > 0) {
      const requestedNames = Object.keys(equipmentRequests);
      const validResources = await prisma.resource.findMany({
        where: { name: { in: requestedNames } },
        select: { id: true, name: true, managedBy: true, rentalFee: true }
      });
      
      const nameToResource = new Map(validResources.map((r) => [r.name, r]));
      
      resourceData = requestedNames
        .filter(name => nameToResource.has(name) && Number(equipmentRequests[name]) > 0)
        .map(name => {
          const resource = nameToResource.get(name);
          const qty = Number(equipmentRequests[name]);
          const fee = resource.rentalFee || 0;
          totalResourceFee += fee * qty;
          return { 
            resourceId: resource.id, 
            quantityRequested: qty,
            feeSnapshot: fee,
          };
        });
        
      uniqueManagers = [...new Set(validResources.map(r => r.managedBy))];
    }

    // Build workflow stages dynamically (Parallel Routing for Stage 1)
    let stagesData = [];
    
    // Stage 1 (Parallel Approvers) - all start as 'pending'
    stagesData.push({ stageOrder: 1, stageName: 'Safety Officer (Safety Compliance)', roleType: 'safety-officer', status: 'pending' });
    stagesData.push({ stageOrder: 1, stageName: 'Venue Coordinator (GBMO Staff)', roleType: 'venue-coordinator', status: 'pending' });
    
    // Add Dean if not a guest
    if (user.role !== 'guest' && activityType !== 'guest') {
      stagesData.push({ stageOrder: 1, stageName: 'Dean / Department Head', roleType: 'initial-faculty', status: 'pending' });
    }

    // Add Dynamic Resource Managers to Stage 1
    for (const manager of uniqueManagers) {
      if (manager && manager !== 'gbmo') {
        stagesData.push({
          stageOrder: 1,
          stageName: `${manager.toUpperCase()} Coordinator`,
          roleType: `resource-${manager}`,
          status: 'pending'
        });
      }
    }

    // Stage 2: Grounds and Buildings Superintendent (final-admin) - starts as 'waiting'
    stagesData.push({ stageOrder: 2, stageName: 'Grounds and Buildings Superintendent', roleType: 'final-admin', status: 'waiting' });
    
    // Stage 3+: Financial Officer and VP Admin
    if (user.role === 'guest' || activityType === 'guest') {
      // Accountant verifies receipt in parallel with GBMO (Stage 2)
      stagesData.push({ stageOrder: 2, stageName: 'Chief Financial Officer (Payment Verification)', roleType: 'accountant', status: 'waiting' });
      stagesData.push({ stageOrder: 3, stageName: 'VP for Administration & Auxiliary Services', roleType: 'vp-admin', status: 'waiting' });
    } else if (req.body.isFundraising === true) {
      stagesData.push({ stageOrder: 3, stageName: 'Chief Financial Officer (Payment Verification)', roleType: 'accountant', status: 'waiting' });
      stagesData.push({ stageOrder: 4, stageName: 'VP for Administration & Auxiliary Services', roleType: 'vp-admin', status: 'waiting' });
    } else {
      stagesData.push({ stageOrder: 3, stageName: 'VP for Administration & Auxiliary Services', roleType: 'vp-admin', status: 'waiting' });
    }

    // Build personnel data
    const personnelNeeded = req.body.personnelNeeded || [];
    const personnelData = personnelNeeded.map((role) => ({
      role: role
    }));

    // Create the reservation
    const reservation = await prisma.reservation.create({
      data: {
        purpose,
        programDetails: programDetails || null,
        activityType: activityType || 'student',
        expectedAttendees: parseInt(expectedAttendees) || 0,
        suspendClasses: suspendClasses || false,
        timeStart: new Date(timeStart),
        timeEnd: new Date(timeEnd),
        dates: dates || null,
        dateTimes: dateTimes || null,
        adviserName: adviserName || null,
        adviserEmail: adviserEmail || null,
        adviserStatus: adviserName ? 'pending' : 'not_required',
        layoutFileUrl: layoutFileUrl || null,
        layoutDescription: layoutDescription || null,
        agreedToGuidelines: agreedToGuidelines || false,
        requestingOrg: requestingOrg || null,
        requestingDepartment: requestingDepartment || null,
        contactPerson: contactPerson || null,
        contactPhone: contactPhone || null,
        contactEmail: contactEmail || null,
        participants: participants || null,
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

    // Create notification for the submitter
    await prisma.notification.create({
      data: {
        type: 'submission',
        title: 'Request Submitted',
        message: `Your reservation for "${facility.name}" has been submitted and is pending approval.`,
        userId: user.id,
        reservationId: reservation.id,
      },
    });

    // Notify all first stage approvers (Parallel Routing)
    const firstStages = reservation.workflowStages.filter((s) => s.status === 'pending');
    for (const firstStage of firstStages) {
      const approverUsers = await findApproversByStage(firstStage);
      for (const approver of approverUsers) {
        await prisma.notification.create({
          data: {
            type: 'pending',
            title: 'New Request Needs Review',
            message: `A new reservation for "${facility.name}" by ${user.name} requires your approval (Stage: ${firstStage.stageName}).`,
            userId: approver.id,
            reservationId: reservation.id,
          },
        });
      }
    }

    res.status(201).json(reservation);

    // Auto-create Payment record for Guest bookings with computed amount due
    const isGuest = user.role === 'guest' || activityType === 'guest';
    if (isGuest && totalResourceFee > 0) {
      const paymentDeadline = new Date();
      paymentDeadline.setDate(paymentDeadline.getDate() + 7); // 7-day payment window
      await prisma.payment.create({
        data: {
          reservationId: reservation.id,
          amountDue: totalResourceFee,
          paymentStatus: 'unpaid',
          paymentDeadline,
          notes: JSON.stringify(
            resourceData.map((r, i) => ({ 
              name: Object.keys(req.body.equipmentRequests || {})[i], 
              qty: r.quantityRequested, 
              fee: r.feeSnapshot 
            }))
          ),
        },
      });
    }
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

    // VP Lock Guard: Prevent VP from approving if Stage 6 (Re-Validation) is not yet approved
    if (stage.roleType === 'vp-admin' && action === 'approve') {
      const revalidationStage = allStages.find(s => s.roleType === 'accountant-revalidation');
      if (revalidationStage && revalidationStage.status !== 'approved') {
        return res.status(403).json({ 
          error: 'Action Blocked', 
          details: 'The VP cannot issue final approval until the Financial Officer completes receipt re-validation (Stage 6).' 
        });
      }
    }

    if (action === 'approve') {
      await prisma.workflowStage.update({
        where: { id: stageId },
        data: { status: 'approved', comments, approvedAt: new Date() },
      });

      // Check if there are any other stages in the same stageOrder that are not yet approved
      const remainingInCurrentTier = allStages.filter(
        (s) => s.stageOrder === stage.stageOrder && s.id !== stageId && s.status !== 'approved'
      );

      if (remainingInCurrentTier.length === 0) {
        // All stages in this tier are approved. Advance to next tier.
        const nextStageOrder = stage.stageOrder + 1;
        const nextStages = allStages.filter((s) => s.stageOrder === nextStageOrder);

        if (nextStages.length > 0) {
          await prisma.workflowStage.updateMany({
            where: { id: { in: nextStages.map(s => s.id) } },
            data: { status: 'pending' },
          });

          // Notify the next approvers
          for (const nextStage of nextStages) {
            const nextApprovers = await findApproversByStage(nextStage);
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
              title: `Stage ${stage.stageOrder} Fully Approved`,
              message: `Your reservation for "${reservation.facility.name}" has cleared Stage ${stage.stageOrder}. Now pending next stage.`,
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

          // Notify requester of final approval
          await prisma.notification.create({
            data: {
              type: 'approval',
              title: 'Reservation Approved',
              message: `Your reservation for "${reservation.facility.name}" has been fully approved!`,
              userId: reservation.userId,
              reservationId: reservation.id,
            },
          });
        }
      } else {
        // Just notify requester that ONE of the parallel approvers has approved
        await prisma.notification.create({
          data: {
            type: 'approval',
            title: `Partial Stage ${stage.stageOrder} Approval`,
            message: `Your reservation for "${reservation.facility.name}" was approved by ${stage.stageName}. Waiting on others in this stage.`,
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
// USER MANAGEMENT ROUTES (Admin only)
// ============================================================

app.get('/api/users', authenticateToken, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });

  try {
    const users = await prisma.user.findMany({
      select: { id: true, name: true, email: true, role: true, department: true, createdAt: true },
      orderBy: { name: 'asc' },
    });
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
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
    res.json(resources);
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
      availabilityMap[res.name] = Math.max(0, res.quantity - (inUseCounts[res.id] || 0));
    }
    res.json({ availability: availabilityMap });
  } catch (error) { res.status(500).json({ error: 'Failed to fetch availability' }); }
});

app.post('/api/resources', async (req, res) => {
  try {
    const { name, category, quantity, available, condition, location, notes, rentalFee, managedBy, minStockAlert } = req.body;
    if (!name || !category) return res.status(400).json({ error: 'Name and category required' });
    const eq = await prisma.resource.create({
      data: { 
        name, 
        category, 
        quantity: quantity || 1, 
        condition: condition || 'good', 
        location, 
        notes,
        rentalFee: parseFloat(rentalFee) || 0,
        managedBy: managedBy || 'gbmo',
        minStockAlert: minStockAlert ? parseInt(minStockAlert) : null,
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
    const { id, ...updates } = req.body;
    if (!id) return res.status(400).json({ error: 'Resource ID required' });
    const eq = await prisma.resource.update({ where: { id }, data: updates });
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
            workflowStages: { orderBy: { stageOrder: 'asc' } },
          },
        },
      },
    });

    // AUTO-ADVANCE WORKFLOW: If guest just submitted their receipt proof,
    // auto-approve Stage 5 (client-receipt-submission) and activate Stage 6 (accountant-revalidation)
    if (data.paymentStatus === 'pending_verification' && payment.reservation) {
      const stages = payment.reservation.workflowStages || [];
      const stage5 = stages.find((s) => s.roleType === 'client-receipt-submission');
      const stage6 = stages.find((s) => s.roleType === 'accountant-revalidation');

      if (stage5 && stage5.status === 'pending') {
        // Mark Stage 5 as approved (system-gated)
        await prisma.workflowStage.update({
          where: { id: stage5.id },
          data: { status: 'approved', comments: 'Receipt submitted by client.', approvedAt: new Date() }
        });
      }
      if (stage6 && stage6.status === 'waiting') {
        // Activate Stage 6 for the accountant
        await prisma.workflowStage.update({
          where: { id: stage6.id },
          data: { status: 'pending' }
        });
        // Notify all accountant staff to re-validate
        const accountants = await prisma.user.findMany({ where: { role: 'staff', subtype: 'accountant' } });
        for (const acc of accountants) {
          await prisma.notification.create({
            data: {
              type: 'pending',
              title: ' Receipt Re-Validation Required',
              message: `The guest for "${payment.reservation.facility?.name}" has submitted their copy of the Official Receipt. Please go to Approval Management to cross-check and validate it against the cashier ledger.`,
              userId: acc.id,
              reservationId: payment.reservationId
            }
          });
        }
      }
    }

    // SRS 4.1.2: Alert GBMO staff when client submits payment proof
    if (paymentStatus === 'pending_verification') {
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

      // AUTO-ADVANCE WORKFLOW: If the accountant verifies the payment,
      // it means Stage 6 (accountant-revalidation) is completed!
      const stages = await prisma.workflowStage.findMany({
        where: { reservationId: payment.reservationId },
        orderBy: { stageOrder: 'asc' }
      });
      
      const stage6 = stages.find((s) => s.roleType === 'accountant-revalidation');
      const stage7 = stages.find((s) => s.roleType === 'vp-admin');

      if (stage6 && stage6.status === 'pending') {
        await prisma.workflowStage.update({
          where: { id: stage6.id },
          data: { status: 'approved', comments: 'Payment verified and confirmed in Payments tab.', approvedAt: new Date() }
        });
      }
      if (stage7 && stage7.status === 'waiting') {
        await prisma.workflowStage.update({
          where: { id: stage7.id },
          data: { status: 'pending' }
        });
        
        // Notify the VP
        const vpUsers = await prisma.user.findMany({ where: { role: 'admin' } }); // Adjust query based on how VP is identified
        for (const vp of vpUsers) {
          if (vp.email === 'admin.vp@unc.edu.ph' || vp.name.includes('VP')) { // fallback check if needed
            await prisma.notification.create({
              data: {
                type: 'pending',
                title: 'Final Confirmation Required',
                message: `The payment for "${payment.reservation.facility.name}" has been verified. Final confirmation is now required.`,
                userId: vp.id,
                reservationId: payment.reservationId
              }
            });
          }
        }
      }
    } else if (action === 'rejected') {
      // If rejected, reset workflow stages back to client submission
      const stages = await prisma.workflowStage.findMany({
        where: { reservationId: payment.reservationId },
        orderBy: { stageOrder: 'asc' }
      });
      
      const stage5 = stages.find((s) => s.roleType === 'client-receipt-submission');
      const stage6 = stages.find((s) => s.roleType === 'accountant-revalidation');

      if (stage5) {
        await prisma.workflowStage.update({
          where: { id: stage5.id },
          data: { status: 'pending', comments: `Receipt rejected: ${rejectionReason}. Please resubmit.` }
        });
      }
      if (stage6) {
        await prisma.workflowStage.update({
          where: { id: stage6.id },
          data: { status: 'waiting', comments: 'Waiting for client to resubmit receipt.' }
        });
      }
    }

    // SRS 4.1.3: Notify client of verification result
    const notifMessage = action === 'verified'
      ? `Your payment for "${payment.reservation.facility.name}" has been verified by ${verifiedBy}. Your reservation is now CONFIRMED. `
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
    const users = await prisma.user.findMany({
      select: {
        id: true, name: true, email: true,
        role: true, subtype: true, department: true, createdAt: true,
        _count: { select: { reservations: true } }
      },
      orderBy: [{ role: 'asc' }, { name: 'asc' }],
    });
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
// HELPER: Find approver users by stage info (subtype-aware)
// ============================================================
async function findApproversByStage(stage) {
  const name = (stage.stageName || '').toLowerCase();
  const roleType = (stage.roleType || '').toLowerCase();

  // Stage 1: Student Activities Coordinator / Dean (faculty)
  if (name.includes('student activities') || name.includes('sac') || name.includes('department head') || name.includes('dean') || roleType === 'initial-faculty') {
    return prisma.user.findMany({ where: { role: 'faculty' } });
  }
  // Safety Officer
  if (roleType === 'safety-officer' || name.includes('safety')) {
    return prisma.user.findMany({ where: { role: 'staff', subtype: 'safety_officer' } });
  }
  // Dynamic Resource Managers (e.g. nstp, ict)
  if (roleType.startsWith('resource-')) {
    const manager = roleType.split('-')[1]; // e.g. 'nstp'
    // Map to specific staff subtypes if needed. For now, assume staff with subtype = manager
    return prisma.user.findMany({ where: { role: 'staff', subtype: manager } });
  }
  // Accountant
  if (roleType === 'accountant' || roleType === 'accountant-revalidation') {
    return prisma.user.findMany({ where: { role: 'staff', subtype: 'accountant' } });
  }
  // Stage 2: VP for Administration
  if (name.includes('vp') || name.includes('vice president') || name.includes('vp for administration') || roleType === 'vp-admin') {
    return prisma.user.findMany({ where: { role: 'admin', subtype: 'vp_administration' } });
  }
  // Stage 3: Venue Coordinator (staff subtype)
  if (name.includes('venue') || name.includes('coordinator') || roleType === 'venue-coordinator') {
    return prisma.user.findMany({ where: { role: 'staff', subtype: 'venue_coordinator' } });
  }
  // Stage 4: Final Admin (GBMO)
  if (name.includes('gbmo') || name.includes('final') || name.includes('administrator') || roleType === 'final-admin') {
    return prisma.user.findMany({ where: { role: 'admin', subtype: 'gbmo' } });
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
  ║   F.R.E.A.S. API Server                          ║
  ║   Running on http://localhost:${PORT}              ║
  ║   Database: PostgreSQL (Neon)                     ║
  ║   Frontend: Serving from /dist                    ║
  ╚═══════════════════════════════════════════════════╝
  `);
});
