import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { CalendarView } from '../components/CalendarView';
import type { User } from '../App';

const eventStart = new Date();
eventStart.setDate(eventStart.getDate() + 1);
eventStart.setHours(10, 0, 0, 0);
const eventEnd = new Date(eventStart);
eventEnd.setHours(12, 0, 0, 0);

vi.mock('../lib/apiClient', () => ({
  fetchWithAuth: vi.fn().mockImplementation((path: string) =>
    Promise.resolve({
      ok: true,
      json: async () => {
        if (path === '/api/bookings') {
          return [{
            id: 'reservation-1',
            purpose: 'Student Athletics Meet',
            status: 'pending',
            timeStart: eventStart.toISOString(),
            timeEnd: eventEnd.toISOString(),
            expectedAttendees: 120,
            activityType: 'student',
            dates: null,
            dateTimes: null,
            user: { name: 'Student Organizer', department: 'College of Education' },
            facility: { name: 'Sports Palace', type: 'sports' },
            workflowStages: [{
              roleType: 'final-admin',
              stageName: 'Grounds and Buildings Superintendent',
              status: 'pending',
            }],
            resourceRequests: [{
              quantityRequested: 2,
              resource: { name: 'Basketball' },
            }],
            personnel: [],
          }];
        }
        if (path === '/api/facilities') {
          return [{ id: 'facility-1', name: 'Sports Palace', type: 'sports', isAvailable: true }];
        }
        return [];
      },
    }),
  ),
}));

function CurrentLocation() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname}{location.search}</div>;
}

describe('CalendarView', () => {
  it('shows event quick details and an approval-list action for an approver', async () => {
    const currentUser: User = {
      id: 'gbmo-1',
      name: 'GBMO Admin',
      email: 'admin.gbmo@unc.edu.ph',
      role: 'admin',
      subtype: 'gbmo',
    };

    render(
      <MemoryRouter>
        <CalendarView currentUser={currentUser} />
        <CurrentLocation />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Needs Your Review')).toBeInTheDocument();
    await screen.findByText('Student Athletics Meet');
    await screen.findByRole('button', { name: 'Quick view' }).then((button) => button.click());

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Requesting Office / Department')).toBeInTheDocument();
    expect(within(dialog).getByText('College of Education')).toBeInTheDocument();
    expect(within(dialog).getByText('Basketball ×2')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Review this request' }));
    });
    expect(await screen.findByTestId('location')).toHaveTextContent(
      '/approvals?reservationId=reservation-1',
    );
  }, 15000);

  it('shows a header New Request button beside status pills for eligible users and hides it for staff', async () => {
    const studentUser: User = {
      id: 'stu-1',
      name: 'Xyrene Jen Quinto',
      email: 'xyrenejen.quinto@unc.edu.ph',
      role: 'student',
    };

    const { unmount } = render(
      <MemoryRouter>
        <CalendarView currentUser={studentUser} />
        <CurrentLocation />
      </MemoryRouter>,
    );

    const newReqBtn = await screen.findByRole('button', { name: 'New Request' });
    await act(async () => {
      fireEvent.click(newReqBtn);
    });
    expect(await screen.findByTestId('location')).toHaveTextContent('/request');
    unmount();

    const staffUser: User = {
      id: 'staff-1',
      name: 'Janitor Staff',
      email: 'staff@unc.edu.ph',
      role: 'staff',
      subtype: 'janitorial',
    };
    render(
      <MemoryRouter>
        <CalendarView currentUser={staffUser} />
      </MemoryRouter>,
    );
    await screen.findByText(/Incoming for Approval/i);
    expect(screen.queryByRole('button', { name: 'New Request' })).toBeNull();
  }, 15000);
});
