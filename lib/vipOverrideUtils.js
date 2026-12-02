// Controlled VIP / Higher Authority Override & Preemption Utilities
// Strict authority gate: only VPAA, GBMO Superintendent, or Global Admin may
// preempt an already-approved reservation for a documented VIP immediate event.

const ALLOWED_ADMIN_SUBTYPES = new Set([
  '',
  'gbmo',
  'vp_admin',
  'vp-admin',
  'vpaa',
  'global_admin',
]);

export function canPerformVipOverride(user) {
  if (!user) return false;
  if (user.isSuperUser === true) return true;
  const role = String(user.role || '').trim().toLowerCase();
  const subtype = String(user.subtype || '').trim().toLowerCase();
  if (role === 'admin' && ALLOWED_ADMIN_SUBTYPES.has(subtype)) {
    return true;
  }
  return false;
}

/**
 * Find ALL approved/confirmed reservations that overlap a candidate booking.
 */
export function findAllBookingConflicts(
  candidate,
  existingReservations,
  findBookingConflict,
  statusesToCheck = ['approved', 'confirmed'],
) {
  if (!Array.isArray(existingReservations) || typeof findBookingConflict !== 'function') {
    return [];
  }
  const conflicts = [];
  const seenIds = new Set();
  for (const existing of existingReservations) {
    if (!existing || (existing.id && seenIds.has(existing.id))) continue;
    const hit = findBookingConflict(candidate, [existing], statusesToCheck);
    if (hit) {
      if (existing.id) seenIds.add(existing.id);
      conflicts.push({ reservation: existing, conflict: hit });
    }
  }
  return conflicts;
}

/**
 * Compute conflict-free alternative venues and nearest dates for a displaced reservation.
 */
export async function computeAlternativeSuggestions({
  prisma,
  reservation,
  findBookingConflict,
  excludeReservationIds = [],
}) {
  if (!prisma?.facility || !prisma?.reservation || typeof findBookingConflict !== 'function') {
    return { venues: [], dates: [] };
  }
  const facilityName = reservation?.facility?.name || reservation?.facilityName || '';
  if (!facilityName) return { venues: [], dates: [] };

  let dateList = [];
  try {
    dateList = JSON.parse(String(reservation.dates || '[]'));
  } catch {
    dateList = [];
  }
  if (!Array.isArray(dateList) || dateList.length === 0) {
    if (reservation.timeStart) dateList = [new Date(reservation.timeStart).toISOString()];
  }
  if (dateList.length === 0) return { venues: [], dates: [] };

  let timesMap = {};
  try {
    timesMap = JSON.parse(String(reservation.dateTimes || '{}')) || {};
  } catch {
    timesMap = {};
  }
  const need = Number(reservation.expectedAttendees) || 0;
  const durationMs = Math.max(
    60 * 60 * 1000,
    new Date(reservation.timeEnd || reservation.timeStart).getTime() -
      new Date(reservation.timeStart).getTime(),
  );

  const excludeSet = new Set(excludeReservationIds.filter(Boolean));
  const [facilities, rawReservations, blocked] = await Promise.all([
    prisma.facility.findMany({ where: { isAvailable: true } }),
    prisma.reservation.findMany({
      where: { status: { in: ['approved', 'confirmed'] } },
      include: { facility: true },
    }),
    prisma.blockedDate ? prisma.blockedDate.findMany() : Promise.resolve([]),
  ]);

  const reservations = rawReservations.filter((r) => !excludeSet.has(r.id));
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
      timeEnd: new Date(shifted[shifted.length - 1].getTime() + durationMs).toISOString(),
      dates: JSON.stringify(shifted.map((d) => d.toISOString())),
      dateTimes: JSON.stringify(shiftedTimes),
      _shifted: shifted,
    };
  };

  const isBlocked = (venue, shifted) =>
    (blocked || []).some((b) => {
      if (venue && b.facilityId !== venue.id) return false;
      return shifted.some((d) => d >= new Date(b.dateStart) && d <= new Date(b.dateEnd));
    });

  const venues = facilities
    .filter((f) => f.name !== facilityName && f.type !== 'academic')
    .filter((f) => !need || (f.capacity || 0) >= need)
    .filter((f) => {
      const cand = candidateFor(f.name, 0);
      return !findBookingConflict(cand, reservations) && !isBlocked(f, cand._shifted);
    })
    .sort((a, b) => {
      const sameTypeA = current && a.type === current.type ? 0 : 1;
      const sameTypeB = current && b.type === current.type ? 0 : 1;
      if (sameTypeA !== sameTypeB) return sameTypeA - sameTypeB;
      return Math.abs((a.capacity || 0) - need) - Math.abs((b.capacity || 0) - need);
    })
    .slice(0, 3)
    .map((f) => ({ id: f.id, name: f.name, capacity: f.capacity }));

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const altDates = [];
  for (let n = 1; n <= 14 && altDates.length < 3; n += 1) {
    for (const shift of [n, -n]) {
      if (altDates.length >= 3) break;
      const cand = candidateFor(facilityName, shift);
      if (cand._shifted.some((d) => d <= today)) continue;
      if (findBookingConflict(cand, reservations)) continue;
      if (isBlocked(current, cand._shifted)) continue;
      altDates.push({
        shiftDays: shift,
        label: cand._shifted
          .map((d) =>
            d.toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            }),
          )
          .join(', '),
      });
    }
  }

  return { venues, dates: altDates };
}

export function formatAlternativeSuggestionsText(suggestions) {
  const parts = [];
  if (suggestions?.venues?.length > 0) {
    parts.push(
      `Available alternative venues on the same date: ${suggestions.venues
        .map((v) => `${v.name} (cap. ${v.capacity})`)
        .join(', ')}`,
    );
  }
  if (suggestions?.dates?.length > 0) {
    parts.push(
      `Nearest open dates at the same venue: ${suggestions.dates
        .map((d) => d.label)
        .join(' | ')}`,
    );
  }
  return parts.join('. ');
}

/**
 * Displace conflicting approved/confirmed reservations for an authorized VIP override:
 * - Cancels the displaced reservation, open workflow stages, and resource requests
 * - Computes conflict-free alternative venues & dates
 * - Posts a Heads-Up Note on the displaced reservation
 * - Notifies the displaced requester (and adviser if registered)
 * - Writes an AuditLog entry for full accountability
 */
export async function preemptConflictingReservations({
  prisma,
  actorUser,
  conflictingEntries,
  vipEventPurpose,
  vipAuthority,
  overrideReason,
  newReservationId = null,
  findBookingConflict,
}) {
  const displacedSummary = [];
  const cleanAuthority = String(vipAuthority || 'VPAA / GBMO Authority').trim();
  const cleanReason = String(overrideReason || '').trim();
  const preemptTag = `[PREEMPTED BY VIP EVENT — ${cleanAuthority}] ${cleanReason}`.trim();
  const excludeIds = conflictingEntries.map((e) => e.reservation?.id).filter(Boolean);

  for (const entry of conflictingEntries) {
    const displaced = entry.reservation;
    if (!displaced?.id) continue;

    const facilityName = displaced.facility?.name || entry.conflict?.facilityName || 'the venue';

    // 1. Transition displaced reservation to cancelled and stamp preemption tag
    const existingNote = displaced.specialConsideration
      ? `${displaced.specialConsideration}\n${preemptTag}`
      : preemptTag;
    await prisma.reservation.update({
      where: { id: displaced.id },
      data: {
        status: 'cancelled',
        specialConsideration: existingNote,
      },
    });

    // 2. Cancel open workflow stages and release reserved equipment stock
    if (prisma.workflowStage) {
      await prisma.workflowStage.updateMany({
        where: {
          reservationId: displaced.id,
          status: { in: ['pending', 'waiting'] },
        },
        data: {
          status: 'cancelled',
          comments: preemptTag,
        },
      });
    }
    if (prisma.resourceRequest) {
      await prisma.resourceRequest.updateMany({
        where: {
          reservationId: displaced.id,
          status: { in: ['pending', 'prepared'] },
        },
        data: { status: 'cancelled' },
      });
    }

    // 3. Generate conflict-free alternative venues/dates
    let suggestions = { venues: [], dates: [] };
    try {
      suggestions = await computeAlternativeSuggestions({
        prisma,
        reservation: displaced,
        findBookingConflict,
        excludeReservationIds: excludeIds,
      });
    } catch {
      suggestions = { venues: [], dates: [] };
    }
    const suggestionsText = formatAlternativeSuggestionsText(suggestions);

    const noticeBody = [
      `Your approved reservation "${displaced.purpose}" at ${facilityName} was displaced by an authorized VIP / Higher Authority override (${cleanAuthority}) executed by ${actorUser?.name || actorUser?.email || 'Admin'} for "${vipEventPurpose}".`,
      `Reason: ${cleanReason}.`,
      suggestionsText
        ? `Suggested alternatives to re-book: ${suggestionsText}.`
        : 'Please contact GBMO to re-book an alternative venue or schedule.',
    ].join(' ');

    // 4. Post a Heads-Up Note on the displaced reservation
    if (prisma.reservationNote) {
      await prisma.reservationNote.create({
        data: {
          reservationId: displaced.id,
          kind: 'heads-up',
          authorEmail: actorUser?.email || 'admin.gbmo@unc.edu.ph',
          authorName: actorUser?.name || 'VIP Override Authority',
          authorRole: actorUser?.subtype || actorUser?.role || 'admin',
          message: noticeBody,
        },
      });
    }

    // 5. Notify the displaced requester (and their adviser if they have an account)
    if (prisma.notification) {
      const notifiedIds = new Set();
      if (displaced.userId) {
        notifiedIds.add(displaced.userId);
        await prisma.notification.create({
          data: {
            type: 'cancelled',
            title: 'Event Displaced by VIP / Higher Authority Override',
            message: noticeBody,
            userId: displaced.userId,
            reservationId: displaced.id,
          },
        });
      }
      if (displaced.adviserEmail && prisma.user) {
        const adviser = await prisma.user.findUnique({
          where: { email: displaced.adviserEmail },
          select: { id: true },
        });
        if (adviser?.id && !notifiedIds.has(adviser.id)) {
          await prisma.notification.create({
            data: {
              type: 'cancelled',
              title: 'Advised Event Displaced by VIP Override',
              message: noticeBody,
              userId: adviser.id,
              reservationId: displaced.id,
            },
          });
        }
      }
    }

    // 6. Log full override audit trail
    if (prisma.auditLog) {
      await prisma.auditLog.create({
        data: {
          action: 'vip_override_preemption',
          entityType: 'Reservation',
          entityId: displaced.id,
          oldValue: JSON.stringify({
            status: displaced.status,
            purpose: displaced.purpose,
            facility: facilityName,
            requesterEmail: displaced.user?.email || null,
          }),
          newValue: JSON.stringify({
            status: 'cancelled',
            preemptedByReservationId: newReservationId,
            vipEventPurpose,
            vipAuthority: cleanAuthority,
            overrideReason: cleanReason,
            suggestions,
          }),
          performedBy: actorUser?.email || 'system',
          userId: actorUser?.id || null,
        },
      });
    }

    displacedSummary.push({
      id: displaced.id,
      purpose: displaced.purpose,
      facilityName,
      requesterName: displaced.user?.name || null,
      requesterEmail: displaced.user?.email || null,
      suggestions,
    });
  }

  return { displaced: displacedSummary };
}
