import { describe, it, expect } from 'vitest';
import { getRoleLabel } from '../lib/roleLabels';

describe('getRoleLabel', () => {
  const cases: [any, string][] = [
    [{ role: 'staff', subtype: 'ict_head' }, 'ICT OFFICE HEAD'],
    [{ role: 'staff', subtype: 'safety_officer' }, 'SAFETY / SECURITY OFFICER'],
    [{ role: 'staff', subtype: 'venue_coordinator' }, 'VENUE COORDINATOR'],
    [{ role: 'staff', subtype: 'accountant' }, 'UNIVERSITY ACCOUNTANT'],
    [{ role: 'staff', subtype: 'sports_development_office' }, 'SPORTS DEVELOPMENT OFFICE'],
    [{ role: 'staff', subtype: 'janitorial' }, 'JANITORIAL HEAD'],
    [{ role: 'staff', subtype: 'security' }, 'SECURITY HEAD'],
    [{ role: 'staff', subtype: 'electrician' }, 'ELECTRICIAN / MAINTENANCE HEAD'],
    [{ role: 'staff', subtype: 'ict_technician' }, 'ICT TECHNICIAN'],
    [{ role: 'admin', subtype: 'gbmo' }, 'GBMO SUPERINTENDENT'],
    [{ role: 'admin', subtype: 'vp_administration' }, 'VPAA - VP FOR ADMIN & AUXILIARY SERVICES'],
    [{ role: 'faculty', subtype: 'advisor' }, 'ORGANIZATION ADVISER'],
    [{ role: 'faculty', subtype: 'dean' }, 'DEAN / DEPARTMENT HEAD'],
    [{ role: 'student' }, 'STUDENT'],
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
