import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/card';
import { Step4PersonnelServices } from '../components/request-form/Step4PersonnelServices';
import { Step3ResourcesEquipment } from '../components/request-form/Step3ResourcesEquipment';
import { FacultyApprovals } from '../components/FacultyApprovals';
import { normalizeDepartment, isSameDepartment, getRequesterDepartment } from '../lib/departmentUtils';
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

  it('renders Step3ResourcesEquipment permanent inclusions and Included with venue badges without emoji or lock icons', () => {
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
    expect(screen.getAllByText('Included with venue').length).toBeGreaterThan(0);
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
});
