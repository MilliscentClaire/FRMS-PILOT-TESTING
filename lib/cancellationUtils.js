export function formatRequesterRoleLabel(role) {
  const normalized = String(role || '').trim().toLowerCase();
  if (!normalized) return 'User';
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

export function buildCancellationComment(user, reason) {
  const name = user?.name || 'Requester';
  const roleLabel = formatRequesterRoleLabel(user?.role);
  const trimmedReason = typeof reason === 'string' ? reason.trim() : '';
  return `Cancelled by user (${name} - ${roleLabel})${trimmedReason ? `: ${trimmedReason}` : '.'}`;
}

/**
 * Transition a pending reservation to "cancelled" without destroying the record,
 * mark remaining open workflow stages and resource requests as "cancelled", and
 * notify all assigned approvers, advisers, and the requester.
 */
export async function cancelReservation({
  prisma,
  reservationId,
  actorUser = null,
  reason = '',
  findApproversByStage,
}) {
  if (!prisma || !prisma.reservation) {
    return { ok: false, status: 500, error: 'Database client unavailable' };
  }
  if (!reservationId) {
    return { ok: false, status: 400, error: 'Reservation ID required' };
  }

  const existing = await prisma.reservation.findUnique({
    where: { id: reservationId },
    include: {
      user: true,
      facility: true,
      workflowStages: { orderBy: { stageOrder: 'asc' } },
    },
  });

  if (!existing) {
    return { ok: false, status: 404, error: 'Reservation not found' };
  }

  if (
    actorUser &&
    actorUser.id &&
    existing.userId !== actorUser.id &&
    String(actorUser.role || '').toLowerCase() !== 'admin'
  ) {
    return { ok: false, status: 403, error: 'Forbidden: not your reservation' };
  }

  if (existing.status === 'cancelled') {
    return { ok: false, status: 400, error: 'Reservation is already cancelled' };
  }
  if (existing.status === 'expired') {
    return { ok: false, status: 400, error: 'Expired reservations cannot be cancelled' };
  }
  if (existing.status !== 'pending') {
    return { ok: false, status: 400, error: 'Only pending reservations can be cancelled' };
  }

  const actingUser = actorUser && actorUser.id && actorUser.id !== existing.userId
    ? actorUser
    : existing.user;
  const trimmedReason = typeof reason === 'string' ? reason.trim() : '';
  const cancellationComment = buildCancellationComment(actingUser, trimmedReason);

  const updatedCount = await prisma.reservation.updateMany({
    where: { id: existing.id, status: 'pending' },
    data: { status: 'cancelled' },
  });

  if (!updatedCount || updatedCount.count === 0) {
    return {
      ok: false,
      status: 409,
      error: 'Reservation status changed before cancellation completed.',
    };
  }

  if (prisma.workflowStage) {
    await prisma.workflowStage.updateMany({
      where: {
        reservationId: existing.id,
        status: { in: ['pending', 'waiting'] },
      },
      data: {
        status: 'cancelled',
        comments: cancellationComment,
      },
    });
  }

  if (prisma.resourceRequest) {
    await prisma.resourceRequest.updateMany({
      where: {
        reservationId: existing.id,
        status: { in: ['pending', 'prepared'] },
      },
      data: {
        status: 'cancelled',
      },
    });
  }

  if (prisma.payment) {
    await prisma.payment.updateMany({
      where: {
        reservationId: existing.id,
        paymentStatus: { in: ['unpaid', 'rejected'] },
      },
      data: {
        paymentStatus: 'cancelled',
      },
    });
  }

  const facilityName = existing.facility?.name || 'Requested Venue';
  const requesterName = existing.user?.name || 'Requester';
  const roleLabel = formatRequesterRoleLabel(existing.user?.role);
  const requesterDept = existing.user?.department || existing.requestingOrg || '';
  const eventDateLabel = new Date(existing.timeStart || existing.timeEnd).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  if (prisma.notification) {
    const notifiedUserIds = new Set([existing.userId]);
    const recipientsToNotify = [];

    if (typeof findApproversByStage === 'function') {
      for (const stage of existing.workflowStages || []) {
        const approvers = await findApproversByStage(stage, requesterDept);
        for (const approver of approvers || []) {
          if (approver?.id && !notifiedUserIds.has(approver.id)) {
            notifiedUserIds.add(approver.id);
            recipientsToNotify.push(approver);
          }
        }
      }
    }

    if (prisma.user) {
      for (const emailField of [existing.adviserEmail, existing.endorsedAdviserEmail]) {
        if (!emailField) continue;
        const adviser = await prisma.user.findFirst({ where: { email: emailField } });
        if (adviser?.id && !notifiedUserIds.has(adviser.id)) {
          notifiedUserIds.add(adviser.id);
          recipientsToNotify.push(adviser);
        }
      }
    }

    for (const recipient of recipientsToNotify) {
      await prisma.notification.create({
        data: {
          type: 'cancelled',
          title: 'Request Cancelled by User',
          message: `${requesterName} (${roleLabel}) cancelled the reservation "${existing.purpose}" for "${facilityName}" (${eventDateLabel}).${trimmedReason ? ` Reason: ${trimmedReason}` : ''}`,
          userId: recipient.id,
          reservationId: existing.id,
        },
      });
    }

    await prisma.notification.create({
      data: {
        type: 'cancelled',
        title: 'Request Cancelled',
        message: `You cancelled your reservation request "${existing.purpose}" for "${facilityName}" (${eventDateLabel}).`,
        userId: existing.userId,
        reservationId: existing.id,
      },
    });
  }

  if (prisma.auditLog) {
    try {
      await prisma.auditLog.create({
        data: {
          action: 'RESERVATION_CANCELLED',
          entityType: 'Reservation',
          entityId: existing.id,
          oldValue: JSON.stringify({ status: existing.status }),
          newValue: JSON.stringify({ status: 'cancelled', reason: trimmedReason || null }),
          performedBy: actingUser?.email || existing.user?.email || 'requester',
          userId: actingUser?.id || existing.userId,
        },
      });
    } catch {
      // Non-critical audit log failure should not roll back completed cancellation
    }
  }

  const updated = await prisma.reservation.findUnique({
    where: { id: existing.id },
    include: {
      user: true,
      facility: true,
      workflowStages: { orderBy: { stageOrder: 'asc' } },
      personnel: true,
      resourceRequests: { include: { resource: true } },
      payments: true,
    },
  });

  return {
    ok: true,
    status: 200,
    reservation: updated,
  };
}
