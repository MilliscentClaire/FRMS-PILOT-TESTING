export interface TimeSlot {
  dateKey: string; // e.g. "Tue Nov 17 2026"
  dateLabel: string; // e.g. "Nov 17, 2026"
  startStr: string; // "HH:mm"
  endStr: string; // "HH:mm"
  startMinutes: number;
  endMinutes: number;
}

export const DEFAULT_TURNAROUND_BUFFER_MINUTES = 60;

export interface ConflictDetail {
  reservationId?: string;
  facilityName: string;
  purpose?: string;
  dateKey: string;
  dateLabel: string;
  existingStart: string;
  existingEnd: string;
  requestedStart: string;
  requestedEnd: string;
  isTurnaroundConflict?: boolean;
}

function padHM(h: number, m: number): string {
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function parseTimeToMinutes(timeStr?: string | null): number | null {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const parts = timeStr.trim().split(':');
  if (parts.length < 2) return null;
  const hours = Number(parts[0]);
  const minutes = Number(parts[1]);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return null;
  return hours * 60 + minutes;
}

export function formatTime12Hour(timeStr: string): string {
  const mins = parseTimeToMinutes(timeStr);
  if (mins === null) return timeStr;
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function normalizeVenueTokens(venueName?: string | null): string[] {
  if (!venueName) return [];
  return String(venueName)
    .split(/\s*(?:\||&)\s*/)
    .map((part) =>
      part
        .trim()
        .toLowerCase()
        .replace(/^lobby\s*-\s*/i, '')
        .replace(/^grounds\s+in\s+front\s+of\s+/i, '')
        .trim(),
    )
    .filter(Boolean);
}

export function isSameOrOverlappingVenue(
  venueA?: string | null,
  venueB?: string | null,
): boolean {
  const tokensA = normalizeVenueTokens(venueA);
  const tokensB = normalizeVenueTokens(venueB);
  if (tokensA.length === 0 || tokensB.length === 0) return false;
  return tokensA.some((a) => tokensB.includes(a));
}

function parseDateLocalSafe(raw: string | Date): Date {
  if (raw instanceof Date) return raw;
  const str = String(raw || '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 0, 0, 0, 0);
  }
  return new Date(str);
}

function formatLocalYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function extractReservationTimeSlots(reservation: {
  timeStart: string | Date;
  timeEnd: string | Date;
  dates?: string | null;
  dateTimes?: string | null;
}): TimeSlot[] {
  let datesList: Date[] = [];
  let parsedTimes: Record<string, { start: string; end: string }> = {};

  try {
    if (reservation.dates) {
      const parsed =
        typeof reservation.dates === 'string'
          ? JSON.parse(reservation.dates)
          : reservation.dates;
      if (Array.isArray(parsed) && parsed.length > 0) {
        datesList = parsed
          .map((d) => parseDateLocalSafe(d))
          .filter((d) => !Number.isNaN(d.getTime()));
      }
    }
  } catch {
    // Fallback to timeStart
  }

  try {
    if (reservation.dateTimes) {
      const parsed =
        typeof reservation.dateTimes === 'string'
          ? JSON.parse(reservation.dateTimes)
          : reservation.dateTimes;
      if (parsed && typeof parsed === 'object') {
        parsedTimes = parsed;
      }
    }
  } catch {
    // Ignore malformed dateTimes
  }

  const startObj = new Date(reservation.timeStart);
  const endObj = new Date(reservation.timeEnd);
  if (datesList.length === 0 && !Number.isNaN(startObj.getTime())) {
    datesList = [startObj];
  }

  const defaultStart = !Number.isNaN(startObj.getTime())
    ? padHM(startObj.getHours(), startObj.getMinutes())
    : '00:00';
  const defaultEnd = !Number.isNaN(endObj.getTime())
    ? padHM(endObj.getHours(), endObj.getMinutes())
    : '23:59';

  const slots: TimeSlot[] = [];
  for (const date of datesList) {
    const dateKey = date.toDateString();
    const ymdKey = formatLocalYmd(date);
    const dt = parsedTimes[ymdKey] || parsedTimes[dateKey];
    const startStr = dt?.start || defaultStart;
    const endStr = dt?.end || defaultEnd;
    const startMinutes = parseTimeToMinutes(startStr);
    const endMinutes = parseTimeToMinutes(endStr);
    if (startMinutes === null || endMinutes === null) continue;

    slots.push({
      dateKey,
      dateLabel: date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      startStr,
      endStr,
      startMinutes,
      endMinutes,
    });
  }

  return slots;
}

export function findBookingConflict(
  candidate: {
    id?: string;
    facilityName: string;
    timeStart: string | Date;
    timeEnd: string | Date;
    dates?: string | null;
    dateTimes?: string | null;
  },
  existingReservations: Array<{
    id?: string;
    status?: string;
    purpose?: string;
    facility?: { name?: string } | string | null;
    facilityName?: string;
    timeStart: string | Date;
    timeEnd: string | Date;
    dates?: string | null;
    dateTimes?: string | null;
  }>,
  statusesToCheck: string[] = ['approved', 'confirmed'],
  turnaroundBufferMinutes: number = DEFAULT_TURNAROUND_BUFFER_MINUTES,
): ConflictDetail | null {
  const candidateSlots = extractReservationTimeSlots(candidate);
  if (candidateSlots.length === 0 || !candidate.facilityName) return null;

  for (const existing of existingReservations) {
    if (candidate.id && existing.id && candidate.id === existing.id) continue;

    const status = (existing.status || '').toLowerCase();
    if (!statusesToCheck.includes(status)) continue;

    const existingFacilityName =
      typeof existing.facility === 'string'
        ? existing.facility
        : existing.facility?.name || existing.facilityName || '';

    if (!isSameOrOverlappingVenue(candidate.facilityName, existingFacilityName)) {
      continue;
    }

    const existingSlots = extractReservationTimeSlots(existing);
    for (const reqSlot of candidateSlots) {
      for (const exSlot of existingSlots) {
        if (reqSlot.dateKey !== exSlot.dateKey) continue;
        // Overlap + minimum 1-hour preparation/reset turnaround buffer condition
        const directOverlap =
          reqSlot.startMinutes < exSlot.endMinutes &&
          reqSlot.endMinutes > exSlot.startMinutes;
        const bufferedOverlap =
          reqSlot.startMinutes < exSlot.endMinutes + turnaroundBufferMinutes &&
          reqSlot.endMinutes + turnaroundBufferMinutes > exSlot.startMinutes;
        if (bufferedOverlap) {
          return {
            reservationId: existing.id,
            facilityName: existingFacilityName || candidate.facilityName,
            purpose: existing.purpose,
            dateKey: reqSlot.dateKey,
            dateLabel: reqSlot.dateLabel,
            existingStart: exSlot.startStr,
            existingEnd: exSlot.endStr,
            requestedStart: reqSlot.startStr,
            requestedEnd: reqSlot.endStr,
            isTurnaroundConflict: !directOverlap,
          };
        }
      }
    }
  }

  return null;
}

export function formatConflictMessage(conflict: ConflictDetail): string {
  const start12 = formatTime12Hour(conflict.existingStart);
  const end12 = formatTime12Hour(conflict.existingEnd);
  if (conflict.isTurnaroundConflict) {
    return `"${conflict.facilityName}" is booked on ${conflict.dateLabel} from ${start12} to ${end12} and requires a mandatory 1-hour preparation and reset interval between events.`;
  }
  return `"${conflict.facilityName}" is already booked and approved on ${conflict.dateLabel} from ${start12} to ${end12}. Please select a different venue, date, or time.`;
}
