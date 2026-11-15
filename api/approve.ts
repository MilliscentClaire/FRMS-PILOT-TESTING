import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '../lib/auth.js';
import { isSameDepartment } from '../lib/departmentUtils.js';
import { findBookingConflict, formatConflictMessage } from '../lib/conflictUtils.js';
import { expireOverduePendingReservations, isReservationExpired } from '../lib/expirationUtils.js';
import {
  formatResourceConflictMessage,
  validateResourceAvailability,
} from '../lib/resourceAvailabilityUtils.js';

const prisma = new PrismaClient();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ message: 'Method not allowed' });

  const tokenUser = verifyToken(req);
  if (!tokenUser) return res.status(401).json({ error: 'Unauthorized' });

  const { stageId, action, comments } = req.body;
  if (!stageId || !action) return res.status(400).json({ error: 'stageId and action are required' });
  if (!['approve', 'reject'].includes(action)) return res.status(400).json({ error: 'action must be "approve" or "reject"' });

  try {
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
            personnel: true
          }
        }
      }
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

    // Only allow action on "pending" stages
    if (stage.status !== 'pending') {
      return res.status(400).json({ error: `This stage is currently "${stage.status}" and cannot be acted upon. Only "pending" stages can be approved or rejected.` });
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
      const actorEmail = req.body.userEmail || (tokenUser as any).email;
      const actor = actorEmail
        ? await prisma.user.findUnique({ where: { email: actorEmail } })
        : null;
      if (actor && actor.role !== 'admin') {
        const approverDept = (actor as any).endorsedByDepartment || actor.department || '';
        if (!isSameDepartment(approverDept, requesterDept)) {
          return res.status(403).json({
            error: 'Department Head approval conflict: You can only approve or decline requests from users in your own department.',
          });
        }
      }
    }

    // VP LOCK: Block VP from approving if Stage 6 (accountant-revalidation) is not yet done
    if (action === 'approve' && stage.roleType === 'vp-admin') {
      const revalidationStage = allStages.find((s: any) => s.roleType === 'accountant-revalidation');
      if (revalidationStage && revalidationStage.status !== 'approved') {
        return res.status(400).json({
          error: 'Cannot approve yet. The Financial Officer Re-Validation (Stage 6) must be completed first. The guest must submit their receipt and the accountant must verify it before VP can give final approval.'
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
        existingApproved,
      );
      if (existingConflict) {
        return res.status(409).json({
          error: `Cannot approve: ${formatConflictMessage(existingConflict)}`,
          conflict: existingConflict,
        });
      }

      // Verify requested equipment/resources still have usable stock for this schedule
      if ((reservation as any).resourceRequests && (reservation as any).resourceRequests.length > 0) {
        const resourceValidation = await validateResourceAvailability(prisma, {
          requestedItems: (reservation as any).resourceRequests,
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

      // Mark this stage as approved
      await prisma.workflowStage.update({
        where: { id: stageId },
        data: { status: 'approved', comments, approvedAt: new Date() }
      });

      // Refresh all stages to get the latest statuses
      const updatedStages = await prisma.workflowStage.findMany({
        where: { reservationId: reservation.id },
        orderBy: { stageOrder: 'asc' }
      });

      // Find the first stage that is still 'waiting'
      const nextStage = updatedStages.find((s: any) => s.status === 'waiting');

      if (nextStage) {
        // Check if ALL stages before this nextStage are 'approved'
        const previousStages = updatedStages.filter((s: any) => s.stageOrder < nextStage.stageOrder);
        const allPreviousApproved = previousStages.every((s: any) => s.status === 'approved');

        if (allPreviousApproved) {
          // Activate the next stage
          await prisma.workflowStage.update({
            where: { id: nextStage.id },
            data: { status: 'pending' }
          });

          // Notify the next approver
          const nextApprovers = await findApproversByStage(nextStage, requesterDept);
          for (const approver of nextApprovers) {
            await prisma.notification.create({
              data: {
                type: 'pending',
                title: 'Request Ready for Your Review',
                message: `A reservation for "${reservation.facility.name}" by ${reservation.user.name} has passed initial approvals and now needs your review (Stage ${nextStage.stageOrder}: ${nextStage.stageName}).`,
                userId: approver.id,
                reservationId: reservation.id
              }
            });
          }
        }
      }

      // Always notify the original requester about this specific approval
      await prisma.notification.create({
        data: {
          type: 'approval',
          title: `Approval Received`,
          message: `Your reservation for "${reservation.facility.name}" has been approved by ${stage.stageName}.`,
          userId: reservation.userId,
          reservationId: reservation.id
        }
      });

      // If accountant (Stage 4) just approved → auto-activate Stage 5 (client receipt submission)
      // Stage 5 is system-gated: it goes straight to 'pending' but waits for the guest to upload via Payments tab
      if (stage.roleType === 'accountant' && nextStage?.roleType === 'client-receipt-submission') {
        // Already activated above. Notify the guest to submit their receipt.
        const guestUser = reservation.user;
        await prisma.notification.create({
          data: {
            type: 'payment',
            title: '📋 Action Required: Submit Your Receipt Copy',
            message: `The Chief Financial Officer has recorded your initial payment for "${reservation.facility.name}". Please now go to your Payment Records tab and submit your copy of the Official Receipt to complete the verification process.`,
            userId: guestUser.id,
            reservationId: reservation.id
          }
        });
      } else if (stage.roleType === 'accountant-revalidation') {
        // Stage 6 just approved → notify guest of full clearance (VP next)
        await prisma.notification.create({
          data: {
            type: 'approval',
            title: '✅ Receipt Verified — Pending VP Final Approval',
            message: `The Financial Officer has confirmed your submitted receipt for "${reservation.facility.name}" matches the cashier record. Your reservation is now pending final VP confirmation.`,
            userId: reservation.userId,
            reservationId: reservation.id
          }
        });
      } else if (stage.roleType === 'final-admin' && nextStage?.roleType === 'accountant') {
        // Initial GBMO check approved → send Invoice to guest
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

      // Check if this was the last pending stage and there are no waiting stages left
      const anyStillPendingOrWaiting = updatedStages.some((s: any) => s.status === 'pending' || s.status === 'waiting');
      
      if (!anyStillPendingOrWaiting) {
        // This was the last stage — mark reservation as fully approved!
        await prisma.reservation.update({
          where: { id: reservation.id },
          data: { status: 'approved' }
        });

        // Advance pending ResourceRequests to 'approved' so dispatch dashboard shows ready status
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
            [{ ...reservation, status: 'approved' }],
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

        // Resource availability is tracked per-date (via date-range overlap queries in /api/resources)
        // No permanent stock decrement needed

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

        // Notify relevant personnel
        if ((reservation as any).personnel && (reservation as any).personnel.length > 0) {
          const roles = (reservation as any).personnel.map((p: any) => p.role);
          const staffUsers = await prisma.user.findMany({
            where: { role: 'staff', subtype: { in: roles } }
          });
          for (const staffMember of staffUsers) {
            await prisma.notification.create({
              data: {
                type: 'approval',
                title: '📋 Event Assignment Confirmed',
                message: `The event "${reservation.purpose}" at "${reservation.facility.name}" has been fully approved. You have been assigned as required personnel.`,
                userId: staffMember.id,
                reservationId: reservation.id
              }
            });
          }
        }
      }
    } else {
      // REJECT
      await prisma.workflowStage.update({
        where: { id: stageId },
        data: { status: 'rejected', comments, approvedAt: new Date() }
      });

      await prisma.reservation.update({
        where: { id: reservation.id },
        data: { status: 'rejected' }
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
          message: `Your reservation for "${reservation.facility.name}" was rejected at Stage ${stage.stageOrder} (${stage.stageName}).${comments ? ' Reason: ' + comments : ''}`,
          userId: reservation.userId,
          reservationId: reservation.id
        }
      });
    }

    return res.status(200).json({ success: true, action, stageId });
  } catch (error: any) {
    console.error('Approval error:', error);
    return res.status(500).json({ error: 'Failed to process approval', details: String(error) });
  }
}

// Helper: find approver users based on stage info using subtype
async function findApproversByStage(stage: any, requesterDept = '') {
  const name = (stage.stageName || '').toLowerCase();
  const roleType = (stage.roleType || '').toLowerCase();

  // Stage 1: Safety Officer
  if (roleType === 'safety-officer' || name.includes('safety')) {
    return prisma.user.findMany({ where: { role: 'staff', subtype: 'safety_officer' } });
  }

  // Stage 2: Dean / Department Head (faculty)
  if (roleType === 'initial-faculty' || name.includes('dean') || name.includes('department head') || name.includes('sac')) {
    const facultyUsers = await prisma.user.findMany({ where: { role: 'faculty' } });
    return facultyUsers.filter((u: any) => {
      if (u.subtype === 'advisor') return false;
      if (!requesterDept) return true;
      return isSameDepartment(u.endorsedByDepartment || u.department, requesterDept);
    });
  }

  // Stage 3: Venue Coordinator (GBMO Staff)
  if (roleType === 'venue-coordinator' || name.includes('venue coord')) {
    return prisma.user.findMany({ where: { role: 'staff', subtype: 'venue_coordinator' } });
  }

  // Stage 4: Sports Development Office (Staff) + optional GBMO co-approval for Sports Palace only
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

  // Stage 4: Grounds and Buildings Superintendent (GBMO Admin)
  if (roleType === 'final-admin' || name.includes('superintendent') || name.includes('grounds') || name.includes('gbmo')) {
    return prisma.user.findMany({ where: { role: 'admin', subtype: 'gbmo' } });
  }

  // Stage 5 / Guest final: VP for Administration & Auxiliary Services
  if (roleType === 'vp-admin' || name.includes('vp') || name.includes('vice president') || name.includes('auxiliary')) {
    return prisma.user.findMany({ where: { role: 'admin', subtype: 'vp_administration' } });
  }

  // Accountant (Guest payment verification)
  if (roleType === 'accountant' || name.includes('accountant') || name.includes('payment verification')) {
    return prisma.user.findMany({ where: { role: 'staff', subtype: 'accountant' } });
  }

  // NSTP Coordinator
  if (roleType === 'nstp-coordinator' || name.includes('nstp')) {
    return prisma.user.findMany({ where: { department: 'NSTP' } });
  }

  // ICT Director
  if (roleType === 'ict-director' || name.includes('ict')) {
    return prisma.user.findMany({ where: { department: 'ICT' } });
  }

  // Fallback: all admins
  return prisma.user.findMany({ where: { role: 'admin' } });
}
