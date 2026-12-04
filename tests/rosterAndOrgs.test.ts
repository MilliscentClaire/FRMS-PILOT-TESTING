import { describe, it, expect } from 'vitest';
import {
  ACCREDITED_ORGANIZATIONS,
  getUserManagementScope,
} from '../lib/accreditedOrgs';
import {
  ACCREDITED_ORGANIZATIONS_DATA,
  OSA_ADVISER_FALLBACK,
} from '../lib/accreditedOrgsData.js';
import {
  getRosterAccess,
  parseOrganizationNames,
  ROSTER_UNIT_SUBTYPES,
} from '../lib/rosterScopes';
// @ts-expect-error Untyped server JS module under strict tsconfig
import { parseMemberInput } from '../server/features/roster.js';
// @ts-expect-error Untyped Prisma sync script under strict tsconfig
import { STAFF_ACCOUNTS, STAFF_RENAMES } from '../prisma/sync_directory.js';

describe('OSA 2026-2027 Accredited Organizations Directory', () => {
  it('contains all 46 accredited organizations, councils, fraternities/sororities, and publication', () => {
    expect(ACCREDITED_ORGANIZATIONS_DATA.length).toBe(46);
    expect(ACCREDITED_ORGANIZATIONS.length).toBe(46);

    const categories = new Set(ACCREDITED_ORGANIZATIONS.map((o) => o.category));
    expect(categories).toEqual(
      new Set([
        'Academic',
        'Non-Academic',
        'Fraternity / Sorority',
        'Student Government & Councils',
        'School Publication',
      ]),
    );
  });

  it('assigns valid emails and uses OSA Director Geo-Nell E. Rivera fallback when adviser is unlisted', () => {
    expect(OSA_ADVISER_FALLBACK.name).toBe('Geo-Nell E. Rivera');
    expect(OSA_ADVISER_FALLBACK.email).toBe('coordinator.sa@unc.edu.ph');

    for (const org of ACCREDITED_ORGANIZATIONS) {
      expect(org.name.length).toBeGreaterThan(2);
      expect(org.presidentName.length).toBeGreaterThan(2);
      expect(org.presidentEmail).toContain('@');
      expect(org.adviserEmail).toContain('@');
      if (!org.adviserListed) {
        expect(org.adviserEmail).toBe(OSA_ADVISER_FALLBACK.email);
        expect(org.adviserName).toContain('Geo-Nell E. Rivera');
      }
    }
  });
});

describe('Sub-Profile Roster Access & Scoped Head Permissions', () => {
  it('parses organization names cleanly regardless of JSON or officer title suffix', () => {
    expect(
      parseOrganizationNames(
        JSON.stringify([
          'Black Box Society (President)',
          'UNC BIDYO',
          'The Democrat (Editor-in-Chief)',
        ]),
      ),
    ).toEqual(['Black Box Society', 'UNC BIDYO', 'The Democrat']);
  });

  it('grants EDIT access to Advisers, Deans, Coordinators, and Unit Heads within their own scope', () => {
    const advisor = getRosterAccess({
      role: 'faculty',
      subtype: 'advisor',
      organizations: JSON.stringify(['Black Box Society']),
    });
    expect(advisor.mode).toBe('edit');
    expect(advisor.scopeType).toBe('org');
    expect(advisor.scopeNames).toEqual(['Black Box Society']);

    const dean = getRosterAccess({
      role: 'faculty',
      subtype: 'dean',
      department: 'School of Computer and Information Sciences (SCIS)',
    });
    expect(dean.mode).toBe('edit');
    expect(dean.scopeType).toBe('department');

    for (const subtype of ['ict_head', 'ict_tech_head', 'ict_supervisor', 'lab_custodian', 'janitorial', 'accountant']) {
      expect(ROSTER_UNIT_SUBTYPES).toContain(subtype);
      const unitAccess = getRosterAccess({
        role: 'staff',
        subtype,
        department: 'ICT Tech Services',
      });
      expect(unitAccess.mode).toBe('edit');
      expect(unitAccess.scopeType).toBe('unit');
    }

    const victorScope = getUserManagementScope({ role: 'staff', subtype: 'ict_tech_head' });
    expect(victorScope.canManage).toBe(true);
    expect(victorScope.allowedSubtypes).toContain('ict_technician');
    expect(victorScope.allowedSubtypes).toContain('lab_custodian');
  });

  it('restricts GBMO, VPAA, and OSA Director to VIEW-ONLY access across all rosters', () => {
    for (const viewer of [
      { role: 'admin', subtype: 'gbmo' },
      { role: 'admin', subtype: 'vp_administration' },
      { role: 'faculty', subtype: 'sac', department: 'Office of Student Affairs' },
    ]) {
      const access = getRosterAccess(viewer);
      expect(access.mode).toBe('view');
      expect(access.scopeType).toBe('all');
    }
  });

  it('denies roster access for students, guests, and endorsed temporary delegates', () => {
    expect(getRosterAccess({ role: 'student' }).mode).toBe('none');
    expect(getRosterAccess({ role: 'guest' }).mode).toBe('none');
    expect(
      getRosterAccess({ role: 'faculty', subtype: 'advisor', isEndorsed: true }).mode,
    ).toBe('none');
  });

  it('validates roster member input via parseMemberInput', () => {
    expect(parseMemberInput({ fullName: '', position: 'Janitor' }).error).toBeDefined();
    expect(parseMemberInput({ fullName: 'Juan', position: '' }).error).toBeDefined();
    expect(
      parseMemberInput({ fullName: 'Juan', position: 'Janitor', email: 'not-an-email' }).error,
    ).toBeDefined();
    const ok = parseMemberInput({
      fullName: '  Juan Dela Cruz  ',
      position: '  President ',
      email: 'juan@unc.edu.ph',
      idNumber: '24-001',
    });
    expect(ok.error).toBeUndefined();
    expect(ok.data).toMatchObject({
      fullName: 'Juan Dela Cruz',
      position: 'President',
      email: 'juan@unc.edu.ph',
      idNumber: '24-001',
    });
  });
});

describe('Interviewed Stakeholder Directory Coverage', () => {
  it('includes all 9 newly recorded UNC personnel & unit roles across renames and additions', () => {
    const allNames: string[] = [
      ...STAFF_RENAMES.map((r: { name: string }) => r.name),
      ...STAFF_ACCOUNTS.map((s: { name: string }) => s.name),
    ];
    for (const expected of [
      'Irvin Villanueva',
      'Herbert Odiamar',
      'Romelo Corre',
      'Geo-Nell E. Rivera',
      'Raymart Tejero Santiago',
      'Victor Sabroso',
      'Sandee Flores',
      'Cassiopeia Obelidor',
    ]) {
      expect(allNames).toContain(expected);
    }
  });
});
