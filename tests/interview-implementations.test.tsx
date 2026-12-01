import { describe, it, expect } from 'vitest';
import {
  isResourceCompatibleWithVenue,
  isDiscontinuedResource,
  requiresFloorLayout,
} from '../lib/venueResourceRules';
import { findBookingConflict, formatConflictMessage } from '../lib/conflictUtils';
import { WorkflowEngine } from '../components/WorkflowEngine';
import { getRoleLabel } from '../lib/roleLabels';
import { getSmsConfig, sendFieldStaffSms } from '../lib/smsNotifier';
import {
  PAYMENT_METHODS,
  formatPaymentMethodLabel,
  estimateExternalCost,
} from '../lib/paymentBillingUtils';
import { VENUE_MAX_PAX } from '../components/request-form/constants';
import {
  STAFF_ACCOUNTS,
  STAFF_RENAMES,
  COMPUTER_LAB_FACILITIES,
  OFFICIAL_LOBBY_FACILITIES,
  OFFICIAL_GROUNDS_FACILITIES,
} from '../prisma/sync_directory.js';
import {
  FACILITY_FORM_CONFIGS,
  getDefaultFormVariant,
} from '../lib/formTypeRules';
import {
  NOTICE_OF_ACTIVITY_VENUES,
  mapResourcesToNoticeGrid,
  matchNoticeVenueRow,
  buildNoticeOfActivityHtml,
} from '../lib/noticeOfActivityUtils';

describe('Stakeholder Interview Implementations (13 Interviews)', () => {
  it('filters venue-locked equipment properly (Engr. Encila, Interviews 1 & 6)', () => {
    // Aircon is only allowed in enclosed AC rooms like Social Hall, not Covered Court or Pavilion
    expect(isResourceCompatibleWithVenue('aircon', 'Social Hall')).toBe(true);
    expect(isResourceCompatibleWithVenue('aircon', 'AVR / E-Library')).toBe(true);
    expect(isResourceCompatibleWithVenue('aircon', 'Covered Court A')).toBe(false);
    expect(isResourceCompatibleWithVenue('aircon', 'Student Pavilion')).toBe(false);

    // Aeratron is only for Social Hall & Student Pavilion
    expect(isResourceCompatibleWithVenue('aeratron', 'Social Hall')).toBe(true);
    expect(isResourceCompatibleWithVenue('aeratron', 'Student Pavilion')).toBe(true);
    expect(isResourceCompatibleWithVenue('aeratron', 'Covered Court B')).toBe(false);

    // Mako Fan is exclusive to Sports Palace & Student Pavilion
    expect(isResourceCompatibleWithVenue('makoFan', 'Sports Palace')).toBe(true);
    expect(isResourceCompatibleWithVenue('makoFan', 'Student Pavilion')).toBe(true);
    expect(isResourceCompatibleWithVenue('makoFan', 'Chapel')).toBe(false);

    // LED Wall is allowed only in Social Hall and Sports Palace
    expect(isResourceCompatibleWithVenue('ledWall', 'Social Hall')).toBe(true);
    expect(isResourceCompatibleWithVenue('ledWall', 'Sports Palace')).toBe(true);
    expect(isResourceCompatibleWithVenue('ledWall', 'Covered Court A')).toBe(false);

    // Long Tables are discontinued by GBMO
    expect(isDiscontinuedResource('longTable')).toBe(true);
    expect(isDiscontinuedResource('Long Table')).toBe(true);
    expect(isDiscontinuedResource('pavilionTable')).toBe(false);
  });

  it('requires mandatory floor layout when borrowing tables, chairs, sound systems, or display boards', () => {
    expect(requiresFloorLayout({ monoblocChairs: true }, {})).toBe(true);
    expect(requiresFloorLayout({ pavilionTable: true }, {})).toBe(true);
    expect(requiresFloorLayout({}, { soundSystem: true })).toBe(true);
    expect(requiresFloorLayout({ displayBoards: true }, {})).toBe(true);
    expect(requiresFloorLayout({ philippineFlag: true }, {})).toBe(false);
  });

  it('enforces a mandatory 1-hour preparation/reset interval between bookings (Interview 6)', () => {
    const existing = [
      {
        id: 'bk-1',
        status: 'approved',
        purpose: 'Morning Convocation',
        facility: { name: 'Social Hall' },
        timeStart: new Date(2026, 11, 10, 9, 0, 0).toISOString(),
        timeEnd: new Date(2026, 11, 10, 12, 0, 0).toISOString(),
      },
    ];

    // 12:30 - 14:00 is only 30 mins after 12:00 -> blocked by 1-hour reset buffer
    const tooClose = findBookingConflict(
      {
        facilityName: 'Social Hall',
        timeStart: new Date(2026, 11, 10, 12, 30, 0).toISOString(),
        timeEnd: new Date(2026, 11, 10, 14, 0, 0).toISOString(),
      },
      existing
    );
    expect(tooClose).not.toBeNull();
    expect(tooClose?.isTurnaroundConflict).toBe(true);
    expect(formatConflictMessage(tooClose!)).toContain('1-hour preparation and reset interval');

    // 13:00 - 15:00 leaves a full 1-hour gap -> allowed
    const allowed = findBookingConflict(
      {
        facilityName: 'Social Hall',
        timeStart: new Date(2026, 11, 10, 13, 0, 0).toISOString(),
        timeEnd: new Date(2026, 11, 10, 15, 0, 0).toISOString(),
      },
      existing
    );
    expect(allowed).toBeNull();
  });

  it('routes Covered Court A, Covered Court B, and Sports Palace to Sports Development Office co-approval (Interview 2)', () => {
    const engine = new WorkflowEngine();
    for (const venue of ['Sports Palace', 'Covered Court A', 'Covered Court B', 'Combined Covered Court']) {
      const stages = engine.generateApprovalChain({
        requestingDepartment: 'SCIS',
        activityType: 'student',
        facility: venue,
      });
      expect(stages.some((s) => s.roleType === 'sports-development-office')).toBe(true);
      expect(stages.some((s) => s.roleType === 'venue-coordinator')).toBe(true);
    }

    const socialHallStages = engine.generateApprovalChain({
      requestingDepartment: 'SCIS',
      activityType: 'student',
      facility: 'Social Hall',
    });
    expect(socialHallStages.some((s) => s.roleType === 'sports-development-office')).toBe(false);
  });

  it('exposes verified role labels and field-crew SMS notification hook (Interviews 7, 10)', async () => {
    expect(getRoleLabel({ role: 'staff', subtype: 'mechanical_engineer' })).toBe(
      'MECHANICAL ENGINEER (GENERATOR SIGNATORY)'
    );
    expect(getRoleLabel({ role: 'staff', subtype: 'osa_staff' })).toBe('OSA ADMINISTRATIVE STAFF');

    const cfg = getSmsConfig();
    expect(cfg.senderId).toBe('UNC-FRMS');
    const res = await sendFieldStaffSms({
      role: 'generator_operator',
      to: 'staff.generator@unc.edu.ph',
      message: 'Standby Generator requested for Sports Palace event.',
    });
    expect(res.simulated || res.sent).toBe(true);
  });

  it('computes external cost estimate with refundable security deposit and price-variance disclaimer (Interview 12 — Raymart Tejero Santiago)', () => {
    expect(PAYMENT_METHODS.map((m) => m.value)).toEqual(['university_teller', 'unc_bank_deposit']);
    expect(formatPaymentMethodLabel('unc_bank_deposit')).toBe('UNC Bank Account (Bank Deposit Slip)');

    const est = estimateExternalCost({
      venueFeePerDay: 5000,
      equipmentItems: [{ qty: 100, fee: 15 }, { qty: 1, fee: 1500 }],
      days: 2,
      refundableDeposit: 20000,
    });
    expect(est.venueTotal).toBe(10000);
    expect(est.equipmentTotal).toBe(6000);
    expect(est.rentalSubtotal).toBe(16000);
    expect(est.refundableDeposit).toBe(20000);
    expect(est.grandTotal).toBe(36000);
    expect(est.disclaimer.toLowerCase()).toContain('price variance');

    expect(STAFF_ACCOUNTS.some((s: any) => s.name === 'Raymart Tejero Santiago')).toBe(true);
    expect(STAFF_RENAMES.some((s: any) => s.name === 'Raymart Tejero Santiago')).toBe(true);
  });

  it('includes all 11 Computer Laboratories and receiving-only Lab Custodian (Interview 13 — Cassiopeia Obelidor)', () => {
    const expectedLabs = [
      'Computer Lab GH 20',
      'Computer Lab GH 22',
      'Computer Lab GH 23',
      'Computer Lab GH 26',
      'Computer Lab GH 27',
      'Computer Lab GH 28',
      'Computer Lab GH 32',
      'Computer Lab GH 34',
      'Computer Lab GH 35',
      'Computer Lab AMS',
      'Computer Lab AM',
    ];
    expect(COMPUTER_LAB_FACILITIES.map((l: any) => l.name)).toEqual(expectedLabs);
    for (const lab of expectedLabs) {
      expect(VENUE_MAX_PAX[lab]).toBeGreaterThan(0);
    }

    expect(STAFF_ACCOUNTS.some((s: any) => s.name === 'Cassiopeia Obelidor' && s.subtype === 'lab_custodian')).toBe(true);
    expect(STAFF_RENAMES.some((s: any) => s.name === 'Cassiopeia Obelidor')).toBe(true);

    // Lab Custodian is strictly receiving/awareness, never an approval stage
    const engine = new WorkflowEngine();
    const stages = engine.generateApprovalChain({
      requestingDepartment: 'SCIS',
      activityType: 'student',
      facility: 'Computer Lab GH 20',
    });
    expect(stages.some((s) => s.roleType === 'lab-custodian')).toBe(false);
  });

  it('maps role-based Facility/Activity Sheet forms UNC-FM-GB-24, GB-25, GB-26 cleanly', () => {
    expect(getDefaultFormVariant('student')).toBe('internal-academic');
    expect(getDefaultFormVariant('faculty')).toBe('internal-academic');
    expect(getDefaultFormVariant('staff')).toBe('internal-non-academic');
    expect(getDefaultFormVariant('admin')).toBe('internal-non-academic');
    expect(getDefaultFormVariant('guest')).toBe('external');

    expect(FACILITY_FORM_CONFIGS['internal-academic'].docControlNo).toBe('UNC-FM-GB-24');
    expect(FACILITY_FORM_CONFIGS['internal-academic'].showSuspensionOfClasses).toBe(true);
    expect(FACILITY_FORM_CONFIGS['internal-academic'].distributionCopies).toContain('DSAA');

    expect(FACILITY_FORM_CONFIGS['internal-non-academic'].docControlNo).toBe('UNC-FM-GB-25');
    expect(FACILITY_FORM_CONFIGS['internal-non-academic'].showSuspensionOfClasses).toBe(false);
    expect(FACILITY_FORM_CONFIGS['internal-non-academic'].distributionCopies).not.toContain('DSAA');

    expect(FACILITY_FORM_CONFIGS['external'].docControlNo).toBe('UNC-FM-GB-26');
    expect(FACILITY_FORM_CONFIGS['external'].showSuspensionOfClasses).toBe(false);
    expect(FACILITY_FORM_CONFIGS['external'].distributionCopies).toContain('CFO');
  });

  it('maps GBMO Notice of Activity (UNC-FM-GB-16) 15 venues and 10 resource quantity columns plus seeded lobbies/grounds', () => {
    expect(OFFICIAL_LOBBY_FACILITIES).toHaveLength(11);
    expect(OFFICIAL_GROUNDS_FACILITIES).toHaveLength(3);
    expect(NOTICE_OF_ACTIVITY_VENUES).toHaveLength(15);

    expect(matchNoticeVenueRow('Sports Palace').matchedVenue).toBe('Sports Palace');
    expect(matchNoticeVenueRow('Covered Court A').matchedVenue).toBe('Covered Court');
    expect(matchNoticeVenueRow('Student Pavilion').matchedVenue).toBe('Pavilion');
    expect(matchNoticeVenueRow('Computer Lab GH 20')).toEqual({
      matchedVenue: null,
      otherVenue: 'Computer Lab GH 20',
    });

    const mapped = mapResourcesToNoticeGrid([
      { resource: { name: 'Monobloc Chairs' }, quantityRequested: 500 },
      { resource: { name: 'Display Boards' }, quantityRequested: 12 },
      { resource: { name: 'Pavilion Table' }, quantityRequested: 6 },
      { resource: { name: 'Sound System' }, quantityRequested: 1 },
    ]);
    expect(mapped.counts).toEqual({ MB: 500, DB: 12, PT: 6 });
    expect(mapped.otherResources).toEqual(['Sound System (1)']);

    const html = buildNoticeOfActivityHtml({
      purpose: 'SCIS Convocation',
      facility: { name: 'Sports Palace' },
      timeStart: '08:00 AM',
      timeEnd: '12:00 PM',
      resourceRequests: mapped.counts ? [{ name: 'Monobloc Chairs', quantityRequested: 500 }] : [],
    });
    expect(html).toContain('UNC-FM-GB-16');
    expect(html).toContain('NOTICE OF ACTIVITY');
    expect(html).toContain('500');
  });
});
