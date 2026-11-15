// Shared utilities for schedule-aware resource availability, catalog resolution, and dispatch transitions.

export const ACTIVE_RESERVATION_STATUSES = ['pending', 'approved', 'confirmed'];
export const ACTIVE_RESOURCE_REQUEST_STATUSES = ['pending', 'approved', 'prepared', 'issued'];
export const TERMINAL_RESERVATION_STATUSES = ['cancelled', 'rejected', 'expired'];

export const RESOURCE_ID_TO_DB_NAME = {
  philippineFlag: 'Philippine Flag',
  uncFlag: 'UNC Flag',
  aeratron: 'Aeratron',
  rostrum: 'Rostrum',
  redCarpet: 'Red Carpet',
  standbyGenerator: 'Standby Generator',
  aircon: 'Air Conditioner',
  airCooler: 'Air Cooler',
  cooler: 'Air Cooler',
  makoFan: 'Mako Fan',
  displayBoards: 'Display Boards',
  displayBoard: 'Display Boards',
  displayPanel: 'Display Panel',
  pavilionTable: 'Pavilion Table',
  monoblocChairs: 'Monobloc Chairs',
  longTable: 'Long Table',
  soundSystem: 'Sound System',
  internet: 'Internet / WiFi',
  projector: 'Multi-Media Projector',
  ledWall: 'LED Wall',
  microphone: 'Microphone (Wireless)',
  microphones: 'Microphone (Wireless)',
  computer: 'Computer',
  computers: 'Computer',
  printer: 'Printer',
  printers: 'Printer',
  projectionScreen: 'Projection Screen',
};

export const FRONTEND_TO_DB_NAME_ALIASES = {
  philippineflag: 'philippine flag',
  'philippine flag': 'philippine flag',
  uncflag: 'unc flag',
  'unc flag': 'unc flag',
  aeratron: 'aeratron',
  'aeratron fan': 'aeratron',
  rostrum: 'rostrum',
  'rostrum [rp]': 'rostrum',
  redcarpet: 'red carpet',
  'red carpet': 'red carpet',
  standbygenerator: 'standby generator',
  'standby generator': 'standby generator',
  aircon: 'air conditioner',
  'air conditioner': 'air conditioner',
  aircooler: 'air cooler',
  cooler: 'air cooler',
  'cooler [cf]': 'air cooler',
  'air coolers': 'air cooler',
  'air cooler': 'air cooler',
  makofan: 'mako fan',
  'mako fan': 'mako fan',
  displayboards: 'display boards',
  displayboard: 'display boards',
  'display board for tarp [db]': 'display boards',
  'display boards': 'display boards',
  displaypanel: 'display panel',
  'display panel [dp]': 'display panel',
  'display panel': 'display panel',
  paviliontable: 'pavilion table',
  'pavilion table [pt]': 'pavilion table',
  'pavilion table': 'pavilion table',
  monoblocchairs: 'monobloc chairs',
  'monobloc chairs': 'monobloc chairs',
  longtable: 'long table',
  'long table': 'long table',
  soundsystem: 'sound system',
  'sound system': 'sound system',
  projector: 'multi-media projector',
  'multi-media projector': 'multi-media projector',
  ledwall: 'led wall',
  'led wall': 'led wall',
  'led wall (to be approved by nstp)': 'led wall',
  microphone: 'microphone (wireless)',
  microphones: 'microphone (wireless)',
  'microphone (wireless)': 'microphone (wireless)',
  computer: 'computer',
  computers: 'computer',
  'computer(s)': 'computer',
  printer: 'printer',
  printers: 'printer',
  'printer(s)': 'printer',
  projectionscreen: 'projection screen',
  'projection screen': 'projection screen',
};

export function normalizeResourceKey(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function stripUiDecorations(raw) {
  return normalizeResourceKey(raw)
    .replace(/\s*\[[^\]]+\]\s*/g, ' ')
    .replace(/\s*\(to be approved by [^)]+\)\s*/gi, ' ')
    .replace(/\(s\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Resolve a frontend key (`db:12`, UI ID like `philippineFlag`, label like `Rostrum [RP]`,
 * or an exact future DB resource name) to a Resource row from the database.
 */
export function resolveResourceRecord(key, resources = []) {
  if (!key || !Array.isArray(resources) || resources.length === 0) return null;

  const strKey = String(key).trim();
  if (strKey.startsWith('db:')) {
    const rawId = strKey.slice(3).trim();
    if (rawId) {
      return resources.find((r) => String(r.id) === rawId) || null;
    }
  }

  // 1. Exact case-sensitive match
  const exact = resources.find((r) => r.name === strKey);
  if (exact) return exact;

  // 2. Normalized exact case-insensitive match
  const normKey = normalizeResourceKey(strKey);
  const byNorm = resources.find((r) => normalizeResourceKey(r.name) === normKey);
  if (byNorm) return byNorm;

  // 3. Direct ID -> DB name mapping
  if (RESOURCE_ID_TO_DB_NAME[strKey]) {
    const mappedNorm = normalizeResourceKey(RESOURCE_ID_TO_DB_NAME[strKey]);
    const byMappedId = resources.find((r) => normalizeResourceKey(r.name) === mappedNorm);
    if (byMappedId) return byMappedId;
  }

  // 4. Alias dictionary match (exact normalized or stripped)
  const strippedKey = stripUiDecorations(strKey);
  const aliasTarget =
    FRONTEND_TO_DB_NAME_ALIASES[normKey] || FRONTEND_TO_DB_NAME_ALIASES[strippedKey];
  if (aliasTarget) {
    const byAlias = resources.find((r) => normalizeResourceKey(r.name) === aliasTarget);
    if (byAlias) return byAlias;
  }

  // 5. Fallback stripped match (e.g. "Display Panel [DP]" -> "Display Panel")
  if (strippedKey) {
    const byStripped = resources.find((r) => stripUiDecorations(r.name) === strippedKey);
    if (byStripped) return byStripped;
  }

  return null;
}

/**
 * Compute currently lendable (usable) inventory for a Resource record.
 * Prefers good + fair condition stock when breakdown counts exist; otherwise subtracts
 * non-usable stock (underRepair + damaged + unrepairable) from total quantity.
 */
export function getUsableResourceQuantity(resource) {
  if (!resource) return 0;
  const total = Math.max(0, Number(resource.quantity) || 0);
  const good = Math.max(0, Number(resource.goodQuantity) || 0);
  const fair = Math.max(0, Number(resource.fairQuantity) || 0);
  const underRepair = Math.max(0, Number(resource.underRepairQuantity) || 0);
  const damaged = Math.max(0, Number(resource.damagedQuantity) || 0);
  const unrepairable = Math.max(0, Number(resource.unrepairableQuantity) || 0);
  const nonUsable = underRepair + damaged + unrepairable;

  if (good + fair > 0) {
    return good + fair;
  }
  if (nonUsable > 0) {
    return Math.max(0, total - nonUsable);
  }
  return total;
}

function parseJsonSafe(value) {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    if (trimmed.includes(',')) {
      return trimmed.split(',').map((s) => s.trim()).filter(Boolean);
    }
    return null;
  }
}

function toValidDate(val) {
  if (!val) return null;
  const d = val instanceof Date ? new Date(val.getTime()) : new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

function extractDateInfo(val) {
  if (!val) return null;
  const str = String(val).trim();
  const pureYmd = str.match(/^(\d{4}-\d{2}-\d{2})$/);
  if (pureYmd) {
    const [y, m, d] = pureYmd[1].split('-').map((n) => parseInt(n, 10));
    const localDate = new Date(y, m - 1, d, 0, 0, 0, 0);
    return { dateKey: pureYmd[1], dateStringKey: localDate.toDateString() };
  }
  const parsed = toValidDate(str);
  if (!parsed) return null;
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return { dateKey: `${y}-${m}-${d}`, dateStringKey: parsed.toDateString() };
}

function getSlotConfig(dtMap, dateInfo) {
  if (!dtMap || !dateInfo) return null;
  return dtMap[dateInfo.dateKey] || (dateInfo.dateStringKey ? dtMap[dateInfo.dateStringKey] : null) || null;
}

function parseTimeParts(timeVal) {
  if (!timeVal) return null;
  if (timeVal instanceof Date) {
    return { hours: timeVal.getHours(), minutes: timeVal.getMinutes(), seconds: timeVal.getSeconds() };
  }
  const str = String(timeVal).trim();
  // Full ISO timestamp?
  if (str.includes('T')) {
    const parsed = toValidDate(str);
    if (parsed) {
      return {
        exactDate: parsed,
        hours: parsed.getHours(),
        minutes: parsed.getMinutes(),
        seconds: parsed.getSeconds(),
      };
    }
  }
  // "HH:MM" or "HH:MM:SS" or "h:mm AM/PM"
  const match = str.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!match) return null;
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const seconds = parseInt(match[3] || '0', 10);
  const ampm = match[4]?.toUpperCase();
  if (ampm === 'PM' && hours < 12) hours += 12;
  if (ampm === 'AM' && hours === 12) hours = 0;
  return { hours, minutes, seconds };
}

function combineDateAndTime(dateKey, timeVal, fallbackDate) {
  const parts = parseTimeParts(timeVal);
  if (parts?.exactDate) return parts.exactDate;

  const ymd = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!ymd) return fallbackDate ? new Date(fallbackDate.getTime()) : null;

  const year = parseInt(ymd[1], 10);
  const month = parseInt(ymd[2], 10) - 1;
  const day = parseInt(ymd[3], 10);

  if (parts) {
    return new Date(year, month, day, parts.hours, parts.minutes, parts.seconds, 0);
  }
  if (fallbackDate) {
    return new Date(
      year,
      month,
      day,
      fallbackDate.getHours(),
      fallbackDate.getMinutes(),
      fallbackDate.getSeconds(),
      0
    );
  }
  return null;
}

/**
 * Expand a reservation or candidate schedule into normalized { start: Date, end: Date } slots.
 * Uses per-date `dates` + `dateTimes` when present so multi-day bookings with non-consecutive dates
 * (e.g. Nov 16 and Nov 22) do not lock unrelated dates in between (e.g. Nov 19).
 */
export function extractScheduleWindows({ dates, dateTimes, timeStart, timeEnd, startDate, endDate } = {}) {
  const rawStart = timeStart || startDate;
  const rawEnd = timeEnd || endDate;
  const fallbackStart = toValidDate(rawStart);
  const fallbackEnd = toValidDate(rawEnd);

  const parsedDatesRaw = parseJsonSafe(dates);
  const dateInfoList = Array.isArray(parsedDatesRaw)
    ? parsedDatesRaw.map(extractDateInfo).filter(Boolean)
    : [];

  const parsedDateTimes = parseJsonSafe(dateTimes);
  const dtMap = parsedDateTimes && typeof parsedDateTimes === 'object' && !Array.isArray(parsedDateTimes)
    ? parsedDateTimes
    : null;

  const firstCfg = dateInfoList.length === 1 ? getSlotConfig(dtMap, dateInfoList[0]) : null;
  const hasSingleOverride = Boolean(
    firstCfg?.startIso || firstCfg?.timeStart || firstCfg?.start || firstCfg?.endIso || firstCfg?.timeEnd || firstCfg?.end
  );

  // Single-date reservation/query without explicit per-date time overrides:
  // preserve exact fallback instant so ISO UTC test timestamps never drift across timezones.
  if (dateInfoList.length === 0 || (dateInfoList.length === 1 && !hasSingleOverride)) {
    if (fallbackStart && fallbackEnd) {
      return [{ start: fallbackStart, end: fallbackEnd }];
    }
  }

  const windows = [];
  const seenKeys = new Set();
  for (const dateInfo of dateInfoList) {
    if (seenKeys.has(dateInfo.dateKey)) continue;
    seenKeys.add(dateInfo.dateKey);

    const slotCfg = getSlotConfig(dtMap, dateInfo) || {};
    const startVal = slotCfg.startIso || slotCfg.timeStart || slotCfg.start || (!fallbackStart ? rawStart : null);
    const endVal = slotCfg.endIso || slotCfg.timeEnd || slotCfg.end || (!fallbackEnd ? rawEnd : null);

    let slotStart = combineDateAndTime(dateInfo.dateKey, startVal, fallbackStart);
    let slotEnd = combineDateAndTime(dateInfo.dateKey, endVal, fallbackEnd);

    if (!slotStart && slotEnd === null) continue;
    if (!slotStart) {
      slotStart = combineDateAndTime(dateInfo.dateKey, '00:00:00', null);
    }
    if (!slotEnd) {
      slotEnd = combineDateAndTime(dateInfo.dateKey, '23:59:59', null);
    }
    if (slotStart && slotEnd && slotEnd.getTime() > slotStart.getTime()) {
      windows.push({ start: slotStart, end: slotEnd });
    }
  }

  if (windows.length === 0 && fallbackStart && fallbackEnd && fallbackEnd.getTime() > fallbackStart.getTime()) {
    windows.push({ start: fallbackStart, end: fallbackEnd });
  }

  return windows;
}

export function doWindowsOverlap(a, b) {
  if (!a?.start || !a?.end || !b?.start || !b?.end) return false;
  return a.start.getTime() < b.end.getTime() && a.end.getTime() > b.start.getTime();
}

function getMaxWindowEnd(windows, fallbackEnd) {
  let maxMs = fallbackEnd ? fallbackEnd.getTime() : 0;
  for (const w of windows) {
    if (w?.end && w.end.getTime() > maxMs) {
      maxMs = w.end.getTime();
    }
  }
  return maxMs > 0 ? new Date(maxMs) : null;
}

/**
 * Compute per-resource available quantities for a requested schedule across DB resources and
 * active/unreturned ResourceRequest rows.
 *
 * Returns:
 * - `availability`: map keyed by `resource.name`, `"db:<id>"`, and legacy frontend UI IDs/aliases
 * - `availabilityById`: map keyed by numeric `resource.id`
 * - `resources`: enriched Resource list with `usableQuantity`, `availableQuantity`, `bookedQuantity`
 */
export async function computeInventoryAvailability(
  prisma,
  { startDate, endDate, dates, dateTimes, excludeReservationId, now = new Date() } = {}
) {
  const resources = await prisma.resource.findMany({
    orderBy: [{ category: 'asc' }, { name: 'asc' }],
  });

  const candidateWindows = extractScheduleWindows({
    startDate,
    endDate,
    dates,
    dateTimes,
  });

  const hasScheduleFilter = candidateWindows.length > 0;
  const hasExcludeId =
    excludeReservationId !== undefined &&
    excludeReservationId !== null &&
    String(excludeReservationId).trim() !== '';
  const excludeIdStr = hasExcludeId ? String(excludeReservationId).trim() : null;
  const nowMs = (now instanceof Date ? now : new Date(now)).getTime();

  let activeRequests = [];
  if (hasScheduleFilter) {
    activeRequests = await prisma.resourceRequest.findMany({
      where: {
        status: { in: ACTIVE_RESOURCE_REQUEST_STATUSES },
        ...(hasExcludeId ? { reservationId: { not: excludeReservationId } } : {}),
        reservation: {
          status: { notIn: TERMINAL_RESERVATION_STATUSES },
        },
      },
      include: {
        reservation: {
          select: {
            id: true,
            status: true,
            dates: true,
            dateTimes: true,
            timeStart: true,
            timeEnd: true,
          },
        },
      },
    });
  }

  // Group requests by resourceId for O(slots * requestsForResource) lookup
  const requestsByResourceId = new Map();
  for (const reqRow of activeRequests) {
    if (excludeIdStr && String(reqRow.reservationId) === excludeIdStr) continue;
    const resObj = reqRow.reservation;
    if (!resObj) continue;

    const resStatus = String(resObj.status || '').toLowerCase();
    const reqStatus = String(reqRow.status || '').toLowerCase();

    const isActiveRes = ACTIVE_RESERVATION_STATUSES.includes(resStatus);
    const isUnreturnedIssued = reqStatus === 'issued' && !TERMINAL_RESERVATION_STATUSES.includes(resStatus);
    if (!isActiveRes && !isUnreturnedIssued) continue;

    const existingWindows = extractScheduleWindows({
      dates: resObj.dates,
      dateTimes: resObj.dateTimes,
      timeStart: resObj.timeStart,
      timeEnd: resObj.timeEnd,
    });
    const existingMaxEnd = getMaxWindowEnd(existingWindows, toValidDate(resObj.timeEnd));

    const entry = {
      quantityRequested: Math.max(0, Number(reqRow.quantityRequested) || 0),
      isActiveRes,
      isIssued: reqStatus === 'issued',
      existingWindows,
      existingMaxEndMs: existingMaxEnd ? existingMaxEnd.getTime() : null,
    };

    if (!requestsByResourceId.has(reqRow.resourceId)) {
      requestsByResourceId.set(reqRow.resourceId, []);
    }
    requestsByResourceId.get(reqRow.resourceId).push(entry);
  }

  const availability = {};
  const availabilityById = {};
  const enrichedResources = [];

  for (const resource of resources) {
    const usable = getUsableResourceQuantity(resource);
    const reqList = requestsByResourceId.get(resource.id) || [];

    let maxBookedAcrossSlots = 0;

    if (hasScheduleFilter) {
      for (const candidateSlot of candidateWindows) {
        let slotBooked = 0;
        const candidateEndAfterNow = candidateSlot.end.getTime() > nowMs;

        for (const reqItem of reqList) {
          if (reqItem.quantityRequested <= 0) continue;

          const overlapsSlot =
            reqItem.isActiveRes &&
            reqItem.existingWindows.some((ew) => doWindowsOverlap(ew, candidateSlot));

          const overdueUnreturned =
            reqItem.isIssued &&
            reqItem.existingMaxEndMs !== null &&
            reqItem.existingMaxEndMs <= nowMs &&
            candidateEndAfterNow;

          if (overlapsSlot || overdueUnreturned) {
            slotBooked += reqItem.quantityRequested;
          }
        }

        if (slotBooked > maxBookedAcrossSlots) {
          maxBookedAcrossSlots = slotBooked;
        }
      }
    }

    const remaining = Math.max(0, usable - maxBookedAcrossSlots);

    availabilityById[resource.id] = remaining;
    availability[resource.name] = remaining;
    availability[`db:${resource.id}`] = remaining;

    enrichedResources.push({
      ...resource,
      usableQuantity: usable,
      bookedQuantity: maxBookedAcrossSlots,
      availableQuantity: remaining,
    });
  }

  // Expose legacy frontend IDs and aliases when present in DB
  for (const [uiId, dbName] of Object.entries(RESOURCE_ID_TO_DB_NAME)) {
    const matched = resolveResourceRecord(dbName, enrichedResources);
    if (matched) {
      availability[uiId] = availabilityById[matched.id];
    }
  }
  for (const [aliasKey, dbNormName] of Object.entries(FRONTEND_TO_DB_NAME_ALIASES)) {
    const matched = enrichedResources.find((r) => normalizeResourceKey(r.name) === dbNormName);
    if (matched && availability[aliasKey] === undefined) {
      availability[aliasKey] = availabilityById[matched.id];
    }
  }

  return {
    availability,
    availabilityById,
    resources: enrichedResources,
  };
}

/**
 * Resolve frontend resource requests (both `equipmentRequests` Record and/or `resourceRequests` array)
 * against the live `Resource` table. Supports aliased Step 3 names AND any future dynamically added resources.
 */
export async function resolveRequestedResources(prisma, { equipmentRequests, resourceRequests } = {}) {
  const allResources = await prisma.resource.findMany({
    select: {
      id: true,
      name: true,
      category: true,
      quantity: true,
      goodQuantity: true,
      fairQuantity: true,
      underRepairQuantity: true,
      damagedQuantity: true,
      unrepairableQuantity: true,
      rentalFee: true,
      managedBy: true,
    },
  });

  const aggregatedById = new Map();

  if (equipmentRequests && typeof equipmentRequests === 'object' && !Array.isArray(equipmentRequests)) {
    for (const [rawKey, rawQty] of Object.entries(equipmentRequests)) {
      const qty = Math.floor(Number(rawQty) || 0);
      if (qty <= 0) continue;
      const resource = resolveResourceRecord(rawKey, allResources);
      if (!resource) continue;

      const existing = aggregatedById.get(resource.id);
      if (existing) {
        existing.quantityRequested += qty;
      } else {
        aggregatedById.set(resource.id, {
          resourceId: resource.id,
          resource,
          quantityRequested: qty,
          feeSnapshot: Number(resource.rentalFee) || 0,
        });
      }
    }
  }

  if (Array.isArray(resourceRequests)) {
    for (const row of resourceRequests) {
      if (!row) continue;
      const qty = Math.floor(Number(row.quantityRequested) || 0);
      if (qty <= 0) continue;
      const resource = row.resourceId
        ? allResources.find((r) => String(r.id) === String(row.resourceId))
        : resolveResourceRecord(row.name, allResources);
      if (!resource) continue;

      const existing = aggregatedById.get(resource.id);
      if (existing) {
        existing.quantityRequested += qty;
      } else {
        aggregatedById.set(resource.id, {
          resourceId: resource.id,
          resource,
          quantityRequested: qty,
          feeSnapshot: Number(resource.rentalFee) || 0,
        });
      }
    }
  }

  const items = Array.from(aggregatedById.values());
  const hasIctResource = items.some(
    (item) => item.resource.managedBy === 'ict' || item.resource.category === 'ict'
  );
  const hasLedWall = items.some((item) =>
    normalizeResourceKey(item.resource.name).includes('led wall')
  );

  return {
    items,
    hasIctResource,
    hasLedWall,
  };
}

/**
 * Validate requested quantities against live schedule-based inventory availability.
 */
export async function validateResourceAvailability(
  prisma,
  { requestedItems = [], schedule = {}, excludeReservationId, now = new Date() } = {}
) {
  if (!requestedItems || requestedItems.length === 0) {
    return { ok: true, conflicts: [], availability: {}, availabilityById: {} };
  }

  const { availability, availabilityById } = await computeInventoryAvailability(prisma, {
    startDate: schedule.startDate || schedule.timeStart,
    endDate: schedule.endDate || schedule.timeEnd,
    dates: schedule.dates,
    dateTimes: schedule.dateTimes,
    excludeReservationId,
    now,
  });

  const conflicts = [];
  for (const item of requestedItems) {
    const resourceKey = String(item.resourceId);
    const requested = Math.max(0, Number(item.quantityRequested) || 0);
    if (requested <= 0) continue;

    const available = availabilityById[resourceKey] ?? 0;
    if (requested > available) {
      conflicts.push({
        resourceId: item.resourceId,
        resourceName: item.resource?.name || item.resourceName || `Resource #${resourceKey}`,
        requested,
        available,
      });
    }
  }

  return {
    ok: conflicts.length === 0,
    conflicts,
    availability,
    availabilityById,
  };
}

export function formatResourceConflictMessage(conflicts = []) {
  if (!conflicts || conflicts.length === 0) {
    return 'Requested resources are not available for the selected schedule.';
  }
  const details = conflicts
    .map((c) => `${c.resourceName} (requested ${c.requested}, only ${c.available} available)`)
    .join('; ');
  return `Insufficient resource inventory for the selected date and time: ${details}.`;
}

export const VALID_RESOURCE_REQUEST_STATUSES = [
  'pending',
  'approved',
  'prepared',
  'issued',
  'returned_good',
  'returned_damaged',
  'missing',
];

/**
 * Shared transition handler for PATCH /api/equipment-requests/:id or ?id=...
 * Guards against preparing/issuing items on cancelled/rejected/expired reservations
 * and keeps usable vs damaged/missing resource counts accurate on return.
 */
export async function applyEquipmentRequestUpdate(prisma, { id, status, user } = {}) {
  if (id === undefined || id === null || String(id).trim() === '') {
    return { errorStatus: 400, error: 'Valid equipment request ID is required' };
  }
  const reqId = id;
  if (!status || !VALID_RESOURCE_REQUEST_STATUSES.includes(status)) {
    return {
      errorStatus: 400,
      error: `Invalid status. Must be one of: ${VALID_RESOURCE_REQUEST_STATUSES.join(', ')}`,
    };
  }

  const existing = await prisma.resourceRequest.findUnique({
    where: { id: reqId },
    include: {
      reservation: {
        include: {
          user: { select: { id: true, name: true, email: true } },
          facility: { select: { id: true, name: true } },
        },
      },
      resource: true,
    },
  });

  if (!existing) {
    return { errorStatus: 404, error: 'Equipment request not found' };
  }

  const resStatus = String(existing.reservation?.status || '').toLowerCase();
  if (
    TERMINAL_RESERVATION_STATUSES.includes(resStatus) &&
    ['pending', 'approved', 'prepared', 'issued'].includes(status)
  ) {
    return {
      errorStatus: 400,
      error: `Cannot mark equipment as '${status}' because this reservation is already ${resStatus}.`,
    };
  }

  const prevStatus = existing.status;
  const affected = Math.max(0, Number(existing.quantityRequested) || 0);
  const resource = existing.resource;

  if (resource && affected > 0 && prevStatus !== status) {
    const total = Math.max(0, Number(resource.quantity) || 0);
    let good = Math.max(0, Number(resource.goodQuantity) || 0);
    let fair = Math.max(0, Number(resource.fairQuantity) || 0);
    const underRepair = Math.max(0, Number(resource.underRepairQuantity) || 0);
    let damaged = Math.max(0, Number(resource.damagedQuantity) || 0);
    const unrepairable = Math.max(0, Number(resource.unrepairableQuantity) || 0);
    const hasBreakdown = good + fair + underRepair + damaged + unrepairable > 0;

    let newTotal = total;
    let changed = false;

    const wasProblemReturn = prevStatus === 'returned_damaged' || prevStatus === 'missing';
    const isProblemReturn = status === 'returned_damaged' || status === 'missing';

    // Reverse prior problem return if correcting to returned_good / another active state
    if (prevStatus === 'returned_damaged' && !isProblemReturn) {
      const restore = Math.min(affected, damaged);
      damaged = Math.max(0, damaged - restore);
      if (hasBreakdown) {
        good += restore;
      }
      changed = true;
    } else if (prevStatus === 'missing' && !isProblemReturn) {
      newTotal = total + affected;
      if (hasBreakdown) {
        good += affected;
      }
      changed = true;
    }

    // Apply new problem return
    if (status === 'returned_damaged' && !wasProblemReturn) {
      if (!hasBreakdown) {
        good = Math.max(0, newTotal - affected);
      } else if (good + fair > 0) {
        const deductGood = Math.min(good, affected);
        good -= deductGood;
        const remainingDeduct = affected - deductGood;
        if (remainingDeduct > 0) {
          fair = Math.max(0, fair - remainingDeduct);
        }
      }
      damaged += affected;
      changed = true;
    } else if (status === 'missing' && !wasProblemReturn) {
      if (hasBreakdown && good + fair > 0) {
        const deductGood = Math.min(good, affected);
        good -= deductGood;
        const remainingDeduct = affected - deductGood;
        if (remainingDeduct > 0) {
          fair = Math.max(0, fair - remainingDeduct);
        }
      }
      newTotal = Math.max(0, newTotal - affected);
      changed = true;
    }

    if (changed) {
      await prisma.resource.update({
        where: { id: resource.id },
        data: {
          quantity: newTotal,
          goodQuantity: good,
          fairQuantity: fair,
          damagedQuantity: damaged,
        },
      });
    }
  }

  const updated = await prisma.resourceRequest.update({
    where: { id: reqId },
    data: { status },
    include: {
      reservation: {
        include: {
          user: { select: { name: true, email: true, department: true } },
          facility: { select: { name: true } },
        },
      },
      resource: true,
    },
  });

  if (prisma.auditLog && user?.id) {
    try {
      await prisma.auditLog.create({
        data: {
          userId: user.id,
          performedBy: user.email || String(user.id),
          action: 'EQUIPMENT_REQUEST_UPDATED',
          entityType: 'ResourceRequest',
          entityId: String(reqId),
          newValue: JSON.stringify({
            previousStatus: prevStatus,
            newStatus: status,
            resourceId: existing.resourceId,
            resourceName: existing.resource?.name,
            quantityRequested: existing.quantityRequested,
            reservationId: existing.reservationId,
          }),
        },
      });
    } catch {
      // Audit logging is best-effort
    }
  }

  return {
    updated: {
      ...updated,
      equipment: updated.resource,
    },
  };
}
