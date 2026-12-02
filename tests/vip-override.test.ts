import { describe, it, expect, vi } from 'vitest';
import {
  canPerformVipOverride,
  findAllBookingConflicts,
  preemptConflictingReservations,
} from '../lib/vipOverrideUtils.js';
import { findBookingConflict } from '../lib/conflictUtils';

describe('Controlled VIP Override & Preemption', () => {
  it('allows only VPAA, GBMO Superintendent, or Global Admin / Super-User to perform VIP overrides', () => {
    expect(canPerformVipOverride({ role: 'admin', subtype: 'gbmo' })).toBe(true);
    expect(canPerformVipOverride({ role: 'admin', subtype: 'vp_admin' })).toBe(true);
    expect(canPerformVipOverride({ role: 'admin', subtype: 'global_admin' })).toBe(true);
    expect(canPerformVipOverride({ role: 'staff', subtype: 'accountant', isSuperUser: true })).toBe(true);

    expect(canPerformVipOverride({ role: 'student', subtype: '' })).toBe(false);
    expect(canPerformVipOverride({ role: 'faculty', subtype: 'dean' })).toBe(false);
    expect(canPerformVipOverride({ role: 'staff', subtype: 'venue_coordinator' })).toBe(false);
    expect(canPerformVipOverride({ role: 'guest' })).toBe(false);
    expect(canPerformVipOverride({ role: 'admin', subtype: 'sports_development_office' })).toBe(false);
  });

  it('displaces conflicting approved booking, frees stock, notifies requester & adviser with alternatives, and logs AuditLog', async () => {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 3);
    futureDate.setHours(9, 0, 0, 0);
    const futureEnd = new Date(futureDate.getTime());
    futureEnd.setHours(12, 0, 0, 0);

    const existingBooking = {
      id: 'res-student-1',
      status: 'approved',
      purpose: 'Student General Assembly',
      timeStart: futureDate.toISOString(),
      timeEnd: futureEnd.toISOString(),
      dates: JSON.stringify([futureDate.toISOString()]),
      dateTimes: JSON.stringify({
        [futureDate.toDateString()]: { start: '09:00', end: '12:00' },
      }),
      expectedAttendees: 120,
      userId: 'user-student-1',
      adviserEmail: 'adviser@unc.edu.ph',
      specialConsideration: null,
      facility: { id: 'fac-1', name: 'Social Hall', type: 'events', capacity: 150 },
      user: { id: 'user-student-1', name: 'Juan Student', email: 'student@unc.edu.ph' },
    };

    const conflicts = findAllBookingConflicts(
      {
        facilityName: 'Social Hall',
        timeStart: futureDate.toISOString(),
        timeEnd: futureEnd.toISOString(),
        dates: JSON.stringify([futureDate.toISOString()]),
        dateTimes: JSON.stringify({
          [futureDate.toDateString()]: { start: '10:00', end: '13:00' },
        }),
      },
      [existingBooking],
      findBookingConflict,
    );
    expect(conflicts).toHaveLength(1);

    const prismaMock = {
      reservation: {
        update: vi.fn().mockResolvedValue({}),
        findMany: vi.fn().mockResolvedValue([existingBooking]),
      },
      facility: {
        findMany: vi.fn().mockResolvedValue([
          { id: 'fac-1', name: 'Social Hall', type: 'events', capacity: 150, isAvailable: true },
          { id: 'fac-2', name: 'Student Pavilion', type: 'events', capacity: 400, isAvailable: true },
        ]),
      },
      blockedDate: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      workflowStage: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      resourceRequest: {
        updateMany: vi.fn().mockResolvedValue({ count: 2 }),
      },
      reservationNote: {
        create: vi.fn().mockResolvedValue({ id: 'note-1' }),
      },
      notification: {
        create: vi.fn().mockResolvedValue({ id: 'notif-1' }),
      },
      user: {
        findUnique: vi.fn().mockResolvedValue({ id: 'user-adviser-1' }),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 'audit-1' }),
      },
    };

    const result = await preemptConflictingReservations({
      prisma: prismaMock,
      actorUser: {
        id: 'admin-vp-1',
        name: 'Engr. Leon B. Palmiano IV',
        email: 'admin.vp@unc.edu.ph',
        role: 'admin',
        subtype: 'vp_admin',
      },
      conflictingEntries: conflicts,
      vipEventPurpose: 'CHED Commissioner Official Visit',
      vipAuthority: 'University President',
      overrideReason: 'Emergency CHED Commissioner assembly per Office of the President directive',
      newReservationId: 'res-vip-1',
      findBookingConflict,
    });

    expect(result.displaced).toHaveLength(1);
    expect(result.displaced[0].id).toBe('res-student-1');
    expect(result.displaced[0].suggestions.venues.some((v: any) => v.name === 'Student Pavilion')).toBe(true);

    // Displaced reservation marked cancelled with preemption tag
    expect(prismaMock.reservation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'res-student-1' },
        data: expect.objectContaining({
          status: 'cancelled',
          specialConsideration: expect.stringContaining('[PREEMPTED BY VIP EVENT — University President]'),
        }),
      }),
    );

    // Resource stock & open workflow stages released
    expect(prismaMock.resourceRequest.updateMany).toHaveBeenCalled();
    expect(prismaMock.workflowStage.updateMany).toHaveBeenCalled();

    // Heads-up note posted with alternative venue suggestion
    expect(prismaMock.reservationNote.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          reservationId: 'res-student-1',
          kind: 'heads-up',
          message: expect.stringContaining('Student Pavilion'),
        }),
      }),
    );

    // Both requester AND adviser notified
    expect(prismaMock.notification.create).toHaveBeenCalledTimes(2);

    // AuditLog recorded
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'vip_override_preemption',
          entityId: 'res-student-1',
          performedBy: 'admin.vp@unc.edu.ph',
        }),
      }),
    );
  });
});
