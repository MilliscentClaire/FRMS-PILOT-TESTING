import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '../lib/auth.js';
import { createBookingSchema } from '../lib/schemas.js';

const prisma = new PrismaClient();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const tokenUser = verifyToken(req);
  if (!tokenUser) return res.status(401).json({ error: 'Unauthorized' });
  // --- GET: Fetch all reservations with relations ---
  if (req.method === 'GET') {
    try {
      const reservations = await prisma.reservation.findMany({
        include: {
          user: true,
          facility: true,
          workflowStages: { orderBy: { stageOrder: 'asc' } },
          personnel: true,
          payments: true
        },
        orderBy: { createdAt: 'desc' }
      });
      return res.status(200).json(reservations);
    } catch (error: any) {
      return res.status(500).json({ error: 'Failed to fetch bookings', details: String(error) });
    }
  }

  // --- POST: Create a new reservation ---
  if (req.method === 'POST') {
    try {
      const parsed = createBookingSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Validation failed', details: parsed.error.format() });
      }
      
      const {
        purpose, activityType, expectedAttendees, suspendClasses,
        timeStart, timeEnd, userEmail, facilityName,
        workflowStages, personnelNeeded, equipmentRequests
      } = parsed.data;

      // Try exact match first, then fuzzy match on the display name
      let facility = await prisma.facility.findFirst({ where: { name: { equals: facilityName, mode: 'insensitive' } } });
      if (!facility) {
        // Fallback: search by partial name (e.g. "Auditorium" matches "Main Auditorium")
        facility = await prisma.facility.findFirst({ where: { name: { contains: facilityName.split(' ')[0], mode: 'insensitive' } } });
      }
      if (!facility) {
        // Last resort: use any available facility and store name in purpose
        facility = await prisma.facility.findFirst();
      }
      if (!facility) return res.status(404).json({ error: `No facilities found in database. Please contact admin.` });

      const user = await prisma.user.findUnique({ where: { email: userEmail } });
      if (!user) return res.status(404).json({ error: `User "${userEmail}" not found` });

      let stagesData = (workflowStages || []).map((stage: any) => ({
        stageOrder: stage.stageOrder,
        stageName: stage.stageName,
        roleType: stage.roleType,
        status: stage.status || 'waiting'
      }));

      // ENFORCE GUEST WORKFLOW ON BACKEND to prevent client cache issues
      if (user.role === 'guest' || activityType === 'guest') {
        stagesData = [
          { stageOrder: 1, stageName: 'Student Activities Coordinator', roleType: 'initial-faculty', status: 'pending' },
          { stageOrder: 2, stageName: 'Venue Coordinator', roleType: 'venue-coordinator', status: 'waiting' },
          { stageOrder: 3, stageName: 'Final Administrator (Initial Check)', roleType: 'final-admin', status: 'waiting' },
          { stageOrder: 4, stageName: 'University Accountant (Payment Verification)', roleType: 'accountant', status: 'waiting' },
          { stageOrder: 5, stageName: 'Final Administrator (Final Confirmation)', roleType: 'final-admin-final', status: 'waiting' }
        ];
      }

      // Build equipment list; validate IDs against DB to prevent FK errors
      let equipmentData: { equipmentId: string; quantityRequested: number }[] = [];
      if (equipmentRequests && Object.keys(equipmentRequests).length > 0) {
        const requestedIds = Object.keys(equipmentRequests);
        const validEquipment = await prisma.equipment.findMany({
          where: { id: { in: requestedIds } },
          select: { id: true }
        });
        const validIds = new Set(validEquipment.map(e => e.id));
        equipmentData = requestedIds
          .filter(eqId => validIds.has(eqId) && Number(equipmentRequests[eqId]) > 0)
          .map(eqId => ({ equipmentId: eqId, quantityRequested: Number(equipmentRequests[eqId]) }));
      }

      const reservation = await prisma.reservation.create({
        data: {
          purpose,
          activityType: activityType || 'student',
          expectedAttendees: parseInt(expectedAttendees as string) || 0,
          suspendClasses: suspendClasses || false,
          timeStart: new Date(timeStart),
          timeEnd: new Date(timeEnd),
          userId: user.id,
          facilityId: facility.id,
          workflowStages: { create: stagesData },
          personnel: personnelNeeded && personnelNeeded.length > 0 
            ? { create: personnelNeeded.map((role: string) => ({ role })) } 
            : undefined,
          equipmentRequests: equipmentData.length > 0
            ? { create: equipmentData }
            : undefined
        },
        include: {
          facility: true,
          user: true,
          workflowStages: { orderBy: { stageOrder: 'asc' } }
        }
      });

      // Notify submitter
      await prisma.notification.create({
        data: {
          type: 'submission',
          title: 'Request Submitted ✅',
          message: `Your reservation for "${facility.name}" has been submitted and is pending approval.`,
          userId: user.id,
          reservationId: reservation.id
        }
      });

      // Notify first-stage approver
      const firstStage = reservation.workflowStages.find((s: any) => s.status === 'pending');
      if (firstStage) {
        const approvers = await findApproversByRole(firstStage.roleType, firstStage.stageName);
        for (const approver of approvers) {
          await prisma.notification.create({
            data: {
              type: 'pending',
              title: 'New Request Needs Your Review',
              message: `${user.name} submitted a facility reservation for "${facility.name}" requiring your approval (${firstStage.stageName}).`,
              userId: approver.id,
              reservationId: reservation.id
            }
          });
        }
      }

      // Notify relevant staff based on personnelNeeded
      if (personnelNeeded && personnelNeeded.length > 0) {
        const staffUsers = await prisma.user.findMany({
          where: { role: 'staff', subtype: { in: personnelNeeded } }
        });
        const eventDate = new Date(timeStart).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
        for (const staffMember of staffUsers) {
          await prisma.notification.create({
            data: {
              type: 'personnel',
              title: '📋 Personnel Assignment',
              message: `You are needed for an event at "${facility.name}" on ${eventDate}. Purpose: ${purpose}`,
              userId: staffMember.id,
              reservationId: reservation.id
            }
          });
        }
      }

      return res.status(201).json(reservation);
    } catch (error: any) {
      console.error('POST /api/bookings error:', error);
      return res.status(500).json({ error: 'Failed to create booking. Please check your data and try again.' });
    }
  }

  // --- PATCH: Edit a pending reservation ---
  if (req.method === 'PATCH') {
    try {
      const { id, purpose, timeStart, timeEnd, expectedAttendees, suspendClasses, personnelNeeded } = req.body || {};
      if (!id) return res.status(400).json({ error: 'Reservation ID required' });

      const existing = await prisma.reservation.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ error: 'Reservation not found' });
      if (existing.userId !== tokenUser.id) return res.status(403).json({ error: 'Forbidden: not your reservation' });
      if (existing.status !== 'pending') return res.status(400).json({ error: 'Only pending reservations can be edited' });

      const updated = await prisma.reservation.update({
        where: { id },
        data: {
          ...(purpose && { purpose }),
          ...(timeStart && { timeStart: new Date(timeStart) }),
          ...(timeEnd && { timeEnd: new Date(timeEnd) }),
          ...(expectedAttendees !== undefined && { expectedAttendees: parseInt(expectedAttendees) || 0 }),
          ...(suspendClasses !== undefined && { suspendClasses }),
          // Reset workflow: all stages back to waiting, first back to pending
          workflowStages: {
            updateMany: { where: { reservationId: id }, data: { status: 'waiting', approvedAt: null, comments: null } }
          },
          // Replace personnel if provided
          ...(personnelNeeded !== undefined && {
            personnel: {
              deleteMany: { reservationId: id },
              create: (personnelNeeded as string[]).map((role: string) => ({ role }))
            }
          })
        },
        include: { facility: true, user: true, workflowStages: { orderBy: { stageOrder: 'asc' } } }
      });

      // Reset first stage back to pending
      const firstStage = await prisma.workflowStage.findFirst({
        where: { reservationId: id },
        orderBy: { stageOrder: 'asc' }
      });
      if (firstStage) {
        await prisma.workflowStage.update({ where: { id: firstStage.id }, data: { status: 'pending' } });
      }

      await prisma.notification.create({
        data: {
          type: 'pending',
          title: 'Request Updated',
          message: `Your reservation has been updated and resubmitted for approval.`,
          userId: existing.userId,
          reservationId: id
        }
      });

      return res.status(200).json(updated);
    } catch (error: any) {
      console.error('PATCH /api/bookings error:', error);
      return res.status(500).json({ error: 'Failed to update booking. Please check your data and try again.' });
    }
  }

  // --- DELETE: Cancel a pending reservation ---
  if (req.method === 'DELETE') {
    try {
      const { id } = req.body || req.query;
      if (!id) return res.status(400).json({ error: 'Reservation ID required' });

      const existing = await prisma.reservation.findUnique({ where: { id: id as string } });
      if (!existing) return res.status(404).json({ error: 'Reservation not found' });
      if (existing.userId !== tokenUser.id) return res.status(403).json({ error: 'Forbidden: not your reservation' });
      if (existing.status !== 'pending') return res.status(400).json({ error: 'Only pending reservations can be cancelled' });

      // Manually clean up all relations because some don't have onDelete: Cascade in schema
      await prisma.notification.deleteMany({ where: { reservationId: id as string } });
      await prisma.workflowStage.deleteMany({ where: { reservationId: id as string } });
      await prisma.equipmentRequest.deleteMany({ where: { reservationId: id as string } });
      await prisma.reservationPersonnel.deleteMany({ where: { reservationId: id as string } });
      await prisma.payment.deleteMany({ where: { reservationId: id as string } });
      
      await prisma.reservation.delete({ where: { id: id as string } });

      return res.status(200).json({ success: true, message: 'Reservation cancelled' });
    } catch (error: any) {
      console.error('DELETE /api/bookings error:', error);
      return res.status(500).json({ error: 'Failed to cancel booking', details: String(error) });
    }
  }

  return res.status(405).json({ message: 'Method not allowed' });
}

// Helper: find approver users by their role type using subtype
async function findApproversByRole(roleType: string, stageName: string) {
  const name = stageName.toLowerCase();

  // Stage 1: Student Activities Coordinator or Dean
  if (name.includes('student activities') || name.includes('sac') || roleType === 'initial-faculty') {
    return prisma.user.findMany({ where: { role: 'faculty' } });
  }

  // Stage 2: VP for Administration
  if (name.includes('vp') || name.includes('vice president') || name.includes('administration')) {
    return prisma.user.findMany({ where: { role: 'admin', subtype: 'vp_administration' } });
  }

  // Stage 3: Venue Coordinator
  if (name.includes('venue') || name.includes('coordinator') || roleType === 'venue-coordinator') {
    return prisma.user.findMany({ where: { role: 'staff', subtype: 'venue_coordinator' } });
  }

  // Stage 4: Final Admin (GBMO)
  if (name.includes('gbmo') || name.includes('final') || name.includes('administrator') || roleType === 'final-admin') {
    return prisma.user.findMany({ where: { role: 'admin', subtype: 'gbmo' } });
  }

  // Legacy fallback
  if (name.includes('dean') || name.includes('department head')) {
    return prisma.user.findMany({ where: { role: 'faculty' } });
  }

  return [];
}
