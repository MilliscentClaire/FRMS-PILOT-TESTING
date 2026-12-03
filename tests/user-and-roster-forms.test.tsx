import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { generateSuggestedPassword } from '../lib/displayFormatters';
import { ROSTER_POSITION_SUGGESTIONS } from '../lib/rosterScopes';
import {
  buildAccountCreatedEmail,
  buildAccountVerifiedEmail,
} from '../lib/accountEmails';
import { UserManagement } from '../components/UserManagement';
import { SubProfileRosterPanel } from '../components/SubProfileRosterPanel';
import { Profile } from '../components/Profile';
import * as apiClient from '../lib/apiClient';
import type { User } from '../App';

afterEach(() => {
  vi.restoreAllMocks();
});

const ORG_NAME =
  'American Concrete Institute Philippines - University of Nueva Caceres Student Chapter';

const adviserUser: User = {
  id: 'adv-1',
  name: 'Samuel E. Bulalacao',
  email: 'samuel.bulalacao@gmail.com',
  role: 'faculty',
  subtype: 'advisor',
  department: 'College of Engineering and Architecture (CEA)',
  organizations: JSON.stringify([ORG_NAME]),
  isVerified: true,
  status: 'active',
};

const deanUser: User = {
  id: 'dean-1',
  name: 'SCIS Dean',
  email: 'dean.scis@unc.edu.ph',
  role: 'faculty',
  subtype: 'dean',
  department: 'School of Computer and Information Sciences (SCIS)',
  isVerified: true,
  status: 'active',
};

describe('generateSuggestedPassword', () => {
  it('always returns a 6-character alphanumeric string with both letters and numbers and no ambiguous characters', () => {
    for (let i = 0; i < 40; i++) {
      const pw = generateSuggestedPassword(6);
      expect(pw).toHaveLength(6);
      expect(pw).toMatch(/^[A-Za-z0-9]{6}$/);
      expect(pw).toMatch(/[A-Za-z]/);
      expect(pw).toMatch(/[0-9]/);
      expect(pw).not.toMatch(/[0O1lI]/);
    }
  });
});

describe('ROSTER_POSITION_SUGGESTIONS.org', () => {
  it('includes executive officers, year-level representatives, and committee directors/co-directors', () => {
    const expected = [
      'Faculty Adviser',
      'President',
      'Internal Vice-President',
      'External Vice-President',
      'Secretary',
      'Treasurer',
      'Auditor',
      'Public Relations Officer',
      'Public Information Officer',
      'Business Manager',
      '1st Year Representative',
      '2nd Year Representative',
      '3rd Year Representative',
      '4th Year Representative',
      '5th Year Representative',
      'Research Director',
      'Research Co-Director',
      'Financial Director',
      'Financial Co-Director',
      'Secretariat Director',
      'Secretariat Co-Director',
      'Creatives Director',
      'Creatives Co-Director',
      'Logistics Director',
      'Logistics Co-Director',
      'Technical and Event Director',
      'Technical and Event Co-Director',
      'Documentation Director',
      'Documentation Co-Director',
    ];
    for (const role of expected) {
      expect(ROSTER_POSITION_SUGGESTIONS.org).toContain(role);
    }
  });
});

describe('UserManagement scoped Add User form', () => {
  it('locks org scope, shows Year Level, pre-fills 6-char suggested password, and sends org on save for org advisers', async () => {
    const postCalls: any[] = [];
    vi.spyOn(apiClient, 'fetchWithAuth').mockImplementation(async (url, init) => {
      const u = String(url);
      if (u.startsWith('/api/users') && (!init?.method || init.method === 'GET')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (u.startsWith('/api/users') && init?.method === 'POST') {
        const parsed = JSON.parse(String(init.body || '{}'));
        postCalls.push(parsed);
        return new Response(
          JSON.stringify({ id: 'new-stu-1', ...parsed, createdAt: new Date().toISOString() }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (u.startsWith('/api/roster')) {
        return new Response(JSON.stringify({ members: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    render(<UserManagement currentUser={adviserUser} />);
    const addBtn = await screen.findByRole('button', { name: /add user/i });
    fireEvent.click(addBtn);

    expect(await screen.findByText('Add New User')).toBeInTheDocument();
    // Locked org scope: read-only org box shown instead of campus-wide combobox picker
    const lockedOrgEl = screen.getByTitle(ORG_NAME);
    expect(lockedOrgEl).toHaveTextContent(ORG_NAME);
    expect(lockedOrgEl.getAttribute('role')).not.toBe('combobox');
    expect(screen.queryByText('— Select Department / Org —')).not.toBeInTheDocument();
    expect(screen.getByText('Year Level')).toBeInTheDocument();

    // Auto-suggested 6-char alphanumeric password (masked by default for privacy)
    const pwInput = screen.getByPlaceholderText('At least 6 characters') as HTMLInputElement;
    expect(pwInput.type).toBe('password');
    expect(pwInput.value).toMatch(/^[A-Za-z0-9]{6}$/);

    // Eye toggle reveals and hides password cleanly
    fireEvent.click(screen.getByRole('button', { name: /show password/i }));
    expect(pwInput.type).toBe('text');
    fireEvent.click(screen.getByRole('button', { name: /hide password/i }));
    expect(pwInput.type).toBe('password');

    // Suggest regenerates a new 6-char alphanumeric password while staying masked
    fireEvent.click(screen.getByRole('button', { name: /suggest/i }));
    expect(pwInput.value).toMatch(/^[A-Za-z0-9]{6}$/);
    expect(pwInput.type).toBe('password');

    // Fill name & email and submit
    fireEvent.change(screen.getByPlaceholderText('e.g. Maria Santos'), {
      target: { value: 'Jeon Laurence Sibulo' },
    });
    fireEvent.change(screen.getByPlaceholderText('user@unc.edu.ph'), {
      target: { value: 'jeon.sibulo@unc.edu.ph' },
    });

    const submitButtons = screen.getAllByRole('button', { name: /^add user$/i });
    fireEvent.click(submitButtons[submitButtons.length - 1]);

    await waitFor(() => {
      expect(postCalls).toHaveLength(1);
    });
    expect(postCalls[0]).toMatchObject({
      name: 'Jeon Laurence Sibulo',
      email: 'jeon.sibulo@unc.edu.ph',
      role: 'student',
      department: 'College of Engineering and Architecture (CEA)',
      organizations: JSON.stringify([ORG_NAME]),
      sendCredentialsEmail: true,
    });
    expect(postCalls[0].password).toMatch(/^[A-Za-z0-9]{6}$/);
  }, 15000);

  it('locks Department to the Dean own department without exposing campus-wide picker', async () => {
    vi.spyOn(apiClient, 'fetchWithAuth').mockImplementation(async (url) => {
      if (String(url).startsWith('/api/roster')) {
        return new Response(JSON.stringify({ members: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    render(<UserManagement currentUser={deanUser} />);
    const addBtn = await screen.findByRole('button', { name: /add user/i });
    fireEvent.click(addBtn);

    expect(await screen.findByText('Add New User')).toBeInTheDocument();
    const lockedDeptEl = screen.getByTitle(
      'School of Computer and Information Sciences (SCIS)',
    );
    expect(lockedDeptEl).toBeInTheDocument();
    expect(lockedDeptEl.getAttribute('role')).not.toBe('combobox');
    expect(screen.queryByText('— Select Department / Org —')).not.toBeInTheDocument();
  });
});

describe('SubProfileRosterPanel role selector & custom role entry', () => {
  it('supports switching to custom role entry and submitting a custom position', async () => {
    const postBodies: any[] = [];
    vi.spyOn(apiClient, 'fetchWithAuth').mockImplementation(async (url, init) => {
      if (String(url).startsWith('/api/roster') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body || '{}'));
        postBodies.push(body);
        return new Response(
          JSON.stringify({ id: 'm-1', scopeType: 'org', isActive: true, ...body }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ members: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    render(<SubProfileRosterPanel currentUser={adviserUser} />);
    const addMemberBtn = await screen.findByRole('button', { name: /add member/i });
    fireEvent.click(addMemberBtn);

    expect(await screen.findByText('Add Sub-Profile Member')).toBeInTheDocument();
    expect(screen.getByText('Select a role / position...')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('e.g. Juan Dela Cruz'), {
      target: { value: 'Clemton Fronda' },
    });

    fireEvent.click(screen.getByRole('button', { name: /role not listed\? enter a custom role/i }));
    const customInput = await screen.findByPlaceholderText(
      /enter custom role \/ position/i,
    );
    fireEvent.change(customInput, { target: { value: 'Events & Logistics Head' } });

    const submitButtons = screen.getAllByRole('button', { name: /^add member$/i });
    fireEvent.click(submitButtons[submitButtons.length - 1]);

    await waitFor(() => {
      expect(postBodies).toHaveLength(1);
    });
    expect(postBodies[0]).toMatchObject({
      scopeName: ORG_NAME,
      fullName: 'Clemton Fronda',
      position: 'Events & Logistics Head',
    });
  }, 15000);

  it('re-enables Add Member and reloads roster when adviser organizations hydrate after session restore', async () => {
    const getRosterSpy = vi.fn().mockImplementation(async () =>
      new Response(JSON.stringify({ members: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.spyOn(apiClient, 'fetchWithAuth').mockImplementation(getRosterSpy);

    const { rerender } = render(
      <SubProfileRosterPanel currentUser={{ ...adviserUser, organizations: undefined }} />,
    );

    const addBtnDisabled = await screen.findByRole('button', { name: /add member/i });
    expect(addBtnDisabled).toBeDisabled();

    rerender(<SubProfileRosterPanel currentUser={adviserUser} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /add member/i })).toBeEnabled();
      expect(getRosterSpy).toHaveBeenCalledTimes(2);
    });
  });
});

describe('Account email templates & Profile Change Password', () => {
  it('builds temporary-password email for adviser/admin creations and passwordless confirmation for verified self-signups', () => {
    const createdMail = buildAccountCreatedEmail({
      name: 'Jeon Sibulo',
      email: 'jeon.sibulo@unc.edu.ph',
      temporaryPassword: 'K7m4P9',
      createdBy: 'samuel.bulalacao@gmail.com',
      organization: ORG_NAME,
    });
    expect(createdMail.subject).toContain('Credentials');
    expect(createdMail.text).toContain('K7m4P9');
    expect(createdMail.html).toContain('K7m4P9');
    expect(createdMail.text).toContain('Profile -> Change Password');

    const verifiedMail = buildAccountVerifiedEmail({
      name: 'New Student',
      email: 'new.student@unc.edu.ph',
      verifiedBy: 'samuel.bulalacao@gmail.com',
    });
    expect(verifiedMail.subject).toContain('Verified');
    expect(verifiedMail.text).not.toContain('Temporary Password');
    expect(verifiedMail.text).toContain('password you created when you signed up');
  });

  it('validates and submits Change Password from Profile', async () => {
    const postSpy = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ ok: true, message: 'Password updated successfully.' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.spyOn(apiClient, 'fetchWithAuth').mockImplementation(postSpy);

    const studentUser: User = {
      id: 'stu-1',
      name: 'Jeon Sibulo',
      email: 'jeon.sibulo@unc.edu.ph',
      role: 'student',
      department: 'College of Engineering and Architecture (CEA)',
      organizations: JSON.stringify([ORG_NAME]),
    };

    render(<Profile currentUser={studentUser} />);

    expect(screen.getByText(/security & change password/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Current Password'), {
      target: { value: 'K7m4P9' },
    });
    fireEvent.change(screen.getByLabelText('New Password'), {
      target: { value: 'NewStrongPass99' },
    });
    fireEvent.change(screen.getByLabelText('Confirm New Password'), {
      target: { value: 'NewStrongPass99' },
    });

    fireEvent.click(screen.getByRole('button', { name: /update password/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledTimes(1);
    });
    expect(postSpy.mock.calls[0][0]).toBe('/api/auth/change-password');
    const body = JSON.parse(String(postSpy.mock.calls[0][1]?.body || '{}'));
    expect(body).toEqual({
      currentPassword: 'K7m4P9',
      newPassword: 'NewStrongPass99',
    });
  });
});
