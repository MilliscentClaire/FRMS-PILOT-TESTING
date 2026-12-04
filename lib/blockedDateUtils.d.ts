export type BlockedEventCategory = 'internal_academic' | 'internal_non_academic' | 'external';

export const BLOCKED_EVENT_TYPE_OPTIONS: ReadonlyArray<{
  value: BlockedEventCategory;
  label: string;
}>;

export function normalizeBlockedEventTypes(input?: string | string[] | null): string;
export function resolveBookingEventCategory(params?: {
  userRole?: string | null;
  formVariant?: string | null;
  activityType?: string | null;
}): BlockedEventCategory;
export function doesBlockApplyToEventCategory(
  blockedEventTypes: string | null | undefined,
  eventCategory?: string | null
): boolean;
export function formatBlockedEventTypesLabel(blockedEventTypes?: string | null): string;
