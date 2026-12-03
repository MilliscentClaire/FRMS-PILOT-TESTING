import { describe, it, expect } from 'vitest';
import { getRoleLabel } from '../lib/roleLabels';

describe('getRoleLabel', () => {
  const cases: [any, string][] = [
    [{ role: 'staff', subtype: 'ict_head' }, 'ICT DIRECTOR'],
    [{ role: 'staff', subtype: 'ict_tech_head' }, 'HEAD OF ICT TECH SERVICES'],
    [{ role: 'staff', subtype: 'ict_supervisor' }, 'ICT SUPERVISOR (NETWORK & COMMUNICATIONS)'],
    [{ role: 'staff', subtype: 'lab_custodian' }, 'LABORATORY CUSTODIAN'],
    [{ role: 'staff', subtype: 'safety_officer' }, 'SAFETY / SECURITY OFFICER'],
    [{ role: 'staff', subtype: 'venue_coordinator' }, 'VENUE COORDINATOR'],
    [{ role: 'staff', subtype: 'accountant' }, 'CHIEF FINANCIAL OFFICER'],
    [{ role: 'staff', subtype: 'accounting_staff' }, 'ASSISTANT TO THE CFO / ACCOUNTING STAFF'],
    [{ role: 'faculty', subtype: 'sac' }, 'DIRECTOR OF STUDENT AFFAIRS'],
    [{ role: 'staff', subtype: 'sports_development_office' }, 'SPORTS DEVELOPMENT OFFICE'],
    [{ role: 'staff', subtype: 'janitorial' }, 'JANITORIAL HEAD'],
    [{ role: 'staff', subtype: 'security' }, 'SECURITY HEAD'],
    [{ role: 'staff', subtype: 'electrician' }, 'ELECTRICIAN / MAINTENANCE HEAD'],
    [{ role: 'staff', subtype: 'ict_technician' }, 'ICT TECHNICIAN'],
    [{ role: 'admin', subtype: 'gbmo' }, 'GBMO SUPERINTENDENT'],
    [{ role: 'admin', subtype: 'global_admin' }, 'GLOBAL ADMINISTRATOR'],
    [{ role: 'admin', subtype: 'vp_administration' }, 'VPAA - VP FOR ADMIN & AUXILIARY SERVICES'],
    [{ role: 'staff', subtype: 'property_office' }, 'PROPERTY OFFICE CUSTODIAN'],
    [{ role: 'faculty', subtype: 'advisor' }, 'ORGANIZATION ADVISER'],
    [{ role: 'faculty', subtype: 'dean' }, 'DEAN / DEPARTMENT HEAD'],
    [{ role: 'student' }, 'STUDENT'],
    [
      {
        role: 'student',
        email: 'thedemocrat@unc.edu.ph',
        organizations: JSON.stringify(['The Democrat (Editor-in-Chief)']),
      },
      'STUDENT ORGANIZATION',
    ],
    [
      {
        role: 'student',
        email: 'xyrenejen.quinto@unc.edu.ph',
        department: 'College of Engineering and Architecture (CEA)',
      },
      'STUDENT ORGANIZATION',
    ],
    [{ role: 'guest' }, 'EXTERNAL GUEST'],
  ];
  it.each(cases)('%j -> %s', (u, expected) => {
    expect(getRoleLabel(u)).toBe(expected);
  });
  it('has safe fallbacks', () => {
    expect(getRoleLabel({ role: 'staff', subtype: 'foo_bar' })).toBe('FOO BAR STAFF');
    expect(getRoleLabel({ role: 'staff' })).toBe('SUPPORT STAFF');
    expect(getRoleLabel({})).toBe('USER');
  });
});
