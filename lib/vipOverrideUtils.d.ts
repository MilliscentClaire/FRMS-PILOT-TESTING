export interface VipOverrideActor {
  id?: string;
  name?: string;
  email?: string;
  role?: string | null;
  subtype?: string | null;
  isSuperUser?: boolean | null;
}

export function canPerformVipOverride(user?: VipOverrideActor | null): boolean;
export function findAllBookingConflicts(
  candidate: any,
  existingReservations: any[],
  findBookingConflict: Function,
  statusesToCheck?: string[],
): Array<{ reservation: any; conflict: any }>;
export function formatAlternativeSuggestionsText(suggestions: {
  venues?: Array<{ id?: string; name: string; capacity?: number }>;
  dates?: Array<{ shiftDays?: number; label: string }>;
}): string;
export function computeAlternativeSuggestions(params: {
  prisma: any;
  reservation: any;
  findBookingConflict: Function;
  excludeReservationIds?: string[];
}): Promise<{ venues: any[]; dates: any[] }>;
export function preemptConflictingReservations(params: {
  prisma: any;
  actorUser: VipOverrideActor;
  conflictingEntries: Array<{ reservation: any; conflict: any }>;
  vipEventPurpose: string;
  vipAuthority: string;
  overrideReason: string;
  newReservationId?: string | null;
  findBookingConflict: Function;
}): Promise<{ displaced: any[] }>;
