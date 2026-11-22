import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import bcrypt from 'bcryptjs';
import { authenticatePasswordUser } from '../lib/authUtils';
import { getUserManagementScope } from '../lib/accreditedOrgs';
import { getRosterAccess } from '../lib/rosterScopes';
import { ExternalServicesCatalog } from '../components/ExternalServicesCatalog';
import { Step1ActivityDetails } from '../components/request-form/Step1ActivityDetails';
import { Step2VenueAttendees } from '../components/request-form/Step2VenueAttendees';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Secretariat Defense Write-Up Implementations', () => {
  it('blocks inactive and temporarily disabled users from signing in / transacting (Villanueva #5)', async () => {
    const hash = await bcrypt.hash('pass123', 10);
    const makePrisma = (status: string) => ({
      user: {
        findUnique: async () => ({
          id: 'u1',
          email: 'user@unc.edu.ph',
          role: 'student',
          status,
          isVerified: true,
          passwordHash: hash,
        }),
      },
    });

    const disabledRes = await authenticatePasswordUser({
      prisma: makePrisma('temporarily_disabled'),
      bcrypt,
      email: 'user@unc.edu.ph',
      password: 'pass123',
      role: 'student',
    });
    expect(disabledRes.ok).toBe(false);
    expect(disabledRes.status).toBe(403);
    expect(disabledRes.error).toMatch(/Only active users/i);

    const inactiveRes = await authenticatePasswordUser({
      prisma: makePrisma('inactive'),
      bcrypt,
      email: 'user@unc.edu.ph',
      password: 'pass123',
      role: 'student',
    });
    expect(inactiveRes.ok).toBe(false);
    expect(inactiveRes.status).toBe(403);

    const activeRes = await authenticatePasswordUser({
      prisma: makePrisma('active'),
      bcrypt,
      email: 'user@unc.edu.ph',
      password: 'pass123',
      role: 'student',
    });
    expect(activeRes.ok).toBe(true);
  });

  it('grants Global Administrator full roster & super-user governance while keeping GBMO view-only on rosters (Villanueva #1)', () => {
    const globalScope = getUserManagementScope({ role: 'admin', subtype: 'global_admin' });
    expect(globalScope.mode).toBe('global');
    expect(globalScope.title).toMatch(/Global Administrator/i);

    const globalRoster = getRosterAccess({ role: 'admin', subtype: 'global_admin', isSuperUser: true });
    expect(globalRoster.mode).toBe('edit');

    const gbmoRoster = getRosterAccess({ role: 'admin', subtype: 'gbmo' });
    expect(gbmoRoster.mode).toBe('view');
  });

  it('renders VIP / Higher Authority Immediate Event Exception (1-4 Days Ahead) in Step1ActivityDetails (Villanueva & Danila)', () => {
    render(
      <Step1ActivityDetails
        isGuestUser={false}
        currentUser={{ id: 'u1', name: 'Test Faculty', email: 'fac@unc.edu.ph', role: 'faculty' }}
        activityType="university"
        setActivityType={() => {}}
        eventName="Emergency Assembly"
        setEventName={() => {}}
        programDetails=""
        setProgramDetails={() => {}}
        dates={undefined}
        setDates={() => {}}
        selectedDates={[]}
        handleDateSelect={() => {}}
        removeDate={() => {}}
        timeStart=""
        setTimeStart={() => {}}
        timeEnd=""
        setTimeEnd={() => {}}
        dateTimes={{}}
        updateDateTime={() => {}}
        copyFirstTimeToAll={() => {}}
        suspendClasses={false}
        setSuspendClasses={() => {}}
        offsetDetails=""
        setOffsetDetails={() => {}}
        hasExternalGuests={false}
        setHasExternalGuests={() => {}}
        invitedPersons={[]}
        addInvitedPerson={() => {}}
        updateInvitedPerson={() => {}}
        removeInvitedPerson={() => {}}
        requestingDept="SCIS"
        setRequestingDept={() => {}}
        requestingOrg=""
        setRequestingOrg={() => {}}
        customOrganization=""
        setCustomOrganization={() => {}}
        participants=""
        setParticipants={() => {}}
        contactPerson=""
        setContactPerson={() => {}}
        contactPhone=""
        setContactPhone={() => {}}
        contactEmail=""
        setContactEmail={() => {}}
        isVipException={true}
        setIsVipException={() => {}}
        vipAuthority="University President"
        setVipAuthority={() => {}}
        specialConsideration="Presidential urgent directive"
        setSpecialConsideration={() => {}}
      />
    );
    expect(screen.getByText(/VIP \/ Higher Authority Immediate Event Exception/i)).toBeInTheDocument();
    expect(screen.getByDisplayValue('Presidential urgent directive')).toBeInTheDocument();
  });

  it('excludes non-functional and unavailable facilities and warns the requestor in Step2VenueAttendees (Marquez)', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => [
        { id: 'f1', name: 'Social Hall', type: 'events', capacity: 250, isAvailable: true, facilityStatus: 'available' },
        { id: 'f2', name: 'Broken Chapel', type: 'events', capacity: 300, isAvailable: false, facilityStatus: 'non_functional' },
      ],
    } as any);

    render(
      <Step2VenueAttendees
        venueCategory="events"
        setVenueCategory={() => {}}
        selectedVenue=""
        setSelectedVenue={() => {}}
        selectedCourts={[]}
        setSelectedCourts={() => {}}
        classrooms={[]}
        setClassrooms={() => {}}
        lobbyBldg=""
        setLobbyBldg={() => {}}
        frontBldg=""
        setFrontBldg={() => {}}
        expectedNumber=""
        setExpectedNumber={() => {}}
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/Broken Chapel \(Non-Functional \/ Under Repair\)/i)).toBeInTheDocument();
    });
  });

  it('renders separate External Services & Applicable Fees catalog with tariffs and estimator (Marquez)', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/facilities')) {
        return {
          ok: true,
          json: async () => [
            { id: 'f1', name: 'Sports Palace', type: 'sports', capacity: 3000, rentalFee: 5000, isAvailable: true, facilityStatus: 'available' },
          ],
        } as any;
      }
      if (url.includes('/api/resources')) {
        return {
          ok: true,
          json: async () => [
            { id: 'r1', name: 'Sound System', category: 'ict', quantity: 2, goodQuantity: 2, fairQuantity: 0, condition: 'good', rentalFee: 1500, isShareable: true, managedBy: 'ict' },
          ],
        } as any;
      }
      return { ok: true, json: async () => [] } as any;
    });

    render(
      <MemoryRouter>
        <ExternalServicesCatalog currentUser={{ id: 'g1', name: 'External Client', email: 'guest@example.com', role: 'guest' }} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Available Services & Applicable Fees')).toBeInTheDocument();
      expect(screen.getByText('Sports Palace')).toBeInTheDocument();
      expect(screen.getByText('₱5,000')).toBeInTheDocument();
    });
  });
});
