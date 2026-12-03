import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  formatActivityType,
  formatAdviserStatus,
  formatPersonnelRole,
  formatTime12Hour,
} from '../lib/displayFormatters';
import { ReservationDetailsModal } from '../components/ReservationDetailsModal';
import { RequestDetailsDialog } from '../components/RequestDetailsDialog';
import { CalendarView } from '../components/CalendarView';
import * as apiClient from '../lib/apiClient';
import type { User } from '../App';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Display Formatters & Complete Approver/Calendar Details', () => {
  it('formats activityType, adviserStatus, personnel roles, and 12-hour times cleanly without raw codes', () => {
    expect(formatActivityType('seminar_workshop')).toBe('Seminar / Workshop');
    expect(formatActivityType('Seminar_workshop')).toBe('Seminar / Workshop');
    expect(formatActivityType('student')).toBe('Student Sponsored');
    expect(formatActivityType('university_sponsored')).toBe('University Sponsored');
    expect(formatActivityType('sporting_event')).toBe('Sporting Event');
    expect(formatActivityType('custom_convocation_event')).toBe('Custom Convocation Event');

    expect(formatAdviserStatus('gbmo_approved_no_adviser')).toBe('Cleared by GBMO Without Adviser');
    expect(formatAdviserStatus('pending')).toBe('Pending Confirmation');
    expect(formatAdviserStatus('confirmed')).toBe('Confirmed Attendance');

    expect(formatPersonnelRole('sound_operator')).toBe('Sound System Operator');
    expect(formatPersonnelRole('generator_operator')).toBe('Generator Set Operator');
    expect(formatPersonnelRole('ict_technician')).toBe('ICT Technician');

    expect(formatTime12Hour('09:30')).toBe('9:30 AM');
    expect(formatTime12Hour('13:05')).toBe('1:05 PM');
    expect(formatTime12Hour('00:00')).toBe('12:00 AM');
    expect(formatTime12Hour('12:45')).toBe('12:45 PM');
  });

  it('ReservationDetailsModal renders formatted Seminar / Workshop, GB-26 form badge, adviser, amenities, joint partner, supporting letter, and exact minutes', () => {
    render(
      <ReservationDetailsModal
        isOpen={true}
        onClose={() => {}}
        event={{
          id: 'res-cal-1',
          facility: 'Social Hall',
          date: new Date('2026-12-18T00:00:00.000Z'),
          timeStart: '09:30',
          timeEnd: '15:45',
          purpose: 'Regional Seminar',
          status: 'pending',
          requester: 'LGU Naga Event Office',
          department: 'External Organization',
          requestingOrg: 'Naga Youth Partner Org',
          activityType: 'seminar_workshop',
          description: 'Annual youth seminar',
          formVariant: 'external',
          docControlNo: 'UNC-FM-GB-26',
          adviserName: 'Geo-Nell E. Rivera',
          adviserEmail: 'coordinator.sa@unc.edu.ph',
          adviserStatus: 'confirmed',
          requestedAmenities: ['Stage Podium', 'Air Conditioning'],
          jointSponsorship: {
            isJointSponsored: true,
            partnerName: 'Naga City Youth Council',
          },
          supportingLetter: {
            reference: 'Letter of Intent #2026-09',
            fileUrl: '/uploads/letters/letter.pdf',
          },
          attendees: 120,
          equipment: ['Microphone ×2'],
          personnel: ['Sound System Operator (1 staff)'],
        }}
      />,
    );

    expect(screen.getByText('Seminar / Workshop')).toBeInTheDocument();
    expect(screen.queryByText(/seminar_workshop/i)).toBeNull();
    expect(screen.getByText(/UNC-FM-GB-26/i)).toBeInTheDocument();
    expect(screen.getByText('Naga Youth Partner Org')).toBeInTheDocument();
    expect(screen.getByText(/Geo-Nell E\. Rivera/)).toBeInTheDocument();
    expect(screen.getByText(/Confirmed Attendance/)).toBeInTheDocument();
    expect(screen.getByText('Stage Podium')).toBeInTheDocument();
    expect(screen.getByText('Naga City Youth Council')).toBeInTheDocument();
    expect(screen.getByText(/Letter of Intent #2026-09/)).toBeInTheDocument();
    expect(screen.getByText('View Document')).toHaveAttribute('href', '/uploads/letters/letter.pdf');
    expect(screen.getByText('9:30 AM - 3:45 PM')).toBeInTheDocument();
  });

  it('RequestDetailsDialog renders formatted adviser status, supporting letter link, and billing summary for approvers', () => {
    render(
      <RequestDetailsDialog
        isOpen={true}
        onClose={() => {}}
        request={{
          id: 'res-req-1',
          purpose: 'USG General Assembly',
          activityType: 'student',
          status: 'pending',
          requestingOrg: 'University Student Government (USG)',
          facility: { name: 'Sports Palace' },
          expectedAttendees: 300,
          timeStart: '2026-12-20T09:00:00.000Z',
          timeEnd: '2026-12-20T12:00:00.000Z',
          adviserName: 'Geo-Nell E. Rivera',
          adviserEmail: 'coordinator.sa@unc.edu.ph',
          adviserStatus: 'gbmo_approved_no_adviser',
          supportingLetter: {
            reference: 'OSA Proposal #2026-44',
            fileUrl: '/uploads/letters/usg.pdf',
          },
          payments: [
            {
              amountDue: 5000,
              amountPaid: 5000,
              paymentStatus: 'paid',
              orNumber: 'OR-2026-991',
            },
          ],
          workflowStages: [],
        }}
      />,
    );

    expect(screen.getByText('Cleared by GBMO Without Adviser')).toBeInTheDocument();
    expect(screen.getAllByText(/OSA Proposal #2026-44/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('View Document')[0]).toHaveAttribute('href', '/uploads/letters/usg.pdf');
    expect(screen.getByText('Billing & Payment Summary')).toBeInTheDocument();
    expect(screen.getByText('OR-2026-991')).toBeInTheDocument();
  });

  it('CalendarView counts Needs Your Review accurately for Sir Geo (sac) when assigned as Organization Adviser of Record', async () => {
    const start = new Date();
    start.setDate(start.getDate() + 2);
    start.setHours(10, 0, 0, 0);
    const end = new Date(start);
    end.setHours(12, 0, 0, 0);

    vi.spyOn(apiClient, 'fetchWithAuth').mockImplementation(async (path: string) => {
      if (path === '/api/bookings') {
        return {
          ok: true,
          json: async () => [
            {
              id: 'usg-1',
              purpose: 'USG Leadership Summit',
              status: 'pending',
              timeStart: start.toISOString(),
              timeEnd: end.toISOString(),
              requestingOrg: 'University Student Government (USG)',
              adviserName: 'Geo-Nell E. Rivera',
              adviserEmail: 'coordinator.sa@unc.edu.ph',
              adviserStatus: 'pending',
              user: { name: 'USG President', department: 'Office of Student Affairs' },
              facility: { name: 'Social Hall', type: 'events' },
              workflowStages: [
                {
                  roleType: 'organization-adviser',
                  stageName: 'Organization Adviser (Accountable Signatory)',
                  status: 'pending',
                },
              ],
            },
          ],
        } as any;
      }
      if (path === '/api/facilities') {
        return {
          ok: true,
          json: async () => [{ id: 'f1', name: 'Social Hall', type: 'events', isAvailable: true }],
        } as any;
      }
      return { ok: true, json: async () => [] } as any;
    });

    const sirGeo: User = {
      id: 'sac-1',
      name: 'Geo-Nell E. Rivera',
      email: 'coordinator.sa@unc.edu.ph',
      role: 'faculty',
      subtype: 'sac',
      department: 'Office of Student Affairs',
    };

    render(
      <MemoryRouter>
        <CalendarView currentUser={sirGeo} />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Needs Your Review')).toBeInTheDocument();
    expect(await screen.findByText('USG Leadership Summit')).toBeInTheDocument();
    expect(screen.getByText('Pending at a stage you can review')).toBeInTheDocument();
  });
});
