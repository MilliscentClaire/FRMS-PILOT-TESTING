import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { PaymentManagement } from '../components/PaymentManagement';
import { AdviserDashboard } from '../components/AdviserDashboard';
import { FacultyApprovals } from '../components/FacultyApprovals';
import { Dashboard } from '../components/Dashboard';
import { Layout } from '../components/Layout';
import { extractReservationTimeSlots } from '../lib/conflictUtils';
import { syncDirectory } from '../prisma/sync_directory.js';
import * as apiClient from '../lib/apiClient';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Batch 1 Pilot Blockers Regression Suite', () => {
  it('blocks premature proof upload in PaymentManagement while client-receipt-submission is waiting and hides actions on rejected bookings', async () => {
    const paymentsPayload = [
      {
        id: 'pay-waiting',
        reservationId: 'res-waiting',
        amountDue: 5000,
        amountPaid: 0,
        paymentStatus: 'unpaid',
        paymentDeadline: '2026-12-20T00:00:00.000Z',
        createdAt: '2026-12-03T00:00:00.000Z',
        reservation: {
          id: 'res-waiting',
          purpose: 'External Tech Summit',
          timeStart: '2026-12-22T09:00:00.000Z',
          timeEnd: '2026-12-22T17:00:00.000Z',
          status: 'pending',
          facility: { name: 'Sports Palace' },
          user: { name: 'Maria Clara Foundation', email: 'guest@example.com', department: 'External' },
          workflowStages: [
            { id: 'st-acc', roleType: 'accountant', status: 'pending', stageName: 'Accountant (Invoice)' },
            { id: 'st-rec', roleType: 'client-receipt-submission', status: 'waiting', stageName: 'Client Receipt' },
          ],
        },
      },
      {
        id: 'pay-rejected',
        reservationId: 'res-rejected',
        amountDue: 2500,
        amountPaid: 0,
        paymentStatus: 'unpaid',
        paymentDeadline: '2026-12-20T00:00:00.000Z',
        createdAt: '2026-12-03T00:00:00.000Z',
        reservation: {
          id: 'res-rejected',
          purpose: 'Rejected External Expo',
          timeStart: '2026-12-24T09:00:00.000Z',
          timeEnd: '2026-12-24T17:00:00.000Z',
          status: 'rejected',
          facility: { name: 'Social Hall' },
          user: { name: 'Maria Clara Foundation', email: 'guest@example.com', department: 'External' },
          workflowStages: [
            { id: 'st-acc2', roleType: 'accountant', status: 'approved', stageName: 'Accountant (Invoice)' },
            { id: 'st-rec2', roleType: 'client-receipt-submission', status: 'pending', stageName: 'Client Receipt' },
          ],
        },
      },
    ];

    vi.spyOn(apiClient, 'fetchWithAuth').mockResolvedValue({
      ok: true,
      json: async () => paymentsPayload,
    } as any);

    render(
      <PaymentManagement
        currentUser={{
          id: 'guest-1',
          name: 'Maria Clara Foundation',
          email: 'guest@example.com',
          role: 'guest',
          department: 'External Organization',
        }}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('External Tech Summit')).toBeInTheDocument();
      expect(screen.getByText('Rejected External Expo')).toBeInTheDocument();
    });

    expect(screen.getByText(/Awaiting Accountant Invoice Finalization/i)).toBeInTheDocument();
    expect(screen.getByText(/Reservation Closed \(rejected\)/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Submit Proof of Payment/i })).not.toBeInTheDocument();
  });

  it('enables Confirm and Decline actions in AdviserDashboard for an endorsed replacement adviser', async () => {
    const bookingsPayload = [
      {
        id: 'res-endorsed',
        purpose: 'ACSS Coding Bootcamp',
        status: 'pending',
        timeStart: '2026-12-20T08:00:00.000Z',
        timeEnd: '2026-12-20T12:00:00.000Z',
        expectedAttendees: 80,
        adviserName: 'Original Adviser',
        adviserEmail: 'orig.adviser@unc.edu.ph',
        adviserStatus: 'endorsed',
        endorsedAdviserName: 'Replacement Adviser',
        endorsedAdviserEmail: 'replacement.adviser@unc.edu.ph',
        requestingOrg: 'ACSS',
        facility: { name: 'Social Hall' },
        user: { name: 'Juan Dela Cruz', email: 'student@unc.edu.ph', department: 'SCIS' },
        workflowStages: [],
      },
    ];

    vi.spyOn(apiClient, 'fetchWithAuth').mockImplementation(async (url: string) => {
      if (url.includes('/api/bookings')) {
        return { ok: true, json: async () => bookingsPayload } as any;
      }
      return { ok: true, json: async () => [] } as any;
    });

    render(
      <AdviserDashboard
        currentUser={{
          id: 'adv-2',
          name: 'Replacement Adviser',
          email: 'replacement.adviser@unc.edu.ph',
          role: 'faculty',
          subtype: 'advisor',
          department: 'SCIS',
        }}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('ACSS Coding Bootcamp')).toBeInTheDocument();
    });

    expect(screen.getByText('1 request awaiting your confirmation')).toBeInTheDocument();
    expect(screen.getByText('Endorsed to You — Action Needed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Confirm Attendance/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cannot Attend/i })).toBeInTheDocument();
  });

  it('shows formal Analytics Overview title and counts organization-adviser pending reviews accurately in Dashboard', async () => {
    const bookingsPayload = [
      {
        id: 'res-bbs-1',
        purpose: 'Black Box Society General Assembly',
        status: 'pending',
        timeStart: '2026-12-22T09:00:00.000Z',
        timeEnd: '2026-12-22T12:00:00.000Z',
        adviserEmail: 'junar.danila@unc.edu.ph',
        requestingOrg: 'Black Box Society',
        facility: { name: 'AVR / E-Library' },
        user: { name: 'Theomel C. De Guzman', email: 'theomel.deguzman@unc.edu.ph', department: 'SCIS' },
        workflowStages: [
          {
            id: 'st-adv-bbs',
            stageOrder: 1,
            stageName: 'Organization Adviser (Accountable Signatory)',
            roleType: 'organization-adviser',
            status: 'pending',
          },
        ],
      },
    ];

    vi.spyOn(apiClient, 'fetchWithAuth').mockImplementation(async (url: string) => {
      if (url.includes('/api/bookings')) {
        return { ok: true, json: async () => bookingsPayload } as any;
      }
      return { ok: true, json: async () => [] } as any;
    });

    render(
      <Dashboard
        currentUser={{
          id: 'adv-junar',
          name: 'June Arreb C. Danila',
          email: 'junar.danila@unc.edu.ph',
          role: 'faculty',
          subtype: 'advisor',
          department: 'Academic Organization',
          organizations: JSON.stringify(['Black Box Society']),
        }}
        onNavigate={() => {}}
      />
    );

    expect(screen.getByRole('heading', { name: 'Analytics Overview' })).toBeInTheDocument();
    expect(screen.queryByText(/Welcome back/i)).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('1 requests waiting')).toBeInTheDocument();
    });
  });

  it('routes ICT approval stages to ict_tech_head (Victor Sabroso) in FacultyApprovals', async () => {
    const bookingsPayload = [
      {
        id: 'res-ict',
        purpose: 'Campus Robotics Demo',
        activityType: 'student',
        status: 'pending',
        timeStart: '2026-12-22T09:00:00.000Z',
        timeEnd: '2026-12-22T12:00:00.000Z',
        expectedAttendees: 120,
        facility: { name: 'Social Hall' },
        user: { name: 'Juan Dela Cruz', email: 'student@unc.edu.ph', department: 'SCIS' },
        workflowStages: [
          {
            id: 'st-ict',
            stageOrder: 1,
            stageName: 'ICT Technical Services (ICT Resource Approval)',
            roleType: 'resource-ict',
            status: 'pending',
          },
        ],
        personnel: [],
        resourceRequests: [{ id: 'rr-1', quantityRequested: 1, resource: { name: 'Sound System' } }],
      },
    ];

    vi.spyOn(apiClient, 'fetchWithAuth').mockImplementation(async (url: string) => {
      if (url.includes('/api/bookings')) {
        return { ok: true, json: async () => bookingsPayload } as any;
      }
      return { ok: true, json: async () => [] } as any;
    });

    render(
      <MemoryRouter>
        <FacultyApprovals
          currentUser={{
            id: 'ict-tech-1',
            name: 'Victor Sabroso',
            email: 'ict.techservices@unc.edu.ph',
            role: 'staff',
            subtype: 'ict_tech_head',
            department: 'ICT Tech Services',
          }}
        />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Campus Robotics Demo')).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /Approve/i })).toBeInTheDocument();
  });

  it('exposes Approvals and Endorse Approver navigation in Layout for mechanical_engineer (Engr. Badiola)', () => {
    render(
      <MemoryRouter>
        <Layout
          currentUser={{
            id: 'mech-1',
            name: 'Engr. Badiola',
            email: 'mech.engineer@unc.edu.ph',
            role: 'staff',
            subtype: 'mechanical_engineer',
            department: 'Facilities & Maintenance',
          }}
          currentPage="dashboard"
          onNavigate={() => {}}
          onLogout={() => {}}
          notifications={[]}
          onMarkNotificationAsRead={() => {}}
          onMarkAllNotificationsAsRead={() => {}}
          onClearAllNotifications={() => {}}
        >
          <div>Child Content</div>
        </Layout>
      </MemoryRouter>
    );

    expect(screen.getByText('Approvals')).toBeInTheDocument();
    expect(screen.getByText('Endorse Approver')).toBeInTheDocument();
  });

  it('parses YYYY-MM-DD booking dates without UTC shift and looks up YYYY-MM-DD dateTimes in extractReservationTimeSlots', () => {
    const slots = extractReservationTimeSlots({
      timeStart: '2026-12-15T01:00:00.000Z',
      timeEnd: '2026-12-16T09:00:00.000Z',
      dates: JSON.stringify(['2026-12-15', '2026-12-16']),
      dateTimes: JSON.stringify({
        '2026-12-15': { start: '09:00', end: '12:00' },
        '2026-12-16': { start: '13:30', end: '16:30' },
      }),
    });

    expect(slots).toHaveLength(2);
    expect(slots[0].dateLabel).toBe('Dec 15, 2026');
    expect(slots[0].startStr).toBe('09:00');
    expect(slots[0].endStr).toBe('12:00');
    expect(slots[1].dateLabel).toBe('Dec 16, 2026');
    expect(slots[1].startStr).toBe('13:30');
    expect(slots[1].endStr).toBe('16:30');
  });

  it('keeps startup syncDirectory non-destructive for live staffCapacity, facilities, resources, and OSA org_directory overrides', async () => {
    const staffUpsertCalls: any[] = [];
    const facilityUpsertCalls: any[] = [];
    const facilityUpdateManyCalls: any[] = [];
    const resourceUpdateManyCalls: any[] = [];

    const mockPrisma: any = {
      user: {
        upsert: vi.fn().mockResolvedValue({}),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        findUnique: vi.fn().mockResolvedValue({ id: 'u-existing', role: 'staff', subtype: 'other' }),
        create: vi.fn().mockResolvedValue({}),
        update: vi.fn().mockResolvedValue({}),
      },
      facility: {
        updateMany: vi.fn().mockImplementation(async (args: any) => {
          facilityUpdateManyCalls.push(args);
          return { count: 0 };
        }),
        upsert: vi.fn().mockImplementation(async (args: any) => {
          facilityUpsertCalls.push(args);
          return {};
        }),
      },
      resource: {
        updateMany: vi.fn().mockImplementation(async (args: any) => {
          resourceUpdateManyCalls.push(args);
          return { count: 0 };
        }),
      },
      staffCapacity: {
        upsert: vi.fn().mockImplementation(async (args: any) => {
          staffUpsertCalls.push(args);
          return {};
        }),
      },
      rosterMember: {
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn().mockResolvedValue({ id: 'existing-roster' }),
        create: vi.fn().mockResolvedValue({}),
      },
    };

    await syncDirectory(mockPrisma, () => {});

    // Staff capacity upserts must never overwrite existing live GBMO counts
    expect(staffUpsertCalls.length).toBeGreaterThan(0);
    for (const call of staffUpsertCalls) {
      expect(call.update).toEqual({});
    }

    // Lab/lobby/grounds upserts must never overwrite existing live edits
    expect(facilityUpsertCalls.length).toBeGreaterThan(0);
    for (const call of facilityUpsertCalls) {
      expect(call.update).toEqual({});
    }

    // Facility verified updates must only target uninitialized rows (socialMediaUrl: null) or rentalFee: 0
    for (const call of facilityUpdateManyCalls) {
      expect(call.where.rentalFee === 0 || call.where.socialMediaUrl === null).toBe(true);
    }

    // Resource verified updates must only target uninitialized rows (notes: null) or rentalFee: 0
    for (const call of resourceUpdateManyCalls) {
      expect(call.where.rentalFee === 0 || call.where.notes === null).toBe(true);
    }

    // Must query live org_directory overrides from RosterMember before syncing users
    expect(mockPrisma.rosterMember.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { scopeType: 'org_directory', isActive: true },
      })
    );
  });
});
