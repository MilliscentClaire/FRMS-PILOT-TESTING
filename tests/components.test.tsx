import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/card';
import { Step4PersonnelServices } from '../components/request-form/Step4PersonnelServices';
import { Step3ResourcesEquipment } from '../components/request-form/Step3ResourcesEquipment';
import { Step5ReviewSubmit } from '../components/request-form/Step5ReviewSubmit';
import {
  computeInventoryAvailability,
  resolveRequestedResources,
  validateResourceAvailability,
  applyEquipmentRequestUpdate,
} from '../lib/resourceAvailabilityUtils';
import { FacultyApprovals } from '../components/FacultyApprovals';
import { AdminApprovals } from '../components/AdminApprovals';
import { RequestTracking } from '../components/RequestTracking';
import { Dashboard } from '../components/Dashboard';
import { CalendarView } from '../components/CalendarView';
import { Profile } from '../components/Profile';
import { StaffDashboard } from '../components/StaffDashboard';
import { PAGE_HEADING_CLASS, PAGE_SUBTITLE_CLASS } from '../components/PageHeader';
import bcrypt from 'bcryptjs';
import {
  authenticatePasswordUser,
  ensureDemoGuestAccounts,
} from '../lib/authUtils';
import { normalizeDepartment, isSameDepartment, getRequesterDepartment } from '../lib/departmentUtils';
import { findBookingConflict, formatConflictMessage, isSameOrOverlappingVenue } from '../lib/conflictUtils';
import {
  isReservationExpired,
  expireOverduePendingReservations,
  EXPIRATION_COMMENT,
} from '../lib/expirationUtils';
import {
  cancelReservation,
  buildCancellationComment,
} from '../lib/cancellationUtils';
import * as apiClient from '../lib/apiClient';

describe('UI Components', () => {
  it('renders Step4PersonnelServices without crashing', () => {
    render(
      <Step4PersonnelServices
        isGuestUser={false}
        selectedPersonnel={{}}
        handlePersonnelToggle={() => {}}
      />
    );
    expect(screen.getByText('Personnel Services')).toBeInTheDocument();
    expect(screen.getByText('Select required staff and support services')).toBeInTheDocument();
  });

  it('renders Analytics Overview (Dashboard) distinctly from CalendarView', async () => {
    vi.spyOn(apiClient, 'fetchWithAuth').mockResolvedValue({
      ok: true,
      json: async () => [],
    } as any);

    render(
      <Dashboard
        currentUser={{
          id: 'u-1',
          name: 'Juan Dela Cruz',
          email: 'student@unc.edu.ph',
          role: 'student',
          department: 'College of Computer Studies',
        }}
        onNavigate={() => {}}
      />
    );

    expect(screen.getByText('Welcome back, Juan Dela Cruz!')).toBeInTheDocument();
    expect(screen.getByText('Recent Requests')).toBeInTheDocument();
  });

  it('renders Step3ResourcesEquipment permanent inclusions and clickable BUNDLE badges without emoji or lock icons', () => {
    const { container } = render(
      <Step3ResourcesEquipment
        selectedFacility="Sports Palace"
        selectedResources={{}}
        handleResourceToggle={() => {}}
        resourceQuantities={{}}
        setResourceQuantities={() => {}}
        otherResource=""
        setOtherResource={() => {}}
        selectedICT={{}}
        handleICTToggle={() => {}}
        ictQuantities={{}}
        setICTQuantities={() => {}}
        otherICT=""
        setOtherICT={() => {}}
      />
    );
    expect(screen.getByText('Permanent Venue Inclusions (Sports Palace)')).toBeInTheDocument();
    expect(screen.queryByText('🏛️')).not.toBeInTheDocument();
    expect(screen.getAllByText('BUNDLE').length).toBeGreaterThan(0);
    expect(container.querySelector('.lucide-lock')).toBeNull();
  });

  it('renders a Button with text', () => {
    render(<Button>Click Me</Button>);
    const button = screen.getByRole('button', { name: /click me/i });
    expect(button).toBeInTheDocument();
  });

  it('renders a disabled Button correctly', () => {
    render(<Button disabled>Disabled</Button>);
    const button = screen.getByRole('button', { name: /disabled/i });
    expect(button).toBeDisabled();
  });

  it('renders a Badge component', () => {
    render(<Badge>New Item</Badge>);
    const badge = screen.getByText('New Item');
    expect(badge).toBeInTheDocument();
  });

  it('renders Card components correctly', () => {
    render(
      <Card>
        <CardHeader>
          <CardTitle>Test Card</CardTitle>
        </CardHeader>
        <CardContent>Card Content</CardContent>
      </Card>
    );
    expect(screen.getByText('Test Card')).toBeInTheDocument();
    expect(screen.getByText('Card Content')).toBeInTheDocument();
  });

  it('normalizes and compares departments accurately across seeded and form names', () => {
    expect(normalizeDepartment('College of Computer Studies')).toBe('scis');
    expect(normalizeDepartment('School of Computer and Information Sciences (SCIS)')).toBe('scis');
    expect(normalizeDepartment('College of Business and Accountancy')).toBe('sba');
    expect(normalizeDepartment('School of Business and Accountancy (SBA)')).toBe('sba');

    expect(
      isSameDepartment(
        'College of Computer Studies',
        'School of Computer and Information Sciences (SCIS)'
      )
    ).toBe(true);
    expect(
      isSameDepartment(
        'College of Business and Accountancy',
        'College of Computer Studies'
      )
    ).toBe(false);
    expect(
      getRequesterDepartment({
        user: { department: 'College of Computer Studies' },
      })
    ).toBe('College of Computer Studies');
  });

  it('restricts FacultyApprovals so a Dean only sees requests from their own department', async () => {
    const csReservation = {
      id: 'res-cs-1',
      purpose: 'SCIS EVENT',
      status: 'pending',
      timeStart: '2026-11-17T13:35:00.000Z',
      timeEnd: '2026-11-17T17:35:00.000Z',
      expectedAttendees: 25,
      user: {
        name: 'Juan Dela Cruz',
        email: 'student@unc.edu.ph',
        department: 'College of Computer Studies',
      },
      facility: { name: 'Social Hall', type: 'hall' },
      workflowStages: [
        { id: 'st-1', stageOrder: 1, stageName: 'Safety Officer (Safety Compliance)', roleType: 'safety-officer', status: 'approved' },
        { id: 'st-2', stageOrder: 2, stageName: 'Dean / Department Head', roleType: 'initial-faculty', status: 'pending' },
      ],
    };

    vi.spyOn(apiClient, 'fetchWithAuth').mockResolvedValue({
      ok: true,
      json: async () => [csReservation],
    } as any);

    // 1. Business & Accountancy Dean should NOT see the CS student's request
    const { unmount } = render(
      <MemoryRouter>
        <FacultyApprovals
          currentUser={{
            id: 'u-ba',
            name: 'Dr. Juan Reyes',
            email: 'dean.ba@unc.edu.ph',
            role: 'faculty',
            subtype: 'dean',
            department: 'College of Business and Accountancy',
          }}
        />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.queryByText('SCIS EVENT')).not.toBeInTheDocument();
    });
    unmount();

    // 2. Computer Studies Dean SHOULD see the CS student's request
    render(
      <MemoryRouter>
        <FacultyApprovals
          currentUser={{
            id: 'u-cs',
            name: 'Dr. Maria Santos',
            email: 'dean.cs@unc.edu.ph',
            role: 'faculty',
            subtype: 'dean',
            department: 'College of Computer Studies',
          }}
        />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('SCIS EVENT')).toBeInTheDocument();
    });
  });

  it('detects venue double-booking conflicts only against approved or confirmed bookings with overlapping date and time', () => {
    const existingApproved = {
      id: 'res-approved-1',
      status: 'approved',
      purpose: 'Annual Assembly',
      facility: { name: 'Social Hall' },
      timeStart: new Date(2026, 10, 17, 13, 0, 0).toISOString(),
      timeEnd: new Date(2026, 10, 17, 17, 0, 0).toISOString(),
    };

    const existingPending = {
      id: 'res-pending-1',
      status: 'pending',
      purpose: 'Pending Event',
      facility: { name: 'Social Hall' },
      timeStart: new Date(2026, 10, 17, 8, 0, 0).toISOString(),
      timeEnd: new Date(2026, 10, 17, 12, 0, 0).toISOString(),
    };

    // 1. Overlapping time on the same date and venue with an approved booking -> CONFLICT
    const conflict1 = findBookingConflict(
      {
        facilityName: 'Social Hall',
        timeStart: new Date(2026, 10, 17, 14, 0, 0),
        timeEnd: new Date(2026, 10, 17, 16, 0, 0),
      },
      [existingApproved, existingPending],
    );
    expect(conflict1).not.toBeNull();
    expect(conflict1?.reservationId).toBe('res-approved-1');
    expect(formatConflictMessage(conflict1!)).toContain('Social Hall');

    // 2. Non-overlapping time on the same date (morning slot, even though a pending request exists there) -> NO CONFLICT
    const conflict2 = findBookingConflict(
      {
        facilityName: 'Social Hall',
        timeStart: new Date(2026, 10, 17, 8, 0, 0),
        timeEnd: new Date(2026, 10, 17, 12, 0, 0),
      },
      [existingApproved, existingPending],
    );
    expect(conflict2).toBeNull();

    // 3. Same date and time, but different venue -> NO CONFLICT
    const conflict3 = findBookingConflict(
      {
        facilityName: 'Sports Palace',
        timeStart: new Date(2026, 10, 17, 14, 0, 0),
        timeEnd: new Date(2026, 10, 17, 16, 0, 0),
      },
      [existingApproved],
    );
    expect(conflict3).toBeNull();

    // 4. Multi-court partial overlap (Covered Court A & Covered Court B vs Covered Court A)
    expect(isSameOrOverlappingVenue('Covered Court A & Covered Court B', 'Covered Court A')).toBe(true);
    expect(isSameOrOverlappingVenue('Covered Court A', 'Covered Court B')).toBe(false);
  });

  it('FacultyApprovals scopes sports_development_office staff strictly to Sports Palace stages', async () => {
    vi.spyOn(apiClient, 'fetchWithAuth').mockResolvedValue({
      ok: true,
      json: async () => [
        {
          id: 'res-sp-1',
          purpose: 'Varsity Game',
          status: 'pending',
          timeStart: '2026-11-17T13:00:00.000Z',
          timeEnd: '2026-11-17T17:00:00.000Z',
          expectedAttendees: 200,
          user: {
            name: 'Juan Dela Cruz',
            email: 'student@unc.edu.ph',
            department: 'School of Computer and Information Sciences (SCIS)'
          },
          facility: { name: 'Sports Palace', type: 'sports' },
          workflowStages: [
            {
              id: 'st-3',
              stageOrder: 3,
              stageName: 'Sports Development Office (Sports Palace Co-Approval)',
              roleType: 'sports-development-office',
              status: 'pending'
            }
          ]
        },
        {
          id: 'res-sh-1',
          purpose: 'Department Seminar',
          status: 'pending',
          timeStart: '2026-11-18T09:00:00.000Z',
          timeEnd: '2026-11-18T12:00:00.000Z',
          expectedAttendees: 80,
          user: {
            name: 'Maria Santos',
            email: 'faculty@unc.edu.ph',
            department: 'School of Computer and Information Sciences (SCIS)'
          },
          facility: { name: 'Social Hall', type: 'hall' },
          workflowStages: [
            {
              id: 'st-4',
              stageOrder: 3,
              stageName: 'Safety Officer Review',
              roleType: 'safety-officer',
              status: 'pending'
            }
          ]
        }
      ]
    } as any);

    render(
      <MemoryRouter>
        <FacultyApprovals
          currentUser={{
            id: 'sportsdev-1',
            name: 'Sports Development Office',
            email: 'sportsdev@unc.edu.ph',
            role: 'staff',
            subtype: 'sports_development_office',
            department: 'Sports Development Office'
          }}
        />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Varsity Game')).toBeTruthy();
    });
    expect(screen.queryByText('Department Seminar')).toBeNull();
  });

  it('evaluates isReservationExpired strictly after event end for pending requests only', () => {
    const now = new Date('2026-10-20T12:00:00.000Z');

    expect(
      isReservationExpired(
        {
          status: 'pending',
          timeStart: '2026-10-19T00:00:00.000Z',
          timeEnd: '2026-10-19T09:00:00.000Z',
        },
        now,
      ),
    ).toBe(true);

    // Still ongoing today -> not expired yet
    expect(
      isReservationExpired(
        {
          status: 'pending',
          timeStart: '2026-10-20T08:00:00.000Z',
          timeEnd: '2026-10-20T16:00:00.000Z',
        },
        now,
      ),
    ).toBe(false);

    // Already approved past events must stay approved
    expect(
      isReservationExpired(
        {
          status: 'approved',
          timeStart: '2026-10-15T00:00:00.000Z',
          timeEnd: '2026-10-16T09:00:00.000Z',
        },
        now,
      ),
    ).toBe(false);
  });

  it('expires overdue pending reservations, open stages, and deduplicates notifications', async () => {
    const updateReservationMany = vi
      .fn()
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    const updateStageMany = vi.fn().mockResolvedValue({ count: 2 });
    const findNotificationFirst = vi.fn().mockResolvedValue(null);
    const createNotification = vi.fn().mockResolvedValue({ id: 'notif-1' });

    const mockPrisma = {
      reservation: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'res-overdue-1',
            userId: 'user-1',
            purpose: 'SCIS SPORTS FEST',
            timeStart: new Date('2026-10-15T00:00:00.000Z'),
            timeEnd: new Date('2026-10-16T09:00:00.000Z'),
            facility: { name: 'Sports Palace' },
          },
          {
            id: 'res-race-2',
            userId: 'user-2',
            purpose: 'Concurrent Update',
            timeStart: new Date('2026-10-17T00:00:00.000Z'),
            timeEnd: new Date('2026-10-17T09:00:00.000Z'),
            facility: { name: 'Social Hall' },
          },
        ]),
        updateMany: updateReservationMany,
      },
      workflowStage: {
        updateMany: updateStageMany,
      },
      notification: {
        findFirst: findNotificationFirst,
        create: createNotification,
      },
    };

    const expiredIds = await expireOverduePendingReservations(
      mockPrisma,
      new Date('2026-11-15T00:00:00.000Z'),
    );

    expect(expiredIds).toEqual(['res-overdue-1']);
    expect(updateReservationMany).toHaveBeenCalledWith({
      where: { id: 'res-overdue-1', status: 'pending' },
      data: { status: 'expired' },
    });
    expect(updateStageMany).toHaveBeenCalledWith({
      where: {
        reservationId: 'res-overdue-1',
        status: { in: ['pending', 'waiting'] },
      },
      data: {
        status: 'expired',
        comments: EXPIRATION_COMMENT,
      },
    });
    expect(createNotification).toHaveBeenCalledTimes(1);
    expect(createNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'expired',
          userId: 'user-1',
          reservationId: 'res-overdue-1',
        }),
      }),
    );
  });

  it('RequestTracking renders expired requests distinctly from pending requests', async () => {
    vi.spyOn(apiClient, 'fetchWithAuth').mockResolvedValue({
      ok: true,
      json: async () => [
        {
          id: 'res-exp-1',
          purpose: 'Past Overdue Event',
          status: 'expired',
          timeStart: '2026-10-15T08:00:00.000Z',
          timeEnd: '2026-10-15T17:00:00.000Z',
          facility: { name: 'Sports Palace' },
          user: {
            email: 'student@unc.edu.ph',
            name: 'Juan Dela Cruz',
            role: 'student',
            department: 'SCIS',
          },
          workflowStages: [
            {
              id: 'st-1',
              stageOrder: 1,
              stageName: 'Dean Review',
              roleType: 'dean',
              status: 'expired',
              comments: EXPIRATION_COMMENT,
            },
          ],
          createdAt: '2026-10-10T08:00:00.000Z',
          updatedAt: '2026-10-16T00:00:00.000Z',
        },
      ],
    } as any);

    render(
      <MemoryRouter>
        <RequestTracking
          currentUser={{
            id: 'u-1',
            name: 'Juan Dela Cruz',
            email: 'student@unc.edu.ph',
            role: 'student',
            department: 'SCIS',
          }}
        />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Past Overdue Event')).toBeTruthy();
    });
    expect(screen.getAllByText('Expired').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Request Expired')).toBeTruthy();
    expect(
      screen.getByText(/This request was not approved after the scheduled event date passed/i),
    ).toBeTruthy();
  });

  it('cancelReservation preserves the record as cancelled, updates open stages, and notifies all approvers and advisers', async () => {
    const updateReservationMany = vi.fn().mockResolvedValue({ count: 1 });
    const updateStageMany = vi.fn().mockResolvedValue({ count: 2 });
    const updateResourceMany = vi.fn().mockResolvedValue({ count: 1 });
    const updatePaymentMany = vi.fn().mockResolvedValue({ count: 1 });
    const createNotification = vi.fn().mockResolvedValue({});
    const createAuditLog = vi.fn().mockResolvedValue({});

    const updatedReservationPayload = {
      id: 'res-cancel-1',
      status: 'cancelled',
      purpose: 'SCIS EVENT',
      facility: { id: 'fac-1', name: 'Sports Palace' },
      user: {
        id: 'student-1',
        name: 'Jamby R. Madrigal',
        email: 'jamby.madrigal@unc.edu.ph',
        role: 'student',
        department: 'School of Computer and Information Sciences (SCIS)',
      },
      workflowStages: [
        { id: 'st-1', stageOrder: 1, stageName: 'Safety Officer', roleType: 'safety-officer', status: 'approved' },
        {
          id: 'st-2',
          stageOrder: 1,
          stageName: 'Sports Development Office (Sports Palace Co-Approval)',
          roleType: 'sports-development-office',
          status: 'cancelled',
          comments: buildCancellationComment({ name: 'Jamby R. Madrigal', role: 'student' }, 'Schedule changed'),
        },
      ],
    };

    const mockPrisma = {
      reservation: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce({
            id: 'res-cancel-1',
            userId: 'student-1',
            status: 'pending',
            purpose: 'SCIS EVENT',
            requestingOrg: 'School of Computer and Information Sciences (SCIS)',
            timeStart: new Date('2026-11-25T10:40:00.000Z'),
            timeEnd: new Date('2026-11-25T12:00:00.000Z'),
            adviserEmail: 'adviser@unc.edu.ph',
            endorsedAdviserEmail: null,
            facility: { id: 'fac-1', name: 'Sports Palace' },
            user: {
              id: 'student-1',
              name: 'Jamby R. Madrigal',
              email: 'jamby.madrigal@unc.edu.ph',
              role: 'student',
              department: 'School of Computer and Information Sciences (SCIS)',
            },
            workflowStages: [
              { id: 'st-1', stageOrder: 1, stageName: 'Safety Officer', roleType: 'safety-officer', status: 'approved' },
              {
                id: 'st-2',
                stageOrder: 1,
                stageName: 'Sports Development Office (Sports Palace Co-Approval)',
                roleType: 'sports-development-office',
                status: 'pending',
              },
              { id: 'st-3', stageOrder: 2, stageName: 'VP for Administration & Auxiliary Services', roleType: 'vp-admin', status: 'waiting' },
            ],
          })
          .mockResolvedValueOnce(updatedReservationPayload),
        updateMany: updateReservationMany,
      },
      workflowStage: { updateMany: updateStageMany },
      resourceRequest: { updateMany: updateResourceMany },
      payment: { updateMany: updatePaymentMany },
      user: {
        findFirst: vi.fn().mockResolvedValue({ id: 'adviser-1', name: 'Adviser User', email: 'adviser@unc.edu.ph' }),
      },
      notification: { create: createNotification },
      auditLog: { create: createAuditLog },
    };

    const findApproversByStage = vi.fn(async (stage: any) => {
      if (stage.roleType === 'sports-development-office') {
        return [{ id: 'sdo-1', name: 'Sports Development Office' }];
      }
      if (stage.roleType === 'vp-admin') {
        return [{ id: 'vp-1', name: 'VP Admin' }];
      }
      return [{ id: 'safety-1', name: 'Safety Officer' }];
    });

    const result = await cancelReservation({
      prisma: mockPrisma,
      reservationId: 'res-cancel-1',
      actorUser: { id: 'student-1', name: 'Jamby R. Madrigal', email: 'jamby.madrigal@unc.edu.ph', role: 'student' },
      reason: 'Schedule changed',
      findApproversByStage,
    });

    expect(result.ok).toBe(true);
    expect(result.reservation).toEqual(updatedReservationPayload);
    expect(updateReservationMany).toHaveBeenCalledWith({
      where: { id: 'res-cancel-1', status: 'pending' },
      data: { status: 'cancelled' },
    });
    expect(updateStageMany).toHaveBeenCalledWith({
      where: { reservationId: 'res-cancel-1', status: { in: ['pending', 'waiting'] } },
      data: {
        status: 'cancelled',
        comments: 'Cancelled by user (Jamby R. Madrigal - Student): Schedule changed',
      },
    });
    expect(updateResourceMany).toHaveBeenCalledWith({
      where: { reservationId: 'res-cancel-1', status: { in: ['pending', 'prepared'] } },
      data: { status: 'cancelled' },
    });
    expect(updatePaymentMany).toHaveBeenCalledWith({
      where: { reservationId: 'res-cancel-1', paymentStatus: { in: ['unpaid', 'rejected'] } },
      data: { paymentStatus: 'cancelled' },
    });

    // Notifies Sports Dev, VP Admin, Safety Officer, Adviser (4 approver/adviser records) + 1 student confirmation
    expect(createNotification).toHaveBeenCalledTimes(5);
    for (const call of createNotification.mock.calls) {
      expect(call[0].data.type).toBe('cancelled');
      expect(call[0].data.type).not.toBe('rejection');
    }
    expect(createAuditLog).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'RESERVATION_CANCELLED',
        entityId: 'res-cancel-1',
      }),
    });
  });

  it('RequestTracking, FacultyApprovals, and AdminApprovals display Cancelled by User instead of Rejected', async () => {
    const cancelledBooking = {
      id: 'res-cancel-ui-1',
      purpose: 'SCIS Intramurals Practice',
      status: 'cancelled',
      activityType: 'student',
      requestingOrg: 'School of Computer and Information Sciences (SCIS)',
      timeStart: '2026-11-26T10:40:00.000Z',
      timeEnd: '2026-11-26T12:00:00.000Z',
      facility: { name: 'Sports Palace' },
      user: {
        email: 'jamby.madrigal@unc.edu.ph',
        name: 'Jamby R. Madrigal',
        role: 'student',
        department: 'School of Computer and Information Sciences (SCIS)',
      },
      workflowStages: [
        {
          id: 'st-sdo',
          stageOrder: 1,
          stageName: 'Sports Development Office (Sports Palace Co-Approval)',
          roleType: 'sports-development-office',
          status: 'cancelled',
          comments: 'Cancelled by user (Jamby R. Madrigal - Student).',
        },
        {
          id: 'st-gbmo',
          stageOrder: 1,
          stageName: 'Grounds and Buildings Superintendent',
          roleType: 'final-admin',
          status: 'cancelled',
          comments: 'Cancelled by user (Jamby R. Madrigal - Student).',
        },
      ],
      createdAt: '2026-11-15T10:40:00.000Z',
      updatedAt: '2026-11-15T10:45:00.000Z',
    };

    vi.spyOn(apiClient, 'fetchWithAuth').mockResolvedValue({
      ok: true,
      json: async () => [cancelledBooking],
    } as any);

    // 1. Student RequestTracking view
    const trackingView = render(
      <MemoryRouter>
        <RequestTracking
          currentUser={{
            id: 'student-1',
            name: 'Jamby R. Madrigal',
            email: 'jamby.madrigal@unc.edu.ph',
            role: 'student',
            department: 'School of Computer and Information Sciences (SCIS)',
          }}
        />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('SCIS Intramurals Practice')).toBeTruthy();
    });
    expect(screen.getAllByText('Cancelled by User').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText('Request Rejected')).toBeNull();
    trackingView.unmount();

    // 2. Sub-approver FacultyApprovals view (Sports Development Office)
    const subApproverView = render(
      <MemoryRouter>
        <FacultyApprovals
          currentUser={{
            id: 'sdo-1',
            name: 'Sports Development Office',
            email: 'sportsdev@unc.edu.ph',
            role: 'staff',
            subtype: 'sports_development_office',
          }}
        />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('No requests awaiting your review at this time')).toBeTruthy();
    });
    const subCancelledTab = screen.getByRole('tab', { name: /Cancelled/i });
    fireEvent.mouseDown(subCancelledTab);
    fireEvent.click(subCancelledTab);

    await waitFor(() => {
      expect(screen.getByText('SCIS Intramurals Practice')).toBeTruthy();
    });
    expect(screen.getAllByText(/Cancelled by User/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByRole('button', { name: /^Approve$/i })).toBeNull();
    subApproverView.unmount();

    // 3. Admin AdminApprovals view (GBMO)
    const adminView = render(
      <MemoryRouter>
        <AdminApprovals
          currentUser={{
            id: 'gbmo-1',
            name: 'Engr. Christian R. Encila',
            email: 'gbmo@unc.edu.ph',
            role: 'admin',
            subtype: 'gbmo',
          }}
        />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('No pending requests')).toBeTruthy();
    });
    const adminCancelledTab = screen.getByRole('tab', { name: /Cancelled/i });
    fireEvent.mouseDown(adminCancelledTab);
    fireEvent.click(adminCancelledTab);

    await waitFor(() => {
      expect(screen.getByText('SCIS Intramurals Practice')).toBeTruthy();
    });
    expect(screen.getAllByText(/Cancelled by User/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByRole('button', { name: /^Approve$/i })).toBeNull();
    adminView.unmount();
  });
});

describe('Resource Availability, Lifecycle & Future Catalog Items', () => {
  const buildMockPrisma = (initialResources: any[], initialRequests: any[] = []) => {
    const resources = initialResources.map((r) => ({ ...r }));
    const requests = initialRequests.map((rq) => ({ ...rq }));

    return {
      _resources: resources,
      _requests: requests,
      resource: {
        findMany: vi.fn(async () => resources.map((r) => ({ ...r }))),
        update: vi.fn(async ({ where, data }: any) => {
          const idx = resources.findIndex((r) => r.id === where.id);
          if (idx >= 0) {
            resources[idx] = { ...resources[idx], ...data };
            return { ...resources[idx] };
          }
          return null;
        }),
      },
      resourceRequest: {
        findMany: vi.fn(async ({ where }: any = {}) => {
          return requests
            .filter((rq) => {
              if (where?.status?.in && !where.status.in.includes(rq.status)) return false;
              if (where?.reservationId?.not && rq.reservationId === where.reservationId.not) return false;
              if (where?.reservation?.status?.notIn && where.reservation.status.notIn.includes(rq.reservation?.status)) {
                return false;
              }
              return true;
            })
            .map((rq) => ({ ...rq }));
        }),
        findUnique: vi.fn(async ({ where }: any) => {
          const found = requests.find((rq) => rq.id === where.id);
          if (!found) return null;
          const res = resources.find((r) => r.id === found.resourceId);
          return { ...found, resource: res ? { ...res } : null };
        }),
        update: vi.fn(async ({ where, data }: any) => {
          const idx = requests.findIndex((rq) => rq.id === where.id);
          if (idx >= 0) {
            requests[idx] = { ...requests[idx], ...data };
            const res = resources.find((r) => r.id === requests[idx].resourceId);
            return { ...requests[idx], resource: res ? { ...res } : null };
          }
          return null;
        }),
        updateMany: vi.fn(async ({ where, data }: any) => {
          let count = 0;
          for (const rq of requests) {
            if (where?.reservationId && rq.reservationId !== where.reservationId) continue;
            if (where?.status?.in && !where.status.in.includes(rq.status)) continue;
            if (typeof where?.status === 'string' && rq.status !== where.status) continue;
            Object.assign(rq, data);
            count++;
          }
          return { count };
        }),
      },
      auditLog: { create: vi.fn(async () => ({ id: 1 })) },
    };
  };

  it('keeps approved/prepared/issued Philippine Flag held until returned and prevents double-booking across venues', async () => {
    const nov19Start = '2026-11-19T08:00:00';
    const nov19End = '2026-11-19T17:00:00';
    const baseResources = [
      {
        id: 1,
        name: 'Philippine Flag',
        category: 'physical',
        quantity: 2,
        goodQuantity: 2,
        fairQuantity: 0,
        underRepairQuantity: 0,
        damagedQuantity: 0,
        unrepairableQuantity: 0,
        rentalFee: 0,
        managedBy: 'gbmo',
      },
    ];
    const reqRecord: any = {
      id: 10,
      reservationId: 100,
      resourceId: 1,
      quantityRequested: 1,
      status: 'pending',
      reservation: {
        id: 100,
        status: 'pending',
        dates: JSON.stringify(['2026-11-19']),
        dateTimes: null,
        timeStart: new Date(nov19Start),
        timeEnd: new Date(nov19End),
        user: { id: 1, name: 'Jamby', email: 'jamby@unc.edu.ph' },
        facility: { id: 1, name: 'Social Hall' },
      },
    };
    const prisma = buildMockPrisma(baseResources, [reqRecord]);
    const nowDuringNov15 = new Date('2026-11-15T12:00:00');

    // 1. Pending state on Nov 15 -> 1 left on Nov 19
    let res = await computeInventoryAvailability(prisma, {
      startDate: '2026-11-19T09:00:00',
      endDate: '2026-11-19T12:00:00',
      now: nowDuringNov15,
    });
    expect(res.availability['Philippine Flag']).toBe(1);
    expect(res.availability['philippineFlag']).toBe(1);

    // 2. Approved on Nov 18 (event on Nov 19 hasn't occurred yet!) -> STILL 1 left (does NOT reset!)
    prisma._requests[0].reservation.status = 'approved';
    prisma._requests[0].status = 'approved';
    res = await computeInventoryAvailability(prisma, {
      startDate: '2026-11-19T09:00:00',
      endDate: '2026-11-19T12:00:00',
      now: new Date('2026-11-18T10:00:00'),
    });
    expect(res.availability['Philippine Flag']).toBe(1);

    // 3. Staff clicks Prepared and then Issued -> STILL 1 left!
    for (const status of ['prepared', 'issued']) {
      prisma._requests[0].status = status;
      res = await computeInventoryAvailability(prisma, {
        startDate: '2026-11-19T09:00:00',
        endDate: '2026-11-19T12:00:00',
        now: new Date('2026-11-18T15:00:00'),
      });
      expect(res.availability['Philippine Flag']).toBe(1);
    }

    // 4. Attempting to request 2 flags for a different venue on Nov 19 is rejected with conflict
    const conflictCheck = await validateResourceAvailability(prisma, {
      requestedItems: [{ resourceId: 1, quantityRequested: 2, resource: baseResources[0] }],
      schedule: { startDate: '2026-11-19T10:00:00', endDate: '2026-11-19T14:00:00' },
      now: nowDuringNov15,
    });
    expect(conflictCheck.ok).toBe(false);
    expect(conflictCheck.conflicts[0]).toMatchObject({
      resourceName: 'Philippine Flag',
      requested: 2,
      available: 1,
    });

    // 5. Non-overlapping single day (Nov 16) or multi-day gap (Nov 16 + Nov 22) has full 2 available
    const otherDays = await computeInventoryAvailability(prisma, {
      dates: JSON.stringify(['2026-11-16', '2026-11-22']),
      dateTimes: JSON.stringify({
        '2026-11-16': { timeStart: '08:00', timeEnd: '17:00' },
        '2026-11-22': { timeStart: '08:00', timeEnd: '17:00' },
      }),
      now: nowDuringNov15,
    });
    expect(otherDays.availability['Philippine Flag']).toBe(2);

    // 6. Overdue unreturned 'issued' item STILL holds 1 unit after Nov 19 end date until returned
    const afterNov19StillIssued = await computeInventoryAvailability(prisma, {
      startDate: '2026-11-21T08:00:00',
      endDate: '2026-11-21T12:00:00',
      now: new Date('2026-11-20T09:00:00'),
    });
    expect(afterNov19StillIssued.availability['Philippine Flag']).toBe(1);

    // 7. Returned in good condition releases stock back to 2
    const goodReturn = await applyEquipmentRequestUpdate(prisma, { id: 10, status: 'returned_good' });
    expect(goodReturn.error).toBeUndefined();
    const afterGoodReturn = await computeInventoryAvailability(prisma, {
      startDate: '2026-11-21T08:00:00',
      endDate: '2026-11-21T12:00:00',
      now: new Date('2026-11-20T09:00:00'),
    });
    expect(afterGoodReturn.availability['Philippine Flag']).toBe(2);

    // 8. Returned damaged permanently moves 1 unit from good to damaged -> only 1 usable remains
    await applyEquipmentRequestUpdate(prisma, { id: 10, status: 'returned_damaged' });
    const afterDamagedReturn = await computeInventoryAvailability(prisma, {
      startDate: '2026-11-21T08:00:00',
      endDate: '2026-11-21T12:00:00',
      now: new Date('2026-11-20T09:00:00'),
    });
    expect(afterDamagedReturn.availability['Philippine Flag']).toBe(1);
    expect(prisma._resources[0].damagedQuantity).toBe(1);
    expect(prisma._resources[0].goodQuantity).toBe(1);
  });

  it('releases stock on cancellation/expiration and blocks dispatching cancelled reservation equipment', async () => {
    const prisma = buildMockPrisma(
      [
        {
          id: 2,
          name: 'Air Cooler',
          category: 'quantity',
          quantity: 5,
          goodQuantity: 5,
          fairQuantity: 0,
          underRepairQuantity: 0,
          damagedQuantity: 0,
          unrepairableQuantity: 0,
          managedBy: 'gbmo',
        },
      ],
      [
        {
          id: 20,
          reservationId: 200,
          resourceId: 2,
          quantityRequested: 3,
          status: 'pending',
          reservation: {
            id: 200,
            status: 'pending',
            dates: JSON.stringify(['2026-11-19']),
            dateTimes: null,
            timeStart: new Date('2026-11-19T08:00:00'),
            timeEnd: new Date('2026-11-19T12:00:00'),
          },
        },
      ]
    );

    const beforeCancel = await computeInventoryAvailability(prisma, {
      startDate: '2026-11-19T08:00:00',
      endDate: '2026-11-19T12:00:00',
      now: new Date('2026-11-15T12:00:00'),
    });
    expect(beforeCancel.availability['Air Cooler']).toBe(2);

    // Cancel reservation -> stock released AND preparing/issuing is rejected
    prisma._requests[0].reservation.status = 'cancelled';
    const afterCancel = await computeInventoryAvailability(prisma, {
      startDate: '2026-11-19T08:00:00',
      endDate: '2026-11-19T12:00:00',
      now: new Date('2026-11-15T12:00:00'),
    });
    expect(afterCancel.availability['Air Cooler']).toBe(5);

    const blockedDispatch = await applyEquipmentRequestUpdate(prisma, { id: 20, status: 'prepared' });
    expect(blockedDispatch.errorStatus).toBe(400);

    // Overdue expiration updates open ResourceRequests to 'expired'
    const expPrisma: any = {
      reservation: {
        findMany: vi.fn(async () => [{ id: 300, userId: 1, facilityId: 1, facility: { name: 'Chapel' }, timeEnd: new Date('2026-11-10T12:00:00') }]),
        updateMany: vi.fn(async () => ({ count: 1 })),
      },
      workflowStage: { updateMany: vi.fn(async () => ({ count: 1 })) },
      resourceRequest: { updateMany: vi.fn(async () => ({ count: 1 })) },
      notification: { findFirst: vi.fn(async () => null), create: vi.fn(async () => ({ id: 1 })) },
    };
    await expireOverduePendingReservations(expPrisma, new Date('2026-11-15T12:00:00'));
    expect(expPrisma.resourceRequest.updateMany).toHaveBeenCalledWith({
      where: {
        reservationId: 300,
        status: { in: ['pending', 'approved', 'prepared'] },
      },
      data: { status: 'expired' },
    });
  });

  it('dynamically resolves, renders, and validates future resources added to the Resource table', async () => {
    const futureResources = [
      {
        id: 99,
        name: 'Portable PA Speaker',
        category: 'physical',
        quantity: 2,
        goodQuantity: 2,
        fairQuantity: 0,
        underRepairQuantity: 0,
        damagedQuantity: 0,
        unrepairableQuantity: 0,
        rentalFee: 500,
        managedBy: 'gbmo',
      },
      {
        id: 100,
        name: '4K PTZ Camera',
        category: 'ict',
        quantity: 1,
        goodQuantity: 1,
        fairQuantity: 0,
        underRepairQuantity: 0,
        damagedQuantity: 0,
        unrepairableQuantity: 0,
        rentalFee: 0,
        managedBy: 'ict',
      },
    ];
    const prisma = buildMockPrisma(futureResources, []);

    const resolved = await resolveRequestedResources(prisma, {
      equipmentRequests: { 'db:99': 2, '4K PTZ Camera': 1 },
    });
    expect(resolved.items).toHaveLength(2);
    expect(resolved.hasIctResource).toBe(true);
    expect(resolved.items.find((i) => i.resourceId === 99)?.feeSnapshot).toBe(500);

    const validOk = await validateResourceAvailability(prisma, {
      requestedItems: resolved.items,
      schedule: { startDate: '2026-11-25T08:00:00', endDate: '2026-11-25T12:00:00' },
      now: new Date('2026-11-15T12:00:00'),
    });
    expect(validOk.ok).toBe(true);

    const overRequested = await validateResourceAvailability(prisma, {
      requestedItems: [{ resourceId: 99, quantityRequested: 3, resource: futureResources[0] }],
      schedule: { startDate: '2026-11-25T08:00:00', endDate: '2026-11-25T12:00:00' },
      now: new Date('2026-11-15T12:00:00'),
    });
    expect(overRequested.ok).toBe(false);

    const onResourceToggle = vi.fn();
    const onICTToggle = vi.fn();
    render(
      <Step3ResourcesEquipment
        selectedResources={{ 'db:99': true }}
        handleResourceToggle={onResourceToggle}
        resourceQuantities={{ 'db:99': '2' }}
        setResourceQuantities={vi.fn()}
        otherResource=""
        setOtherResource={vi.fn()}
        selectedICT={{}}
        handleICTToggle={onICTToggle}
        ictQuantities={{}}
        setICTQuantities={vi.fn()}
        otherICT=""
        setOtherICT={vi.fn()}
        catalogResources={futureResources}
        availableQuantities={{ 'db:99': 2, '4K PTZ Camera': 0 }}
        currentUserRole="guest"
      />
    );

    expect(screen.getByText('Portable PA Speaker')).toBeTruthy();
    expect(screen.getByText('2 available')).toBeTruthy();
    expect(screen.getByText('4K PTZ Camera')).toBeTruthy();
    expect(screen.getByText('Not available')).toBeTruthy();
    expect(screen.getAllByText(/₱1,000\.00/).length).toBeGreaterThanOrEqual(2);

    const speakerCheckbox = screen.getByRole('checkbox', { name: /Portable PA Speaker/i });
    const cameraCheckbox = screen.getByRole('checkbox', { name: /4K PTZ Camera/i });
    expect((cameraCheckbox as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(speakerCheckbox);
    expect(onResourceToggle).toHaveBeenCalledWith('db:99');

    render(
      <Step5ReviewSubmit
        isGuestUser={true}
        activityType="seminar_workshop"
        eventName="Future Equipment Check"
        selectedDates={[new Date('2026-11-25')]}
        timeStart="08:00"
        timeEnd="12:00"
        requestingDept="SCIS"
        contactPerson="Jamby"
        contactPhone="09171234567"
        contactEmail="jamby@unc.edu.ph"
        participants="50"
        programDetails="Program"
        getVenueDisplay={() => 'Social Hall'}
        expectedNumber="50"
        selectedResources={{ 'db:99': true }}
        resourceQuantities={{ 'db:99': '2' }}
        otherResource=""
        selectedICT={{}}
        ictQuantities={{}}
        otherICT=""
        selectedPersonnel={{}}
        catalogResources={futureResources}
        agreedToGuidelines={true}
        setAgreedToGuidelines={vi.fn()}
      />
    );
    expect(screen.getByText('Portable PA Speaker: 2 units')).toBeTruthy();
    expect(screen.getByText('8:00 AM – 12:00 PM')).toBeTruthy();
  });

  it('validates and updates resources with Prisma UUID string IDs without treating availability as 0', async () => {
    const uncFlagId = 'uuid-resource-unc-flag-001';
    const redCarpetId = 'uuid-resource-red-carpet-002';
    const resId1 = 'uuid-reservation-001';
    const reqId1 = 'uuid-req-001';

    const uuidResources = [
      {
        id: uncFlagId,
        name: 'UNC Flag',
        category: 'physical',
        quantity: 3,
        goodQuantity: 3,
        fairQuantity: 0,
        underRepairQuantity: 0,
        damagedQuantity: 0,
        unrepairableQuantity: 0,
        rentalFee: 0,
        managedBy: 'gbmo',
      },
      {
        id: redCarpetId,
        name: 'Red Carpet',
        category: 'physical',
        quantity: 2,
        goodQuantity: 2,
        fairQuantity: 0,
        underRepairQuantity: 0,
        damagedQuantity: 0,
        unrepairableQuantity: 0,
        rentalFee: 0,
        managedBy: 'gbmo',
      },
    ];

    const prisma = buildMockPrisma(uuidResources, [
      {
        id: reqId1,
        reservationId: resId1,
        resourceId: uncFlagId,
        quantityRequested: 1,
        status: 'pending',
        reservation: {
          id: resId1,
          status: 'pending',
          dates: JSON.stringify(['2026-11-26']),
          dateTimes: null,
          timeStart: new Date('2026-11-26T08:00:00'),
          timeEnd: new Date('2026-11-26T17:00:00'),
        },
      },
    ]);

    const resolved = await resolveRequestedResources(prisma, {
      equipmentRequests: {
        'UNC Flag': 1,
        [`db:${redCarpetId}`]: 1,
      },
    });
    expect(resolved.items).toHaveLength(2);
    expect(resolved.items.find((i) => i.resourceId === uncFlagId)?.quantityRequested).toBe(1);
    expect(resolved.items.find((i) => i.resourceId === redCarpetId)?.quantityRequested).toBe(1);

    // Submitting a new booking on Nov 26 still has 2 UNC Flags and 2 Red Carpets left
    const bookingCheck = await validateResourceAvailability(prisma, {
      requestedItems: resolved.items,
      schedule: { startDate: '2026-11-26T09:00:00', endDate: '2026-11-26T12:00:00' },
      now: new Date('2026-11-15T12:00:00'),
    });
    expect(bookingCheck.ok).toBe(true);
    expect(bookingCheck.conflicts).toHaveLength(0);
    expect(bookingCheck.availabilityById[uncFlagId]).toBe(2);
    expect(bookingCheck.availabilityById[redCarpetId]).toBe(2);

    // Approving resId1 with UUID excludeReservationId excludes itself -> full 3 UNC Flags seen as capacity
    const approveSelfCheck = await validateResourceAvailability(prisma, {
      requestedItems: [{ resourceId: uncFlagId, quantityRequested: 3, resource: uuidResources[0] }],
      schedule: { startDate: '2026-11-26T08:00:00', endDate: '2026-11-26T17:00:00' },
      excludeReservationId: resId1,
      now: new Date('2026-11-15T12:00:00'),
    });
    expect(approveSelfCheck.ok).toBe(true);
    expect(approveSelfCheck.availabilityById[uncFlagId]).toBe(3);

    // Dispatch status transition accepts UUID request IDs
    const prepRes = await applyEquipmentRequestUpdate(prisma, { id: reqId1, status: 'prepared' });
    expect(prepRes.error).toBeUndefined();
    expect(prepRes.updated?.status).toBe('prepared');
  });

  it('standardizes page tab headings across roles to match Calendar Dashboard typography', async () => {
    vi.spyOn(apiClient, 'fetchWithAuth').mockResolvedValue({
      ok: true,
      json: async () => [],
    } as any);

    const assertBasisHeading = (el: HTMLElement) => {
      for (const cls of PAGE_HEADING_CLASS.split(' ')) {
        expect(el).toHaveClass(cls);
      }
      expect(el).not.toHaveClass('text-[#C41E3A]');
      expect(el).not.toHaveClass('font-bold');
      expect(el).not.toHaveClass('uppercase');
      expect(el).not.toHaveClass('text-3xl');
    };

    const studentUser = {
      id: 'stu-1',
      name: 'Jamby R. Madrigal',
      email: 'jamby@unc.edu.ph',
      role: 'student' as const,
      department: 'SCIS',
    };

    render(
      <MemoryRouter>
        <CalendarView currentUser={studentUser} />
        <Dashboard currentUser={studentUser} onNavigate={() => {}} />
        <RequestTracking currentUser={studentUser} />
        <Profile currentUser={studentUser} />
        <FacultyApprovals
          currentUser={{
            id: 'fac-1',
            name: 'Dean Santos',
            email: 'dean@unc.edu.ph',
            role: 'faculty',
            department: 'SCIS',
          }}
        />
        <AdminApprovals
          currentUser={{
            id: 'adm-1',
            name: 'GBMO Admin',
            email: 'gbmo@unc.edu.ph',
            role: 'admin',
            subtype: 'gbmo',
          }}
        />
        <StaffDashboard
          currentUser={{
            id: 'stf-1',
            name: 'Safety Lead',
            email: 'safety@unc.edu.ph',
            role: 'staff',
            subtype: 'safety_officer',
            department: 'Safety Office',
          }}
        />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'SAFETY / SECURITY OFFICER Overview' })).toBeInTheDocument();
    });

    const expectedHeadings = [
      'Welcome, Jamby R. Madrigal',
      'Welcome back, Jamby R. Madrigal!',
      'My Requests',
      'My Profile',
      'My Approvals',
      'Approval Management',
      'SAFETY / SECURITY OFFICER Overview',
    ];

    for (const text of expectedHeadings) {
      const heading = screen.getByRole('heading', { name: text });
      assertBasisHeading(heading);
    }

    const subtitle = screen.getByText('Track the status of your facility reservation requests');
    for (const cls of PAGE_SUBTITLE_CLASS.split(' ')) {
      expect(subtitle).toHaveClass(cls);
    }
  });

  it('allows guest demo accounts (events@nagacity.gov.ph, guest@example.com) and unverified guests to sign in', async () => {
    const users = new Map<string, any>();
    const unverifiedGuestHash = await bcrypt.hash('myguestpw', 10);
    users.set('external.org@gmail.com', {
      id: 'g-custom',
      email: 'external.org@gmail.com',
      name: 'External Guest',
      role: 'guest',
      department: 'External Organization',
      passwordHash: unverifiedGuestHash,
      isVerified: false,
    });
    const unverifiedStudentHash = await bcrypt.hash('studpw', 10);
    users.set('new.student@unc.edu.ph', {
      id: 's-unverified',
      email: 'new.student@unc.edu.ph',
      name: 'Unverified Student',
      role: 'student',
      department: 'SCIS',
      passwordHash: unverifiedStudentHash,
      isVerified: false,
    });

    const mockPrisma: any = {
      user: {
        findUnique: async ({ where }: any) => users.get(where.email) || null,
        create: async ({ data }: any) => {
          const created = { id: `u-${users.size + 1}`, ...data };
          users.set(data.email, created);
          return created;
        },
        update: async ({ where, data }: any) => {
          const existing = Array.from(users.values()).find((u) => u.id === where.id);
          const updated = { ...existing, ...data };
          users.set(updated.email, updated);
          return updated;
        },
      },
    };

    // 1. Missing events@nagacity.gov.ph demo account is auto-created & signed in even with whitespace/case
    const lguRes = await authenticatePasswordUser({
      prisma: mockPrisma,
      bcrypt,
      email: '  Events@NagaCity.gov.ph ',
      password: 'password123',
      role: 'guest',
    });
    expect(lguRes.ok).toBe(true);
    expect(lguRes.user?.email).toBe('events@nagacity.gov.ph');
    expect(lguRes.user?.role).toBe('guest');

    // 2. Ensure both demo guest accounts exist via ensureDemoGuestAccounts
    await ensureDemoGuestAccounts(mockPrisma, bcrypt);
    const guestExampleRes = await authenticatePasswordUser({
      prisma: mockPrisma,
      bcrypt,
      email: 'guest@example.com',
      password: 'guest123',
      role: 'guest',
    });
    expect(guestExampleRes.ok).toBe(true);
    expect(guestExampleRes.user?.role).toBe('guest');

    // 3. Newly signed-up guest with isVerified=false can still sign in
    const customGuestRes = await authenticatePasswordUser({
      prisma: mockPrisma,
      bcrypt,
      email: 'external.org@gmail.com',
      password: 'myguestpw',
      role: 'guest',
    });
    expect(customGuestRes.ok).toBe(true);

    // 4. Unverified internal account remains blocked (403)
    const blockedStudent = await authenticatePasswordUser({
      prisma: mockPrisma,
      bcrypt,
      email: 'new.student@unc.edu.ph',
      password: 'studpw',
      role: 'student',
    });
    expect(blockedStudent.ok).toBe(false);
    expect(blockedStudent.status).toBe(403);

    // 5. Wrong password returns 401
    const badPw = await authenticatePasswordUser({
      prisma: mockPrisma,
      bcrypt,
      email: 'events@nagacity.gov.ph',
      password: 'wrongpassword',
      role: 'guest',
    });
    expect(badPw.ok).toBe(false);
    expect(badPw.status).toBe(401);
  });
});
