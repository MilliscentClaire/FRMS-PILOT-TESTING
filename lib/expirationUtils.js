export const EXPIRATION_COMMENT =
  'Automatically expired because the requested event date passed without final approval.';

/**
 * Determine whether a pending reservation has passed its scheduled event date/time
 * without receiving approval.
 */
export function isReservationExpired(reservation, now = new Date()) {
  if (!reservation) return false;
  const status = String(reservation.status || '').toLowerCase();
  if (status !== 'pending') return false;

  const targetDate = reservation.timeEnd || reservation.timeStart;
  if (!targetDate) return false;

  const endMs = new Date(targetDate).getTime();
  if (Number.isNaN(endMs)) return false;

  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  if (Number.isNaN(nowMs)) return false;

  return endMs < nowMs;
}

/**
 * Find all pending reservations whose scheduled event date/time has passed and
 * transition them (along with their open workflow stages) to "expired", sending a
 * single expiration notification to each requester.
 */
export async function expireOverduePendingReservations(prisma, now = new Date()) {
  if (!prisma || !prisma.reservation) return [];

  const cutoff = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(cutoff.getTime())) return [];

  const overdue = await prisma.reservation.findMany({
    where: {
      status: 'pending',
      timeEnd: { lt: cutoff },
    },
    select: {
      id: true,
      userId: true,
      purpose: true,
      timeStart: true,
      timeEnd: true,
      facility: { select: { name: true } },
    },
  });

  if (!overdue || overdue.length === 0) return [];

  const expiredIds = [];

  for (const res of overdue) {
    // Atomic conditional update ensures concurrent callers cannot double-expire or duplicate notifications
    const updated = await prisma.reservation.updateMany({
      where: { id: res.id, status: 'pending' },
      data: { status: 'expired' },
    });

    if (!updated || updated.count === 0) continue;

    expiredIds.push(res.id);

    if (prisma.workflowStage) {
      await prisma.workflowStage.updateMany({
        where: {
          reservationId: res.id,
          status: { in: ['pending', 'waiting'] },
        },
        data: {
          status: 'expired',
          comments: EXPIRATION_COMMENT,
        },
      });
    }

    if (prisma.resourceRequest) {
      await prisma.resourceRequest.updateMany({
        where: {
          reservationId: res.id,
          status: { in: ['pending', 'approved', 'prepared'] },
        },
        data: {
          status: 'expired',
        },
      });
    }

    if (prisma.notification && res.userId) {
      const existingNotif = await prisma.notification.findFirst({
        where: { reservationId: res.id, type: 'expired' },
        select: { id: true },
      });

      if (!existingNotif) {
        const eventDateLabel = new Date(res.timeStart || res.timeEnd).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        });
        await prisma.notification.create({
          data: {
            type: 'expired',
            title: 'Reservation Request Expired',
            message: `Your pending request "${res.purpose}" for "${res.facility?.name || 'the requested venue'}" (${eventDateLabel}) has automatically expired because it was not approved after the scheduled event date passed.`,
            userId: res.userId,
            reservationId: res.id,
          },
        });
      }
    }
  }

  return expiredIds;
}
