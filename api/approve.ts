import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '../lib/auth.js';
import { approveSchema } from '../lib/schemas.js';

const prisma = new PrismaClient();

// POST /api/approve
// Body: { stageId, action: 'approve' | 'reject', comments?, userEmail }
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const tokenUser = verifyToken(req);
  if (!tokenUser) return res.status(401).json({ error: 'Unauthorized' });
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method not allowed' });
  }

  try {
    const parsed = approveSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Validation failed', details: parsed.error.format() });
    }
    const { stageId, action, comments, userEmail } = parsed.data;

    // Get the stage with its reservation
    const stage = await prisma.workflowStage.findUnique({
      where: { id: stageId },
      include: {
        reservation: {
          include: {
            user: true,
            facility: true,
            workflowStages: { orderBy: { stageOrder: 'asc' } },
            equipmentRequests: true
          }
        }
      }
    });

    if (!stage) {
      return res.status(404).json({ error: 'Workflow stage not found' });
    }

    // Only allow action on "pending" stages
    if (stage.status !== 'pending') {
      return res.status(400).json({ error: `This stage is currently "${stage.status}" and cannot be acted upon. Only "pending" stages can be approved or rejected.` });
    }

    const reservation = stage.reservation;
    const allStages = reservation.workflowStages;

    if (action === 'approve') {
      // Mark this stage as approved
      await prisma.workflowStage.update({
        where: { id: stageId },
        data: { status: 'approved', comments, approvedAt: new Date() }
      });

      // Find the next stage (next stageOrder)
      const nextStage = allStages.find((s: any) => s.stageOrder === stage.stageOrder + 1);

      if (nextStage) {
        // Activate the next stage
        await prisma.workflowStage.update({
          where: { id: nextStage.id },
          data: { status: 'pending' }
        });

        // Notify the next approver
        const nextApprovers = await findApproversByStage(nextStage);
        for (const approver of nextApprovers) {
          await prisma.notification.create({
            data: {
              type: 'pending',
              title: 'Request Ready for Your Review',
              message: `A reservation for "${reservation.facility.name}" by ${reservation.user.name} has passed Stage ${stage.stageOrder} and now needs your approval (Stage ${nextStage.stageOrder}: ${nextStage.stageName}).`,
              userId: approver.id,
              reservationId: reservation.id
            }
          });
        }

        // Notify the original requester about progress
        await prisma.notification.create({
          data: {
            type: 'approval',
            title: `Stage ${stage.stageOrder} Approved`,
            message: `Your reservation for "${reservation.facility.name}" has been approved by ${stage.stageName}. Now pending: ${nextStage.stageName}.`,
            userId: reservation.userId,
            reservationId: reservation.id
          }
        });

        // If accountant stage just approved → send automatic payment receipt to guest
        if (stage.roleType === 'accountant') {
          await prisma.notification.create({
            data: {
              type: 'approval',
              title: '🧾 Payment Receipt — Confirmed',
              message: `Your payment for the reservation at "${reservation.facility.name}" has been recorded and verified by the University Accountant. ${comments ? 'Details: ' + comments : ''} Your booking is now pending final admin confirmation.`,
              userId: reservation.userId,
              reservationId: reservation.id
            }
          });
        } else if (stage.roleType === 'final-admin' && nextStage.roleType === 'accountant') {
          // Stage 3 approved -> send Invoice to guest
          await prisma.notification.create({
            data: {
              type: 'payment',
              title: '🧾 Invoice Ready for Payment',
              message: `Your reservation at "${reservation.facility.name}" has passed initial checks. Please proceed to the University Cashier to settle your manual payment. ${comments ? 'Note: ' + comments : ''}`,
              userId: reservation.userId,
              reservationId: reservation.id
            }
          });
        }
      } else {
        // This was the last stage — mark reservation as fully approved!
        await prisma.reservation.update({
          where: { id: reservation.id },
          data: { status: 'approved' }
        });

        // Deduct equipment availability
        if (reservation.equipmentRequests && reservation.equipmentRequests.length > 0) {
          for (const reqEq of reservation.equipmentRequests) {
            await prisma.equipment.update({
              where: { id: reqEq.equipmentId },
              data: {
                available: { decrement: reqEq.quantityRequested }
              }
            });
          }
        }

        // Notify the requester of final approval
        await prisma.notification.create({
          data: {
            type: 'approval',
            title: 'Request Fully Approved! 🎉',
            message: `Your reservation for "${reservation.facility.name}" has been fully approved by all stages. Your event is confirmed!`,
            userId: reservation.userId,
            reservationId: reservation.id
          }
        });
      }
    } else {
      // REJECT
      await prisma.workflowStage.update({
        where: { id: stageId },
        data: { status: 'rejected', comments, approvedAt: new Date() }
      });

      // Mark the entire reservation as rejected
      await prisma.reservation.update({
        where: { id: reservation.id },
        data: { status: 'rejected' }
      });

      // Notify the requester
      await prisma.notification.create({
        data: {
          type: 'rejection',
          title: 'Request Rejected',
          message: `Your reservation for "${reservation.facility.name}" has been rejected at Stage ${stage.stageOrder} (${stage.stageName}).${comments ? ' Reason: ' + comments : ''}`,
          userId: reservation.userId,
          reservationId: reservation.id
        }
      });
    }

    // Re-fetch the updated reservation
    const updated = await prisma.reservation.findUnique({
      where: { id: reservation.id },
      include: {
        user: true,
        facility: true,
        workflowStages: { orderBy: { stageOrder: 'asc' } }
      }
    });

    return res.status(200).json(updated);
  } catch (error: any) {
    console.error('POST /api/approve error:', error);
    return res.status(500).json({ error: 'Failed to process approval', details: String(error) });
  }
}

// Helper: find approver users based on stage info using subtype
async function findApproversByStage(stage: any) {
  const name = (stage.stageName || '').toLowerCase();
  const roleType = (stage.roleType || '').toLowerCase();

  // Stage 1: Student Activities Coordinator / Dean (faculty)
  if (roleType === 'initial-faculty' || name.includes('student activities') || name.includes('sac') || name.includes('dean')) {
    return prisma.user.findMany({ where: { role: 'faculty' } });
  }

  // Stage 2: VP for Administration
  if (roleType === 'vp-admin' || name.includes('vp') || name.includes('vice president')) {
    return prisma.user.findMany({ where: { role: 'admin', subtype: 'vp_administration' } });
  }

  // Stage 3: Venue Coordinator (staff subtype)
  if (roleType === 'venue-coordinator' || name.includes('venue coord')) {
    return prisma.user.findMany({ where: { role: 'staff', subtype: 'venue_coordinator' } });
  }

  // Stage 4 / Guest Stage 4: Accountant
  if (roleType === 'accountant' || name.includes('accountant') || name.includes('payment verification')) {
    return prisma.user.findMany({ where: { role: 'staff', subtype: 'accountant' } });
  }

  // Stage 5 (guest final) or Stage 3/4: Final Admin (GBMO)
  if (roleType === 'final-admin' || roleType === 'final-admin-final' || name.includes('gbmo') || name.includes('final admin')) {
    return prisma.user.findMany({ where: { role: 'admin', subtype: 'gbmo' } });
  }

  // Fallback: all admins
  return prisma.user.findMany({ where: { role: 'admin' } });
}
