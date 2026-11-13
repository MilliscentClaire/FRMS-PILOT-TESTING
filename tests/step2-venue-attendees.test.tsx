import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Step2VenueAttendees } from '../components/request-form/Step2VenueAttendees';

vi.mock('../lib/apiClient', () => ({
  fetchWithAuth: vi.fn().mockResolvedValue({
    ok: true,
    json: async () => [],
  }),
}));

describe('Step2VenueAttendees', () => {
  it('shows only the lobby building selector for the Lobby category', () => {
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
    expect(screen.getByRole('button', { name: /search building/i })).toBeInTheDocument();
    expect(screen.queryByText('Specific Venue')).not.toBeInTheDocument();
  });
});
