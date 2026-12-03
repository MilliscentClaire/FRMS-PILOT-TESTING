import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import {
  canManageOrgDirectory,
  getUserConnectedOrganizations,
  mergeAccreditedDirectory,
  resolveStudentBookingIdentity,
} from '../lib/accreditedOrgs';
import { OSA_ADVISER_FALLBACK } from '../lib/accreditedOrgsData';
import { OrgDirectoryPanel } from '../components/OrgDirectoryPanel';
import * as apiClient from '../lib/apiClient';
import type { User } from '../App';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('OSA Accredited Organizations Directory Governance', () => {
  it('allows only the OSA Director (sac) and Global Admin to edit the org directory', () => {
    expect(canManageOrgDirectory({ role: 'faculty', subtype: 'sac' })).toBe(true);
    expect(canManageOrgDirectory({ role: 'admin', subtype: 'global_admin' })).toBe(true);
    expect(canManageOrgDirectory({ role: 'admin', subtype: 'gbmo', isSuperUser: true })).toBe(true);

    // Endorsed temporary sessions must not retain directory governance
    expect(canManageOrgDirectory({ role: 'faculty', subtype: 'sac', isEndorsed: true })).toBe(false);

    // Other roles cannot manage the directory
    expect(canManageOrgDirectory({ role: 'faculty', subtype: 'advisor' })).toBe(false);
    expect(canManageOrgDirectory({ role: 'faculty', subtype: 'dean' })).toBe(false);
    expect(canManageOrgDirectory({ role: 'admin', subtype: 'gbmo' })).toBe(false);
    expect(canManageOrgDirectory({ role: 'admin', subtype: 'vp_administration' })).toBe(false);
    expect(canManageOrgDirectory({ role: 'staff', subtype: 'venue_coordinator' })).toBe(false);
    expect(canManageOrgDirectory({ role: 'student' })).toBe(false);
    expect(canManageOrgDirectory({ role: 'guest' })).toBe(false);
  });

  it('merges live overrides for president/adviser turnover, OSA fallback, and newly accredited orgs', () => {
    const orgName =
      'American Concrete Institute Philippines - University of Nueva Caceres Student Chapter';

    const updatedDirectory = mergeAccreditedDirectory([
      {
        name: orgName,
        category: 'Academic',
        department: 'College of Engineering and Architecture (CEA)',
        presidentName: 'New Incoming President',
        presidentEmail: 'newpres@unc.edu.ph',
        presidentTitle: 'President',
        adviserName: 'Engr. New Adviser',
        adviserEmail: 'newadviser@unc.edu.ph',
        adviserListed: true,
      },
      {
        name: 'UNC Robotics Guild',
        category: 'Academic',
        department: 'College of Engineering and Architecture (CEA)',
        presidentName: 'Robo Lead',
        presidentEmail: 'roboleads@unc.edu.ph',
        presidentTitle: 'President',
        adviserName: '',
        adviserEmail: '',
        adviserListed: false,
      },
    ]);

    // Original baseline count was 45 -> adding 1 new org yields 46
    expect(updatedDirectory.length).toBe(46);

    // Outgoing president (whose User.organizations was also cleared on save) can no longer submit for the org
    const outgoingUser = {
      role: 'student',
      email: 'xyrenejen.quinto@unc.edu.ph',
      department: 'College of Engineering and Architecture (CEA)',
      organizations: null,
    };
    const outgoingResult = resolveStudentBookingIdentity(outgoingUser, orgName, updatedDirectory);
    expect(outgoingResult.ok).toBe(false);

    // Incoming president resolves immediately via live directory email even before User.organizations JSON updates
    const incomingUser = {
      role: 'student',
      email: 'newpres@unc.edu.ph',
      department: 'College of Engineering and Architecture (CEA)',
      organizations: null,
    };
    const incomingConnected = getUserConnectedOrganizations(incomingUser, updatedDirectory);
    expect(incomingConnected).toHaveLength(1);
    expect(incomingConnected[0].adviserName).toBe('Engr. New Adviser');
    expect(incomingConnected[0].adviserEmail).toBe('newadviser@unc.edu.ph');

    const incomingResult = resolveStudentBookingIdentity(incomingUser, orgName, updatedDirectory);
    expect(incomingResult.ok).toBe(true);
    if (incomingResult.ok) {
      expect(incomingResult.adviserName).toBe('Engr. New Adviser');
      expect(incomingResult.adviserEmail).toBe('newadviser@unc.edu.ph');
    }

    // Newly accredited 46th org without listed adviser falls back to OSA Director Geo-Nell E. Rivera
    const newOrgStudent = {
      role: 'student',
      email: 'roboleads@unc.edu.ph',
      department: 'College of Engineering and Architecture (CEA)',
      organizations: null,
    };
    const newOrgIdentity = resolveStudentBookingIdentity(
      newOrgStudent,
      'UNC Robotics Guild',
      updatedDirectory,
    );
    expect(newOrgIdentity.ok).toBe(true);
    if (newOrgIdentity.ok) {
      expect(newOrgIdentity.adviserName).toBe(OSA_ADVISER_FALLBACK.name);
      expect(newOrgIdentity.adviserEmail).toBe(OSA_ADVISER_FALLBACK.email);
      expect(newOrgIdentity.isOsaFallback).toBe(true);
    }
  });

  it('renders OrgDirectoryPanel for Sir Geo (sac), submits PUT /api/organizations, and hides for non-OSA users', async () => {
    const sirGeo: User = {
      id: 'sac-1',
      name: 'Geo-Nell E. Rivera',
      email: 'coordinator.sa@unc.edu.ph',
      role: 'faculty',
      subtype: 'sac',
      department: 'Office of Student Affairs',
    };

    const sampleOrg = {
      name: 'American Concrete Institute Philippines - University of Nueva Caceres Student Chapter',
      category: 'Academic',
      department: 'College of Engineering and Architecture (CEA)',
      presidentName: 'Xyrene Jen Quinto',
      presidentEmail: 'xyrenejen.quinto@unc.edu.ph',
      presidentTitle: 'President',
      adviserName: 'Samuel E. Bulalacao',
      adviserEmail: 'samuel.bulalacao@gmail.com',
      adviserListed: true,
    };

    const fetchSpy = vi.spyOn(apiClient, 'fetchWithAuth').mockImplementation(async (url, init) => {
      if (url === '/api/organizations' && (!init || !init.method || init.method === 'GET')) {
        return {
          ok: true,
          json: async () => ({
            organizations: [sampleOrg],
            canManage: true,
            facultyCandidates: [
              { id: 'f1', name: 'Engr. Updated Adviser', email: 'updated.adviser@unc.edu.ph', department: 'CEA' },
            ],
            studentCandidates: [
              { id: 's1', name: 'Updated Pres', email: 'updated.pres@unc.edu.ph', department: 'CEA' },
            ],
          }),
        } as any;
      }
      if (url === '/api/organizations' && init?.method === 'PUT') {
        const body = JSON.parse(String(init.body || '{}'));
        return {
          ok: true,
          json: async () => ({
            organization: body,
            organizations: [body],
            warnings: [],
          }),
        } as any;
      }
      return { ok: false, json: async () => ({}) } as any;
    });

    const onUpdated = vi.fn();
    const { unmount } = render(
      <OrgDirectoryPanel currentUser={sirGeo} onDirectoryUpdated={onUpdated} />,
    );

    expect(await screen.findByText('OSA Accredited Organizations Directory')).toBeInTheDocument();
    await screen.findByText(/Samuel E\. Bulalacao/);

    fireEvent.click(screen.getByRole('button', { name: /Edit Officer \/ Adviser/i }));
    fireEvent.change(screen.getByLabelText('President Name'), {
      target: { value: 'Updated Pres' },
    });
    fireEvent.change(screen.getByLabelText('President Email'), {
      target: { value: 'updated.pres@unc.edu.ph' },
    });
    fireEvent.change(screen.getByLabelText('Adviser Name'), {
      target: { value: 'Engr. Updated Adviser' },
    });
    fireEvent.change(screen.getByLabelText('Adviser Email'), {
      target: { value: 'updated.adviser@unc.edu.ph' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Directory Changes/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/organizations',
        expect.objectContaining({ method: 'PUT' }),
      );
      expect(onUpdated).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText(/Engr\. Updated Adviser/)).toBeInTheDocument();
    expect(screen.getByText(/Updated Pres/)).toBeInTheDocument();

    unmount();

    const regularStudent: User = {
      id: 'stu-2',
      name: 'Juan Dela Cruz',
      email: 'student@unc.edu.ph',
      role: 'student',
    };
    const { container } = render(<OrgDirectoryPanel currentUser={regularStudent} />);
    expect(container.firstChild).toBeNull();
  }, 15000);
});
