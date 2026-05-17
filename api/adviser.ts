import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '../lib/auth.js';

const prisma = new PrismaClient();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const tokenUser = verifyToken(req);
  if (!tokenUser) return res.status(401).json({ error: 'Unauthorized' });

  // ── GET: Fetch reservations where this faculty is the adviser (pending confirmation) ──
  if (req.method === 'GET') {
    try {
      const { email } = req.query;
      if (!email) return res.status(400).json({ error: 'email required' });

      // Find reservations where adviserEmail OR endorsedAdviserEmail matches
      const reservations = await prisma.reservation.findMany({
        where: {
          OR: [
            { adviserEmail: String(email), adviserStatus: { in: ['pending', 'declined', 'endorsed'] } },
            { endorsedAdviserEmail: String(email), adviserStatus: 'endorsed' },
          ]
        },
        include: {
          user: { select: { name: true, email: true, department: true } },
          facility: { select: { name: true } },
          workflowStages: { orderBy: { stageOrder: 'asc' } }
        },
        orderBy: { createdAt: 'desc' }
      });
      return res.status(200).json(reservations);
    } catch (err: any) {
      return res.status(500).json({ error: 'Failed to fetch adviser queue', details: String(err) });
    }
  }

  // ── PATCH: Adviser confirms, declines (with reason + optional endorsement) ──
  // ── PATCH: GBMO admin overrides adviser assignment ──
  if (req.method === 'PATCH') {
    try {
      const { reservationId, action, declineReason, endorsedAdviserName, endorsedAdviserEmail, overrideAdviserName, overrideAdviserEmail } = req.body;
      if (!reservationId || !action) return res.status(400).json({ error: 'reservationId and action required' });

      const reservation = await prisma.reservation.findUnique({
        where: { id: reservationId },
        include: { user: true, facility: true }
      });
      if (!reservation) return res.status(404).json({ error: 'Reservation not found' });

      let updateData: any = {};
      let notificationsToCreate: any[] = [];

      // ── ACTION: confirm ──────────────────────────────────────────────────────
      if (action === 'confirm') {
        updateData = { adviserStatus: 'confirmed' };

        // Notify submitter
        notificationsToCreate.push({
          type: 'adviser',
          title: '✅ Adviser Confirmed Attendance',
          message: `Your adviser (${reservation.adviserName}) has confirmed they will be present for "${reservation.facility.name}" reservation.`,
          userId: reservation.userId,
          reservationId
        });
      }

      // ── ACTION: decline ──────────────────────────────────────────────────────
      else if (action === 'decline') {
        if (!declineReason?.trim()) return res.status(400).json({ error: 'Decline reason is required' });

        updateData = {
          adviserStatus: endorsedAdviserEmail ? 'endorsed' : 'declined',
          adviserDeclineReason: declineReason.trim(),
          ...(endorsedAdviserName ? { endorsedAdviserName } : {}),
          ...(endorsedAdviserEmail ? { endorsedAdviserEmail } : {}),
        };

        // Notify submitter of decline
        notificationsToCreate.push({
          type: 'adviser',
          title: '⚠️ Adviser Cannot Attend',
          message: `${reservation.adviserName} cannot attend your event "${reservation.facility.name}". Reason: "${declineReason.trim()}"${endorsedAdviserName ? ` They have endorsed ${endorsedAdviserName} as a replacement.` : ' Please coordinate with your department for an alternative adviser, or contact GBMO.'}`,
          userId: reservation.userId,
          reservationId
        });

        // Notify GBMO about decline (they may need to assign someone)
        const gbmoAdmins = await prisma.user.findMany({ where: { role: 'admin', subtype: 'gbmo' } });
        for (const gbmo of gbmoAdmins) {
          notificationsToCreate.push({
            type: 'adviser',
            title: '⚠️ Adviser Declined — Action May Be Needed',
            message: `Adviser ${reservation.adviserName} declined reservation "${reservation.facility.name}" (submitted by ${reservation.user.name}). Reason: "${declineReason.trim()}"${endorsedAdviserName ? ` Endorsed replacement: ${endorsedAdviserName}.` : ' No replacement endorsed — you may need to assign one.'}`,
            userId: gbmo.id,
            reservationId
          });
        }

        // If endorsing a new adviser, notify them
        if (endorsedAdviserEmail && endorsedAdviserName) {
          const endorsedUser = await prisma.user.findFirst({ where: { email: endorsedAdviserEmail } });
          if (endorsedUser) {
            notificationsToCreate.push({
              type: 'adviser',
              title: '📋 You Have Been Endorsed as Adviser',
              message: `${reservation.adviserName} has endorsed you as a replacement adviser for "${reservation.facility.name}" (submitted by ${reservation.user.name}). Please confirm your attendance.`,
              userId: endorsedUser.id,
              reservationId
            });
          }
        }
      }

      // ── ACTION: gbmo_override ─────────────────────────────────────────────────
      else if (action === 'gbmo_override') {
        // Only GBMO admin can do this
        const callingUser = await prisma.user.findFirst({ where: { email: tokenUser.email } });
        if (!callingUser || callingUser.role !== 'admin' || callingUser.subtype !== 'gbmo') {
          return res.status(403).json({ error: 'Only GBMO admin can override adviser assignment' });
        }
        if (!overrideAdviserName || !overrideAdviserEmail) {
          return res.status(400).json({ error: 'New adviser name and email are required for override' });
        }

        updateData = {
          adviserName: overrideAdviserName,
          adviserEmail: overrideAdviserEmail,
          adviserStatus: 'pending', // Reset to pending for the new adviser
          adviserDeclineReason: null,
          endorsedAdviserName: null,
          endorsedAdviserEmail: null,
        };

        // Notify new adviser
        const newAdviserUser = await prisma.user.findFirst({ where: { email: overrideAdviserEmail } });
        if (newAdviserUser) {
          notificationsToCreate.push({
            type: 'adviser',
            title: '📋 You Have Been Assigned as Adviser',
            message: `GBMO has assigned you as the adviser for "${reservation.facility.name}" (submitted by ${reservation.user.name}). Please confirm your attendance from your dashboard.`,
            userId: newAdviserUser.id,
            reservationId
          });
        }

        // Notify submitter
        notificationsToCreate.push({
          type: 'adviser',
          title: '👤 Adviser Reassigned by GBMO',
          message: `GBMO has assigned ${overrideAdviserName} as the adviser for your reservation at "${reservation.facility.name}".`,
          userId: reservation.userId,
          reservationId
        });
      }

      else {
        return res.status(400).json({ error: 'Invalid action. Use: confirm, decline, gbmo_override' });
      }

      // Apply update
      const updated = await prisma.reservation.update({
        where: { id: reservationId },
        data: updateData,
        include: { facility: true, user: true }
      });

      // Create all queued notifications
      for (const n of notificationsToCreate) {
        await prisma.notification.create({ data: n });
      }

      return res.status(200).json({ success: true, reservation: updated });
    } catch (err: any) {
      return res.status(500).json({ error: 'Failed to update adviser status', details: String(err) });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
