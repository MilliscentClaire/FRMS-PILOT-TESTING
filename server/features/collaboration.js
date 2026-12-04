// Post-defense feature routes for F.R.M.S.-UNC:
//   - Reservation notes: post-approval heads-up, follow-ups, VIP / reconsideration remarks, approver notes
//   - Accountant invoice (Equipment x Rate x Duration multiplier) + client affordability heads-up
//   - GBMO staff capacity notes + unit-head assigned staff names (liability)
//   - Smart venue / date suggestions when a requested slot is taken
//
// Registered from server/index.js via registerCollaborationRoutes(app, deps).

import {
  DEFAULT_PERSONNEL_SERVICES,
  formatPersonnelRoleLabel,
  isCoreProtectedPersonnelRole,
  slugifyPersonnelRole,
} from '../../lib/personnelServiceUtils.js';

const FOLLOW_UP_COOLDOWN_HOURS = 12;

function invoiceTotal(items) {
  return (items || []).reduce((sum, it) => {
    const qty = Number(it.qty ?? 1) || 0;
    const fee = Number(it.fee ?? it.amount ?? 0) || 0;
    const mult = Number(it.multiplier ?? 1) || 0;
    return sum + qty * fee * mult;
  }, 0);
}

function normalizeInvoiceItems(items) {
  return (Array.isArray(items) ? items : [])
    .map((it) => ({
      name: String(it.name ?? it.desc ?? '').trim(),
      qty: Math.max(0, Number(it.qty ?? 1) || 0),
      fee: Math.max(0, Number(it.fee ?? it.amount ?? 0) || 0),
      multiplier: Math.max(0, Number(it.multiplier ?? 1) || 0),
      dropped: Boolean(it.dropped),
    }))
    .filter((it) => it.name);
}

export function registerCollaborationRoutes(app, deps) {
  const { prisma, findApproversByStage, findBookingConflict, cancelReservation } = deps;

  async function getActor(email) {
    if (!email) return null;
    return prisma.user.findUnique({ where: { email } });
  }

  const isAccountant = (u) => u && u.role === 'staff' && ['accountant', 'accounting_staff'].includes(u.subtype);
  const isGbmo = (u) => u && u.role === 'admin' && (u.subtype === 'gbmo' || !u.subtype);
  const isApproverRole = (u) =>
    u && ['admin', 'staff', 'faculty'].includes(u.role);

  async function loadReservation(id) {
    return prisma.reservation.findUnique({
      where: { id },
      include: {
        user: true,
        facility: true,
        workflowStages: { orderBy: { stageOrder: 'asc' } },
        payments: true,
      },
    });
  }

  async function notifyMany(userIds, { type, title, message, reservationId }, exceptId) {
    const seen = new Set();
    for (const userId of userIds) {
      if (!userId || userId === exceptId || seen.has(userId)) continue;
      seen.add(userId);
      await prisma.notification.create({ data: { type, title, message, userId, reservationId } });
    }
  }

  async function allApproverIds(reservation) {
    const ids = new Set();
    const dept = reservation.user?.department || reservation.requestingOrg || '';
    for (const stage of reservation.workflowStages) {
      if (stage.roleType === 'client-receipt-submission') continue;
      const users = await findApproversByStage(stage, dept, reservation);
      users.forEach((u) => ids.add(u.id));
    }
    return [...ids];
  }

  // ----------------------------------------------------------------
  // NOTES (heads-up / follow-up / VIP reconsideration / approver note)
  // ----------------------------------------------------------------
  app.get('/api/reservation-notes', async (req, res) => {
    try {
      const { reservationId } = req.query;
      if (!reservationId) return res.status(400).json({ error: 'reservationId required' });
      const notes = await prisma.reservationNote.findMany({
        where: {
          reservationId: String(reservationId),
          kind: { notIn: ['venue-amenities', 'joint-sponsorship', 'supporting-letter', 'form-variant'] },
        },
        orderBy: { createdAt: 'desc' },
      });
      res.json(notes);
    } catch (error) {
      console.error('GET /api/reservation-notes error:', error);
      res.status(500).json({ error: 'Failed to load notes' });
    }
  });

  app.post('/api/reservation-notes', async (req, res) => {
    try {
      const { reservationId, kind, message, userEmail } = req.body;
      const allowedKinds = ['heads-up', 'follow-up', 'reconsideration', 'approver-note', 'damage', 'supporting-letter'];
      if (!reservationId || !allowedKinds.includes(kind) || !String(message || '').trim() || !userEmail) {
        return res.status(400).json({ error: 'reservationId, kind, message and userEmail are required' });
      }
      const actor = await getActor(userEmail);
      if (!actor) return res.status(404).json({ error: 'User not found' });
      const reservation = await loadReservation(reservationId);
      if (!reservation) return res.status(404).json({ error: 'Reservation not found' });

      const isRequester = reservation.userId === actor.id;
      const text = String(message).trim();
      const facilityName = reservation.facility?.name || 'the venue';

      if (kind === 'follow-up' || kind === 'reconsideration') {
        if (!isRequester) return res.status(403).json({ error: 'Only the requester can send this.' });
      } else if (!isApproverRole(actor) && !isRequester) {
        return res.status(403).json({ error: 'Not allowed to post this note.' });
      }

      if (kind === 'follow-up') {
        if (!['pending', 'approved'].includes(reservation.status)) {
          return res.status(400).json({ error: 'Follow-ups are only available for pending or approved reservations.' });
        }
        if (reservation.lastFollowUpAt) {
          const hoursSince = (Date.now() - new Date(reservation.lastFollowUpAt).getTime()) / 3600000;
          if (hoursSince < FOLLOW_UP_COOLDOWN_HOURS) {
            return res.status(429).json({
              error: `You already followed up recently. You can send another in ${Math.ceil(FOLLOW_UP_COOLDOWN_HOURS - hoursSince)} hour(s).`,
            });
          }
        }
      }

      const note = await prisma.reservationNote.create({
        data: {
          reservationId,
          kind,
          authorEmail: actor.email,
          authorName: actor.name,
          authorRole: actor.subtype || actor.role,
          message: text,
        },
      });

      if (kind === 'follow-up') {
        await prisma.reservation.update({
          where: { id: reservationId },
          data: { followUpCount: { increment: 1 }, lastFollowUpAt: new Date() },
        });
        if (reservation.status === 'approved') {
          // Post-approval follow-up: alert GBMO, Venue Coordinator, and operational handlers
          const ids = await allApproverIds(reservation);
          await notifyMany(ids, {
            type: 'approved',
            title: 'Post-Approval Follow-Up from Requester',
            message: `${actor.name} sent a pre-event follow-up on approved "${reservation.purpose}" at ${facilityName}. Message: ${text}`,
            reservationId,
          }, actor.id);
        } else {
          // Nudge only the approvers who are currently holding the pending request
          const pendingStages = reservation.workflowStages.filter((s) => s.status === 'pending');
          const ids = [];
          const dept = reservation.user?.department || reservation.requestingOrg || '';
          for (const stage of pendingStages) {
            if (stage.roleType === 'client-receipt-submission') continue;
            (await findApproversByStage(stage, dept, reservation)).forEach((u) => ids.push(u.id));
          }
          await notifyMany(ids, {
            type: 'pending',
            title: 'Follow-up: Request Awaiting Your Action',
            message: `${actor.name} is following up on "${reservation.purpose}" at ${facilityName}. Message: ${text}`,
            reservationId,
          });
        }
      } else if (kind === 'reconsideration') {
        await prisma.reservation.update({
          where: { id: reservationId },
          data: {
            specialConsideration: text,
            reconsiderationStatus: 'requested',
          },
        });
        const gbmo = await prisma.user.findMany({ where: { role: 'admin' } });
        await notifyMany(gbmo.map((u) => u.id), {
          type: 'pending',
          title: 'Reconsideration / Special Consideration Requested',
          message: `${actor.name} requested special consideration for "${reservation.purpose}" at ${facilityName}: ${text}`,
          reservationId,
        });
      } else {
        // heads-up / approver-note / damage: tell requester + everyone in the approval chain
        const ids = await allApproverIds(reservation);
        ids.push(reservation.userId);
        await notifyMany(ids, {
          type: 'pending',
          title: kind === 'damage' ? 'Heads-Up: Equipment / Venue Issue' : 'Heads-Up on Your Reservation',
          message: `${actor.name} (${actor.subtype || actor.role}) posted a note on "${reservation.purpose}" at ${facilityName}: ${text}`,
          reservationId,
        }, actor.id);
      }

      res.status(201).json(note);
    } catch (error) {
      console.error('POST /api/reservation-notes error:', error);
      res.status(500).json({ error: 'Failed to save note' });
    }
  });

  // Approver decision on a reconsideration / VIP request
  app.post('/api/reservations/reconsideration', async (req, res) => {
    try {
      const { reservationId, decision, remarks, userEmail } = req.body;
      if (!reservationId || !['grant', 'decline'].includes(decision) || !userEmail) {
        return res.status(400).json({ error: 'reservationId, decision (grant|decline) and userEmail required' });
      }
      const actor = await getActor(userEmail);
      if (!actor || !(actor.role === 'admin')) {
        return res.status(403).json({ error: 'Only GBMO / VPAA can decide on reconsideration requests.' });
      }
      const reservation = await loadReservation(reservationId);
      if (!reservation) return res.status(404).json({ error: 'Reservation not found' });

      if (decision === 'grant') {
        const reopenable = reservation.workflowStages.filter(
          (s) => s.status === 'rejected' || s.status === 'expired'
        );
        for (const s of reopenable) {
          await prisma.workflowStage.update({
            where: { id: s.id },
            data: {
              status: 'pending',
              comments: `Reconsidered by ${actor.name}: ${remarks || 'special consideration granted'}`,
              approvedAt: null,
            },
          });
        }

        const reopenedUpdate = {};
        if (['rejected', 'expired'].includes(reservation.status)) {
          reopenedUpdate.status = 'pending';
        }
        if (['declined', 'deadline_missed'].includes(reservation.adviserStatus)) {
          reopenedUpdate.adviserStatus = 'pending';
          reopenedUpdate.adviserDeclineReason = null;
        }
        if (Object.keys(reopenedUpdate).length > 0) {
          await prisma.reservation.update({ where: { id: reservationId }, data: reopenedUpdate });
        }

        // Restore any rejected/expired resource allocations back to pending
        await prisma.resourceRequest.updateMany({
          where: { reservationId, status: { in: ['rejected', 'expired'] } },
          data: { status: 'pending' },
        });

        // Notify approvers whose reopened stage is back in their pending queue
        if (reopenable.length > 0) {
          const dept = reservation.user?.department || reservation.requestingOrg || '';
          const reopenedApproverIds = [];
          for (const stage of reopenable) {
            if (stage.roleType === 'client-receipt-submission') continue;
            const approvers = await findApproversByStage(stage, dept, reservation);
            approvers.forEach((u) => reopenedApproverIds.push(u.id));
          }
          await notifyMany(
            reopenedApproverIds,
            {
              type: 'pending',
              title: 'Reconsidered Request Reopened for Review',
              message: `${actor.name} granted special consideration for "${reservation.purpose}" at ${reservation.facility?.name || 'the venue'}. Your stage is open for re-review${remarks ? ` — ${remarks}` : '.'}`,
              reservationId,
            },
            actor.id
          );
        }
      }
      await prisma.reservation.update({
        where: { id: reservationId },
        data: { reconsiderationStatus: decision === 'grant' ? 'granted' : 'declined' },
      });
      await prisma.reservationNote.create({
        data: {
          reservationId,
          kind: 'approver-note',
          authorEmail: actor.email,
          authorName: actor.name,
          authorRole: actor.subtype || actor.role,
          message: `Reconsideration ${decision === 'grant' ? 'GRANTED' : 'DECLINED'}${remarks ? `: ${remarks}` : ''}`,
        },
      });
      await prisma.notification.create({
        data: {
          type: decision === 'grant' ? 'approval' : 'rejection',
          title: decision === 'grant' ? 'Special Consideration Granted' : 'Special Consideration Declined',
          message: `Your reconsideration request for "${reservation.purpose}" was ${decision === 'grant' ? 'granted - your request is back in the approval queue' : 'declined'}${remarks ? `. Remarks: ${remarks}` : '.'}`,
          userId: reservation.userId,
          reservationId,
        },
      });
      res.json({ ok: true });
    } catch (error) {
      console.error('POST /api/reservations/reconsideration error:', error);
      res.status(500).json({ error: 'Failed to process reconsideration' });
    }
  });

  // ----------------------------------------------------------------
  // INVOICE (Accountant) + AFFORDABILITY HEADS-UP (Client)
  // ----------------------------------------------------------------
  app.post('/api/payments/invoice', async (req, res) => {
    try {
      const { reservationId, items, note, userEmail } = req.body;
      const actor = await getActor(userEmail);
      if (!isAccountant(actor) && !isGbmo(actor)) {
        return res.status(403).json({ error: 'Only the Accountant can issue or revise an invoice.' });
      }
      const clean = normalizeInvoiceItems(items).filter((it) => !it.dropped);
      if (!reservationId || clean.length === 0) {
        return res.status(400).json({ error: 'reservationId and at least one invoice line are required' });
      }
      const reservation = await loadReservation(reservationId);
      if (!reservation) return res.status(404).json({ error: 'Reservation not found' });
      if (['cancelled', 'rejected', 'expired'].includes(reservation.status)) {
        return res.status(400).json({ error: `Cannot invoice a ${reservation.status} reservation.` });
      }
      const existing = reservation.payments?.[0];
      if (existing && existing.paymentStatus === 'verified') {
        return res.status(400).json({ error: 'This invoice is already paid and verified.' });
      }

      const total = invoiceTotal(clean);
      const deadline = new Date();
      deadline.setHours(deadline.getHours() + 48);
      const revised = Boolean(existing);
      const payment = existing
        ? await prisma.payment.update({
            where: { id: existing.id },
            data: {
              amountDue: total,
              notes: JSON.stringify(clean),
              paymentDeadline: deadline,
              paymentStatus: existing.paymentStatus === 'pending_verification' ? 'pending_verification' : 'unpaid',
            },
          })
        : await prisma.payment.create({
            data: {
              reservationId,
              amountDue: total,
              notes: JSON.stringify(clean),
              paymentDeadline: deadline,
            },
          });

      await prisma.reservationNote.create({
        data: {
          reservationId,
          kind: 'approver-note',
          authorEmail: actor.email,
          authorName: actor.name,
          authorRole: actor.subtype || actor.role,
          message: `${revised ? 'Revised invoice' : 'Invoice issued'}: PHP ${total.toFixed(2)} (${clean.length} line item${clean.length > 1 ? 's' : ''}).${note ? ` Note: ${note}` : ''}`,
        },
      });
      await prisma.notification.create({
        data: {
          type: 'payment',
          title: revised ? 'Invoice Revised' : 'Invoice Issued Early - Please Review',
          message: `Your invoice for "${reservation.facility.name}" is PHP ${total.toLocaleString('en-PH', { minimumFractionDigits: 2 })}. ${note ? `Accountant's note: ${note}. ` : ''}If you cannot afford this amount, open Payments and choose "Can't afford this amount?" to request a cost reduction or cancel.`,
          userId: reservation.userId,
          reservationId,
        },
      });
      res.json(payment);
    } catch (error) {
      console.error('POST /api/payments/invoice error:', error);
      res.status(500).json({ error: 'Failed to save invoice' });
    }
  });

  // Client: "I can't pay that much" - request cost reduction (drop optional items / shorten) or cancel
  app.post('/api/payments/heads-up', async (req, res) => {
    try {
      const { paymentId, action, message, dropItems, userEmail } = req.body;
      if (!paymentId || !['reduce', 'cancel'].includes(action) || !userEmail) {
        return res.status(400).json({ error: 'paymentId, action (reduce|cancel) and userEmail are required' });
      }
      const actor = await getActor(userEmail);
      const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
      if (!actor || !payment) return res.status(404).json({ error: 'Payment or user not found' });
      const reservation = await loadReservation(payment.reservationId);
      if (!reservation || reservation.userId !== actor.id) {
        return res.status(403).json({ error: 'Only the client who owns this reservation can send this.' });
      }
      const text = String(message || '').trim();
      const dropped = Array.isArray(dropItems) ? dropItems.filter(Boolean).map(String) : [];

      if (action === 'cancel') {
        const result = await cancelReservation({
          prisma,
          reservationId: reservation.id,
          actorUser: actor,
          reason: text ? `Budget constraints: ${text}` : 'Budget constraints (invoice too high)',
          findApproversByStage,
        });
        if (!result.ok) return res.status(result.status || 400).json({ error: result.error || 'Could not cancel' });
        return res.json({ ok: true, cancelled: true });
      }

      const summary = `Cost-reduction request: ${dropped.length ? `drop [${dropped.join(', ')}]. ` : ''}${text || 'Client cannot afford the invoiced amount.'}`;
      await prisma.reservationNote.create({
        data: {
          reservationId: reservation.id,
          kind: 'affordability',
          authorEmail: actor.email,
          authorName: actor.name,
          authorRole: actor.role,
          message: summary,
        },
      });
      const accountants = await prisma.user.findMany({ where: { role: 'staff', subtype: { in: ['accountant', 'accounting_staff'] } } });
      const ids = [...accountants.map((a) => a.id), ...(await allApproverIds(reservation))];
      await notifyMany(ids, {
        type: 'pending',
        title: 'Client Affordability Heads-Up - Revise Invoice',
        message: `${actor.name} cannot afford the invoiced PHP ${payment.amountDue.toFixed(2)} for "${reservation.purpose}". ${summary} Accountant: please revise the invoice; operational approvers keep your clearance, just be aware the equipment list may shrink.`,
        reservationId: reservation.id,
      });
      res.json({ ok: true, cancelled: false });
    } catch (error) {
      console.error('POST /api/payments/heads-up error:', error);
      res.status(500).json({ error: 'Failed to send heads-up' });
    }
  });

  // ----------------------------------------------------------------
  // STAFF CAPACITY (GBMO) + ASSIGNED STAFF NAMES (unit heads)
  // ----------------------------------------------------------------
  app.get('/api/staff-capacity', async (req, res) => {
    try {
      const activeOnly = String(req.query?.activeOnly || '').toLowerCase() === 'true';
      const rows = await prisma.staffCapacity.findMany({ orderBy: { role: 'asc' } });
      res.json(activeOnly ? rows.filter((r) => !r.isArchived) : rows);
    } catch (error) {
      console.error('GET /api/staff-capacity error:', error);
      res.status(500).json({ error: 'Failed to load staff capacity' });
    }
  });

  app.post('/api/staff-capacity', async (req, res) => {
    try {
      const { label, role: rawRole, available, note, userEmail } = req.body;
      const actor = await getActor(userEmail);
      if (!isGbmo(actor)) return res.status(403).json({ error: 'Only GBMO can add personnel services.' });

      const cleanLabel = String(label || '').trim();
      if (!cleanLabel) return res.status(400).json({ error: 'Service name is required.' });

      const roleSlug = slugifyPersonnelRole(rawRole || cleanLabel);
      if (!roleSlug) return res.status(400).json({ error: 'Service name must contain letters or numbers.' });

      const builtInConflict = DEFAULT_PERSONNEL_SERVICES.find(
        (d) => d.role === roleSlug || d.label.toLowerCase() === cleanLabel.toLowerCase()
      );
      if (builtInConflict) {
        return res.status(409).json({
          error: `"${builtInConflict.label}" already exists as a built-in personnel service.`,
        });
      }

      const existing = await prisma.staffCapacity.findFirst({
        where: {
          OR: [{ role: roleSlug }, { label: cleanLabel }],
        },
      });
      if (existing) {
        if (existing.isArchived) {
          const restored = await prisma.staffCapacity.update({
            where: { id: existing.id },
            data: {
              label: cleanLabel,
              available: Math.max(0, parseInt(available, 10) || 0),
              note: note ? String(note).trim() : existing.note,
              isArchived: false,
              updatedBy: actor.name,
            },
          });
          return res.status(200).json(restored);
        }
        return res.status(409).json({ error: `Personnel service "${cleanLabel}" already exists.` });
      }

      const created = await prisma.staffCapacity.create({
        data: {
          role: roleSlug,
          label: cleanLabel,
          available: Math.max(0, parseInt(available, 10) || 0),
          note: note ? String(note).trim() : null,
          isArchived: false,
          updatedBy: actor.name,
        },
      });
      res.status(201).json(created);
    } catch (error) {
      console.error('POST /api/staff-capacity error:', error);
      res.status(500).json({ error: 'Failed to add personnel service' });
    }
  });

  app.put('/api/staff-capacity', async (req, res) => {
    try {
      const { role, label, available, note, isArchived, userEmail } = req.body;
      const actor = await getActor(userEmail);
      if (!isGbmo(actor)) return res.status(403).json({ error: 'Only GBMO can set staff capacity.' });
      if (!role) return res.status(400).json({ error: 'role required' });

      const roleKey = String(role).trim().toLowerCase();
      if (isArchived === true && isCoreProtectedPersonnelRole(roleKey)) {
        return res.status(400).json({
          error: 'Core system personnel services cannot be archived because they are linked to campus dispatch routing.',
        });
      }

      const data = {
        available: Math.max(0, parseInt(available, 10) || 0),
        note: note ? String(note).trim() : null,
        updatedBy: actor.name,
        ...(label !== undefined && String(label).trim() ? { label: String(label).trim() } : {}),
        ...(typeof isArchived === 'boolean' ? { isArchived: isCoreProtectedPersonnelRole(roleKey) ? false : isArchived } : {}),
      };
      const row = await prisma.staffCapacity.upsert({
        where: { role: roleKey },
        update: data,
        create: {
          role: roleKey,
          label: formatPersonnelRoleLabel(roleKey, label),
          ...data,
        },
      });
      res.json(row);
    } catch (error) {
      console.error('PUT /api/staff-capacity error:', error);
      res.status(500).json({ error: 'Failed to save staff capacity' });
    }
  });

  app.delete('/api/staff-capacity', async (req, res) => {
    try {
      const { role, mode, userEmail } = req.body;
      const actor = await getActor(userEmail);
      if (!isGbmo(actor)) return res.status(403).json({ error: 'Only GBMO can manage personnel services.' });
      if (!role) return res.status(400).json({ error: 'role required' });

      const roleKey = String(role).trim().toLowerCase();
      if (isCoreProtectedPersonnelRole(roleKey)) {
        return res.status(400).json({
          error: 'Core system personnel services cannot be deleted or archived.',
        });
      }

      const isBuiltIn = DEFAULT_PERSONNEL_SERVICES.some((d) => d.role === roleKey);
      const usageCount = await prisma.reservationPersonnel.count({
        where: { role: roleKey },
      });

      // Built-in non-core roles or custom roles already referenced by reservations are archived to preserve history
      if (isBuiltIn || usageCount > 0 || mode === 'archive') {
        const archived = await prisma.staffCapacity.upsert({
          where: { role: roleKey },
          update: { isArchived: true, updatedBy: actor.name },
          create: {
            role: roleKey,
            label: formatPersonnelRoleLabel(roleKey),
            available: 0,
            isArchived: true,
            updatedBy: actor.name,
          },
        });
        return res.json({
          action: 'archived',
          row: archived,
          message:
            usageCount > 0
              ? `Archived "${archived.label || roleKey}" (used in ${usageCount} reservation record(s); hidden from new requests).`
              : `Archived "${archived.label || roleKey}" (hidden from new requests).`,
        });
      }

      await prisma.staffCapacity.deleteMany({ where: { role: roleKey } });
      return res.json({
        action: 'deleted',
        role: roleKey,
        message: `Removed custom personnel service "${formatPersonnelRoleLabel(roleKey)}".`,
      });
    } catch (error) {
      console.error('DELETE /api/staff-capacity error:', error);
      res.status(500).json({ error: 'Failed to remove personnel service' });
    }
  });

  // Unit head records the real names of the personnel assigned to a reservation (liability)
  app.patch('/api/reservation-personnel', async (req, res) => {
    try {
      const { id, names, userEmail } = req.body;
      const actor = await getActor(userEmail);
      if (!actor || !['staff', 'admin'].includes(actor.role)) {
        return res.status(403).json({ error: 'Only unit heads / GBMO can assign staff.' });
      }
      const row = await prisma.reservationPersonnel.findUnique({ where: { id } });
      if (!row) return res.status(404).json({ error: 'Personnel request not found' });
      const clean = (Array.isArray(names) ? names : []).map((n) => String(n).trim()).filter(Boolean);
      if (actor.role === 'staff' && actor.subtype && row.role && actor.subtype !== row.role &&
          !String(row.role).toLowerCase().includes(String(actor.subtype).toLowerCase())) {
        return res.status(403).json({ error: `You can only assign staff for your own unit (${actor.subtype}).` });
      }
      if (clean.length < (row.minStaff || 1)) {
        return res.status(400).json({ error: `At least ${row.minStaff || 1} staff name(s) are required.` });
      }
      if (row.maxStaff && clean.length > row.maxStaff) {
        return res.status(400).json({ error: `No more than ${row.maxStaff} staff may be assigned.` });
      }
      const updated = await prisma.reservationPersonnel.update({
        where: { id },
        data: { assignedNames: JSON.stringify(clean), assignedBy: actor.name, assignedAt: new Date() },
      });
      res.json(updated);
    } catch (error) {
      console.error('PATCH /api/reservation-personnel error:', error);
      res.status(500).json({ error: 'Failed to assign staff' });
    }
  });

  // ----------------------------------------------------------------
  // SMART SUGGESTIONS - alternative venues and dates for a taken slot
  // ----------------------------------------------------------------
  app.get('/api/suggestions', async (req, res) => {
    try {
      const { facilityName, dates, dateTimes, timeStart, timeEnd, attendees } = req.query;
      if (!facilityName) return res.status(400).json({ error: 'facilityName required' });

      let dateList = [];
      try { dateList = JSON.parse(String(dates || '[]')); } catch { dateList = []; }
      if (!Array.isArray(dateList) || dateList.length === 0) {
        if (timeStart) dateList = [new Date(String(timeStart)).toISOString()];
      }
      if (dateList.length === 0) return res.json({ venues: [], dates: [] });
      let timesMap = {};
      try { timesMap = JSON.parse(String(dateTimes || '{}')) || {}; } catch { timesMap = {}; }
      const need = parseInt(String(attendees || '0'), 10) || 0;

      const [facilities, reservations, blocked] = await Promise.all([
        prisma.facility.findMany({ where: { isAvailable: true } }),
        prisma.reservation.findMany({
          where: { status: { in: ['approved', 'confirmed'] } },
          include: { facility: true },
        }),
        prisma.blockedDate.findMany(),
      ]);
      const current = facilities.find((f) => f.name === facilityName);

      const candidateFor = (venueName, shiftDays = 0) => {
        const shifted = dateList.map((iso) => {
          const d = new Date(iso);
          d.setDate(d.getDate() + shiftDays);
          return d;
        });
        const shiftedTimes = {};
        dateList.forEach((iso, i) => {
          const oldKey = new Date(iso).toDateString();
          if (timesMap[oldKey]) shiftedTimes[shifted[i].toDateString()] = timesMap[oldKey];
        });
        return {
          facilityName: venueName,
          timeStart: shifted[0].toISOString(),
          timeEnd: new Date(shifted[shifted.length - 1].getTime() + (new Date(String(timeEnd || timeStart)).getTime() - new Date(String(timeStart)).getTime())).toISOString(),
          dates: JSON.stringify(shifted.map((d) => d.toISOString())),
          dateTimes: JSON.stringify(shiftedTimes),
          _shifted: shifted,
        };
      };

      const isBlocked = (venue, shifted) =>
        blocked.some((b) => {
          if (venue && b.facilityId !== venue.id) return false;
          return shifted.some((d) => d >= new Date(b.dateStart) && d <= new Date(b.dateEnd));
        });

      // Alternative venues for the SAME schedule
      const venues = facilities
        .filter((f) => f.name !== facilityName && f.type !== 'academic')
        .filter((f) => !need || f.capacity >= need)
        .filter((f) => {
          const cand = candidateFor(f.name, 0);
          return !findBookingConflict(cand, reservations) && !isBlocked(f, cand._shifted);
        })
        .sort((a, b) => {
          const sameTypeA = current && a.type === current.type ? 0 : 1;
          const sameTypeB = current && b.type === current.type ? 0 : 1;
          if (sameTypeA !== sameTypeB) return sameTypeA - sameTypeB;
          return Math.abs(a.capacity - need) - Math.abs(b.capacity - need);
        })
        .slice(0, 4)
        .map((f) => ({ id: f.id, name: f.name, capacity: f.capacity, type: f.type, rentalFee: f.rentalFee }));

      // Nearest alternative dates for the SAME venue
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const altDates = [];
      for (let n = 1; n <= 21 && altDates.length < 4; n += 1) {
        for (const shift of [n, -n]) {
          if (altDates.length >= 4) break;
          const cand = candidateFor(String(facilityName), shift);
          if (cand._shifted.some((d) => d <= today)) continue;
          if (findBookingConflict(cand, reservations)) continue;
          if (isBlocked(current, cand._shifted)) continue;
          altDates.push({
            shiftDays: shift,
            dates: cand._shifted.map((d) => d.toISOString()),
            label: cand._shifted
              .map((d) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }))
              .join(', '),
          });
        }
      }

      res.json({ venues, dates: altDates });
    } catch (error) {
      console.error('GET /api/suggestions error:', error);
      res.status(500).json({ error: 'Failed to build suggestions' });
    }
  });
}
