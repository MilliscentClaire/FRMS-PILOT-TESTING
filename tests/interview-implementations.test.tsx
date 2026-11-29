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

describe('Stakeholder Interview Implementations (11 Interviews)', () => {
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
});
