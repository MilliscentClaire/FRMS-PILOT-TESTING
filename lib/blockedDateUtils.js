/**
 * Shared Facility Date Blocking utilities (event-type scoping).
 * Used by server/index.js and components/FacilityBlocking.tsx.
 */

export const BLOCKED_EVENT_TYPE_OPTIONS = [
  { value: 'internal_academic', label: 'Internal Academic' },
  { value: 'internal_non_academic', label: 'Internal Non-Academic' },
  { value: 'external', label: 'External / Guest' },
];

const VALID_EVENT_TYPES = new Set(BLOCKED_EVENT_TYPE_OPTIONS.map((o) => o.value));

/**
 * Normalize blockedEventTypes input into 'all' or a sorted comma-separated string.
 */
export function normalizeBlockedEventTypes(input) {
  if (!input || input === 'all') return 'all';
  const rawList = Array.isArray(input)
    ? input
    : String(input)
        .split(',')
        .map((s) => s.trim().toLowerCase());

  if (rawList.includes('all')) return 'all';

  const valid = Array.from(new Set(rawList.filter((v) => VALID_EVENT_TYPES.has(v)))).sort();
  if (valid.length === 0 || valid.length === VALID_EVENT_TYPES.size) {
    return 'all';
  }
  return valid.join(',');
}

/**
 * Resolve a booking's canonical event category for blocked-date matching.
 */
export function resolveBookingEventCategory({ userRole, formVariant, activityType } = {}) {
  const role = String(userRole || '').trim().toLowerCase();
  const variant = String(formVariant || '').trim().toLowerCase();
  const act = String(activityType || '').trim().toLowerCase();

  if (role === 'guest' || variant === 'external') {
    return 'external';
  }
  if (
    variant === 'internal-non-academic' ||
    variant === 'non_academic' ||
    act === 'student' ||
    act === 'non_academic'
  ) {
    return 'internal_non_academic';
  }
  return 'internal_academic';
}

/**
 * Check whether a BlockedDate's blockedEventTypes applies to a given booking event category.
 */
export function doesBlockApplyToEventCategory(blockedEventTypes, eventCategory) {
  const normalized = normalizeBlockedEventTypes(blockedEventTypes);
  if (normalized === 'all') return true;
  if (!eventCategory) return true;
  const list = normalized.split(',');
  return list.includes(String(eventCategory).trim().toLowerCase());
}

/**
 * Human-readable label for a BlockedDate's blockedEventTypes.
 */
export function formatBlockedEventTypesLabel(blockedEventTypes) {
  const normalized = normalizeBlockedEventTypes(blockedEventTypes);
  if (normalized === 'all') return 'All Event Types';
  const map = new Map(BLOCKED_EVENT_TYPE_OPTIONS.map((o) => [o.value, o.label]));
  return normalized
    .split(',')
    .map((v) => map.get(v) || v)
    .join(', ');
}
