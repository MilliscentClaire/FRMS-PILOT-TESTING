import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Step2VenueAttendees } from '../components/request-form/Step2VenueAttendees';
import * as apiClient from '../lib/apiClient';

vi.mock('../lib/apiClient', () => ({
  fetchWithAuth: vi.fn().mockResolvedValue({
    ok: true,
    json: async () => [
      { id: 'fac-1', name: 'JH lobby', type: 'lobby', capacity: 150, isAvailable: true },
    ],
  }),
}));

describe('Step2VenueAttendees', () => {
  it('shows only the lobby building selector for the Lobby category and includes admin-created lobby facilities', async () => {
    render(
      <Step2VenueAttendees
        venueCategory="lobby"
        setVenueCategory={vi.fn()}
        selectedVenue=""
        setSelectedVenue={vi.fn()}
        selectedCourts={[]}
        setSelectedCourts={vi.fn()}
        classrooms={[{ id: 'classroom-1', building: '', room: '' }]}
        setClassrooms={vi.fn()}
        lobbyBldg=""
        setLobbyBldg={vi.fn()}
        frontBldg=""
        setFrontBldg={vi.fn()}
        expectedNumber=""
        setExpectedNumber={vi.fn()}
      />,
    );

    expect(screen.getByText('Lobby Building')).toBeInTheDocument();
    const dropdownBtn = screen.getByRole('button', { name: /search building/i });
    expect(dropdownBtn).toBeInTheDocument();
    expect(screen.queryByText('Specific Venue')).not.toBeInTheDocument();

    fireEvent.click(dropdownBtn);
    await waitFor(() => {
      expect(screen.getByText('JH lobby')).toBeInTheDocument();
    });
    expect(screen.queryByText('Main Building')).not.toBeInTheDocument();
    expect(screen.queryByText('Engineering Building')).not.toBeInTheDocument();
  });
});
