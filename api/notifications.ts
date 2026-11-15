import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '../lib/auth.js';
import { expireOverduePendingReservations } from '../lib/expirationUtils.js';

const prisma = new PrismaClient();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const tokenUser = verifyToken(req);
  if (!tokenUser) return res.status(401).json({ error: 'Unauthorized' });
  if (req.method === 'GET') {
    try {
      await expireOverduePendingReservations(prisma);
      const { userEmail } = req.query;
      
      if (!userEmail) {
        return res.status(400).json({ error: 'userEmail query parameter is required' });
      }

      // Find user
      const user = await prisma.user.findUnique({
        where: { email: userEmail as string }
      });

      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      // ── ADVISER DEADLINE CHECKER ──────────────────────────────────────────
      // Runs on every notification fetch (piggybacks on page-load).
      // Only checks student reservations with unconfirmed advisers.
      // Uses notification type as dedup key so each threshold fires once only.
      try {
        const now = new Date();
        const pendingAdviserRes = await prisma.reservation.findMany({
          where: {
            activityType: 'student',
            adviserName: { not: null },
            adviserEmail: { not: null },
            adviserStatus: { in: ['pending', 'declined', 'endorsed'] },
            timeStart: { gt: now },
          },
          include: {
            user: { select: { id: true, name: true } },
            facility: { select: { name: true } },
          }
        });

        for (const r of pendingAdviserRes) {
          const msUntil = r.timeStart.getTime() - now.getTime();
          const daysUntil = msUntil / (1000 * 60 * 60 * 24);

          // T-2: soft warning (between 1 and 2 days before)
          if (daysUntil <= 2 && daysUntil > 1) {
            const alreadySent = await prisma.notification.findFirst({
              where: { reservationId: r.id, type: 'adviser_warning_2day' }
            });
            if (!alreadySent) {
              const eventDate = r.timeStart.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

              // Notify requester
              await prisma.notification.create({ data: {
                type: 'adviser_warning_2day',
                title: '📋 Adviser Not Yet Confirmed — 2 Days to Go',
                message: `Your adviser (${r.adviserName}) has not yet confirmed attendance for your event at "${r.facility.name}" on ${eventDate}. Please follow up with them.`,
                userId: r.userId,
                reservationId: r.id
              }});

              // Notify adviser
              if (r.adviserEmail) {
                const adviserUser = await prisma.user.findFirst({ where: { email: r.adviserEmail } });
                if (adviserUser) {
                  await prisma.notification.create({ data: {
                    type: 'adviser_warning_2day',
                    title: '📋 Reminder: Please Confirm Your Adviser Role',
                    message: `${r.user.name}'s event at "${r.facility.name}" is in 2 days (${eventDate}). Please confirm or decline your attendance from your Adviser Queue.`,
                    userId: adviserUser.id,
                    reservationId: r.id
                  }});
                }
              }
            }
          }

          // T-1: urgent deadline (within 1 day)
          if (daysUntil <= 1 && daysUntil > 0) {
            const alreadySent = await prisma.notification.findFirst({
              where: { reservationId: r.id, type: 'adviser_deadline' }
            });
            if (!alreadySent) {
              const eventDate = r.timeStart.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

              // Notify requester
              await prisma.notification.create({ data: {
                type: 'adviser_deadline',
                title: '🚨 Adviser Deadline — 1 Day Left',
                message: `Your adviser (${r.adviserName}) must confirm attendance for "${r.facility.name}" by today. If they cannot attend, GBMO has been notified to assist.`,
                userId: r.userId,
                reservationId: r.id
              }});

              // Notify adviser (urgent)
              if (r.adviserEmail) {
                const adviserUser = await prisma.user.findFirst({ where: { email: r.adviserEmail } });
                if (adviserUser) {
                  await prisma.notification.create({ data: {
                    type: 'adviser_deadline',
                    title: '🚨 URGENT — Please Confirm or Decline Today',
                    message: `${r.user.name}'s event at "${r.facility.name}" is tomorrow (${eventDate}). Your confirmation deadline is today. If you cannot attend, please use the Adviser Queue to decline and suggest a replacement.`,
                    userId: adviserUser.id,
                    reservationId: r.id
                  }});
                }
              }

              // Notify GBMO
              const gbmoAdmins = await prisma.user.findMany({ where: { role: 'admin', subtype: 'gbmo' } });
              for (const g of gbmoAdmins) {
                await prisma.notification.create({ data: {
                  type: 'adviser_deadline',
                  title: '⚠️ Adviser Unconfirmed — Event Tomorrow (Action Required)',
                  message: `Adviser ${r.adviserName} has not confirmed for ${r.user.name}'s event at "${r.facility.name}" on ${eventDate}. Per UNC guidelines, student activities require a faculty adviser to be present for institutional accountability. Please open the Approvals panel for this booking and either: (1) Reassign a new adviser, or (2) Formally clear the event to proceed without one.`,
                  userId: g.id,
                  reservationId: r.id
                }});
              }
            }
          }
        }

        // T-0: event day or past, adviser still not confirmed → mark deadline_missed
        const overdueRes = await prisma.reservation.findMany({
          where: {
            activityType: 'student',
            adviserStatus: { in: ['pending', 'declined', 'endorsed'] },
            timeStart: { lte: now },
            status: 'pending', // only if still in approval process
          },
          include: {
            user: { select: { id: true, name: true } },
            facility: { select: { name: true } },
          }
        });

        for (const r of overdueRes) {
          const alreadyFlagged = await prisma.notification.findFirst({
            where: { reservationId: r.id, type: 'adviser_missed_deadline' }
          });
          if (!alreadyFlagged) {
            // Flag the reservation
            await prisma.reservation.update({
              where: { id: r.id },
              data: { adviserStatus: 'deadline_missed' }
            });

            // Notify GBMO (urgent)
            const gbmoAdmins = await prisma.user.findMany({ where: { role: 'admin', subtype: 'gbmo' } });
            for (const g of gbmoAdmins) {
              await prisma.notification.create({ data: {
                type: 'adviser_missed_deadline',
                title: '🚨 URGENT — Adviser Deadline Missed',
                message: `No adviser confirmed for ${r.user.name}'s event at "${r.facility.name}". The event date has passed with no adviser resolution. Please review and take action in the Approvals panel.`,
                userId: g.id,
                reservationId: r.id
              }});
            }

            // Notify requester
            await prisma.notification.create({ data: {
              type: 'adviser_missed_deadline',
              title: '⚠️ Adviser Confirmation Deadline Missed',
              message: `Your event at "${r.facility.name}" started without an adviser confirmation. GBMO has been notified. Please contact your department for assistance.`,
              userId: r.userId,
              reservationId: r.id
            }});
          }
        }

      } catch (deadlineErr) {
        // Non-fatal: log but don't block notification fetch
        console.error('Adviser deadline check error:', deadlineErr);
      }
      // ─────────────────────────────────────────────────────────────────────

      // Fetch notifications with linked reservation for staff calendar markers
      const notifications = await prisma.notification.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          reservation: {
            include: {
              facility: { select: { name: true } }
            }
          }
        }
      });

      return res.status(200).json(notifications);
    } catch (error: any) {
      console.error('GET /api/notifications error:', error);
      return res.status(500).json({ error: 'Failed to fetch notifications', details: String(error) });
    }
  }

  // Handle Mark as Read
  if (req.method === 'PATCH') {
    try {
      const { id, markAll, userEmail } = req.body;

      if (markAll && userEmail) {
        // Mark all as read for user
        const user = await prisma.user.findUnique({ where: { email: userEmail } });
        if (!user) return res.status(404).json({ error: 'User not found' });

        await prisma.notification.updateMany({
          where: { userId: user.id, read: false },
          data: { read: true }
        });
        return res.status(200).json({ success: true });
      }

      if (id) {
        // Mark specific single notification as read
        const notification = await prisma.notification.update({
          where: { id },
          data: { read: true }
        });
        return res.status(200).json(notification);
      }

      return res.status(400).json({ error: 'Missing id or markAll+userEmail' });

    } catch (error: any) {
      console.error('PATCH /api/notifications error:', error);
      return res.status(500).json({ error: 'Failed to update notification', details: String(error) });
    }
  }

  if (req.method === 'DELETE') {
    try {
      const { userEmail } = req.body;
      if (!userEmail) {
        return res.status(400).json({ error: 'userEmail query parameter is required' });
      }

      const user = await prisma.user.findUnique({
        where: { email: userEmail as string }
      });

      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      await prisma.notification.deleteMany({
        where: { userId: user.id }
      });

      return res.status(200).json({ success: true });
    } catch (error: any) {
      console.error('DELETE /api/notifications error:', error);
      return res.status(500).json({ error: 'Failed to delete notifications', details: String(error) });
    }
  }

  return res.status(405).json({ message: 'Method not allowed' });
}
