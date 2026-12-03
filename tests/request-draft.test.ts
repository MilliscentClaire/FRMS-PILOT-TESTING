import { describe, it, expect, beforeEach } from 'vitest';
import {
  REQUEST_DRAFT_TTL_MS,
  REQUEST_DRAFT_VERSION,
  clearRequestDraft,
  getRequestDraftKey,
  hasMeaningfulDraftContent,
  hydrateDraftDates,
  loadRequestDraft,
  saveRequestDraft,
  type RequestFormDraft,
} from '../lib/requestDraftUtils';

function makeDraft(overrides: Partial<RequestFormDraft> = {}): RequestFormDraft {
  return {
    version: REQUEST_DRAFT_VERSION,
    savedAt: Date.now(),
    currentStep: 2,
    formVariant: 'internal-academic',
    activityType: 'student',
    customActivityType: '',
    eventName: 'SCIS Tech Summit',
    programDetails: 'Opening remarks and talks',
    selectedDateIsos: [],
    timeStart: '09:00',
    timeEnd: '17:00',
    dateTimes: {},
    suspendClasses: false,
    offsetDetails: '',
    hasExternalGuests: false,
    invitedPersons: [{ id: '1', name: '', office: '', position: '' }],
    requestingDept: 'School of Computer and Information Sciences (SCIS)',
    requestingOrg: '',
    customOrganization: '',
    participants: 'SCIS students',
    contactPerson: 'Juan Student',
    contactPhone: '',
    contactEmail: 'student@unc.edu.ph',
    paymentAmount: '',
    venueCategory: 'events',
    selectedVenue: 'Social Hall',
    selectedCourts: [],
    classrooms: [{ id: '1', building: '', room: '' }],
    lobbyBldg: '',
    frontBldg: '',
    expectedNumber: '120',
    selectedResources: { philippineFlag: true },
    resourceQuantities: { philippineFlag: '1' },
    otherResource: '',
    selectedICT: {},
    ictQuantities: {},
    otherICT: '',
    selectedVenueAmenities: { 'Built-in Stage': true },
    selectedPersonnel: { janitorial: true },
    personnelCounts: {},
    adviserName: '',
    adviserEmail: '',
    isFundraising: false,
    isJointSponsored: false,
    outsidePartnerName: '',
    isVipException: false,
    vipAuthority: 'University President',
    vipOverrideConflict: false,
    vipOverrideReason: '',
    layoutFileUrl: '',
    layoutDescription: '10 rows of 12 chairs',
    specialConsideration: '',
    supportingLetterName: '',
    agreedToGuidelines: false,
    ...overrides,
  };
}

describe('RequestForm Per-User Draft Persistence', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('isolates drafts per user and saves/loads/clears cleanly', () => {
    const keyA = getRequestDraftKey({ id: 'user-a', email: 'a@unc.edu.ph' });
    const keyB = getRequestDraftKey({ id: 'user-b', email: 'b@unc.edu.ph' });
    expect(keyA).not.toBe(keyB);

    const draftA = makeDraft({ eventName: 'Event A', currentStep: 3 });
    expect(saveRequestDraft(keyA, draftA)).toBe(true);

    expect(loadRequestDraft(keyA)?.eventName).toBe('Event A');
    expect(loadRequestDraft(keyA)?.currentStep).toBe(3);
    expect(loadRequestDraft(keyB)).toBeNull();

    clearRequestDraft(keyA);
    expect(loadRequestDraft(keyA)).toBeNull();
  });

  it('expires stale drafts older than 7 days and drops past dates on hydration', () => {
    const key = getRequestDraftKey({ id: 'user-c' });
    const now = Date.now();
    const expiredDraft = makeDraft({ savedAt: now - REQUEST_DRAFT_TTL_MS - 1000 });
    saveRequestDraft(key, expiredDraft);
    expect(loadRequestDraft(key, now)).toBeNull();

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 2);
    const nextWeek = new Date();
    nextWeek.setDate(nextWeek.getDate() + 7);
    const hydrated = hydrateDraftDates([yesterday.toISOString(), nextWeek.toISOString(), 'invalid']);
    expect(hydrated).toHaveLength(1);
    expect(hydrated[0].toDateString()).toBe(nextWeek.toDateString());
  });

  it('detects empty vs meaningful draft content', () => {
    expect(hasMeaningfulDraftContent({})).toBe(false);
    expect(hasMeaningfulDraftContent({ eventName: '   ' })).toBe(false);
    expect(hasMeaningfulDraftContent({ eventName: 'Assembly' })).toBe(true);
    expect(hasMeaningfulDraftContent({ selectedVenueAmenities: { 'LED Wall': true } })).toBe(true);
  });
});
