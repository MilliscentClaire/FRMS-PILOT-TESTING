// Per-user auto-saved draft storage for RequestForm (localStorage)
// Prevents progress loss on accidental page refresh while keeping drafts
// isolated per user and skipping large base64 file payloads.

import type { FacilityFormVariant } from './formTypeRules';
import type { InvitedPerson } from '../components/request-form/types';

export const REQUEST_DRAFT_VERSION = 1;
export const REQUEST_DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface RequestFormDraft {
  version: number;
  savedAt: number;
  currentStep: number;
  formVariant: FacilityFormVariant;
  activityType: string;
  customActivityType: string;
  eventName: string;
  programDetails: string;
  selectedDateIsos: string[];
  timeStart: string;
  timeEnd: string;
  dateTimes: Record<string, { start: string; end: string }>;
  suspendClasses: boolean;
  offsetDetails: string;
  hasExternalGuests: boolean;
  invitedPersons: InvitedPerson[];
  requestingDept: string;
  requestingOrg: string;
  customOrganization: string;
  participants: string;
  contactPerson: string;
  contactPhone: string;
  contactEmail: string;
  paymentAmount: string;
  venueCategory: string;
  selectedVenue: string;
  selectedCourts: string[];
  classrooms: { id: string; building: string; room: string }[];
  lobbyBldg: string;
  frontBldg: string;
  expectedNumber: string;
  selectedResources: Record<string, boolean>;
  resourceQuantities: Record<string, string>;
  otherResource: string;
  selectedICT: Record<string, boolean>;
  ictQuantities: Record<string, string>;
  otherICT: string;
  selectedVenueAmenities: Record<string, boolean>;
  selectedPersonnel: Record<string, boolean>;
  personnelCounts: Record<string, { min: number; max: number }>;
  adviserName: string;
  adviserEmail: string;
  isFundraising: boolean;
  isJointSponsored: boolean;
  outsidePartnerName: string;
  isVipException: boolean;
  vipAuthority: string;
  vipOverrideConflict: boolean;
  vipOverrideReason: string;
  layoutFileUrl: string;
  layoutDescription: string;
  specialConsideration: string;
  supportingLetterName: string;
  hadSupportingLetterFile?: boolean;
  agreedToGuidelines: boolean;
}

export function getRequestDraftKey(user?: { id?: string; email?: string } | null): string {
  const identity = String(user?.id || user?.email || 'anonymous').trim().toLowerCase();
  return `freas_request_draft_${identity}`;
}

export function hasMeaningfulDraftContent(draft: Partial<RequestFormDraft>): boolean {
  return Boolean(
    draft.eventName?.trim() ||
      draft.programDetails?.trim() ||
      draft.activityType?.trim() ||
      (draft.selectedDateIsos && draft.selectedDateIsos.length > 0) ||
      draft.selectedVenue?.trim() ||
      draft.venueCategory?.trim() ||
      (draft.selectedCourts && draft.selectedCourts.length > 0) ||
      draft.expectedNumber?.trim() ||
      draft.layoutDescription?.trim() ||
      draft.layoutFileUrl?.trim() ||
      draft.outsidePartnerName?.trim() ||
      draft.supportingLetterName?.trim() ||
      draft.specialConsideration?.trim() ||
      Object.values(draft.selectedResources || {}).some(Boolean) ||
      Object.values(draft.selectedICT || {}).some(Boolean) ||
      Object.values(draft.selectedVenueAmenities || {}).some(Boolean) ||
      Object.values(draft.selectedPersonnel || {}).some(Boolean),
  );
}

export function saveRequestDraft(key: string, draft: RequestFormDraft): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(draft));
    return true;
  } catch {
    // Storage full or unavailable (e.g., private browsing)
    return false;
  }
}

export function loadRequestDraft(key: string, nowMs: number = Date.now()): RequestFormDraft | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RequestFormDraft>;
    if (!parsed || parsed.version !== REQUEST_DRAFT_VERSION) {
      window.localStorage.removeItem(key);
      return null;
    }
    if (typeof parsed.savedAt === 'number' && nowMs - parsed.savedAt > REQUEST_DRAFT_TTL_MS) {
      window.localStorage.removeItem(key);
      return null;
    }
    return parsed as RequestFormDraft;
  } catch {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
    return null;
  }
}

export function clearRequestDraft(key: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function hydrateDraftDates(isos?: string[]): Date[] {
  if (!Array.isArray(isos)) return [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return isos
    .map((iso) => new Date(iso))
    .filter((d) => !Number.isNaN(d.getTime()) && d.getTime() >= today.getTime());
}
