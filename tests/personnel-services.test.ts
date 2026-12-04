import { describe, expect, it } from 'vitest';
import {
  formatPersonnelRoleLabel,
  isCoreProtectedPersonnelRole,
  mergePersonnelServices,
  slugifyPersonnelRole,
} from '../lib/personnelServiceUtils';

describe('personnelServiceUtils', () => {
  it('identifies protected core roles vs archivable/custom roles', () => {
    expect(isCoreProtectedPersonnelRole('janitorial')).toBe(true);
    expect(isCoreProtectedPersonnelRole('security')).toBe(true);
    expect(isCoreProtectedPersonnelRole('electrician')).toBe(true);
    expect(isCoreProtectedPersonnelRole('sound_operator')).toBe(true);
    expect(isCoreProtectedPersonnelRole('generator_operator')).toBe(true);
    expect(isCoreProtectedPersonnelRole('ict_technician')).toBe(true);

    expect(isCoreProtectedPersonnelRole('operator')).toBe(false);
    expect(isCoreProtectedPersonnelRole('technical')).toBe(false);
    expect(isCoreProtectedPersonnelRole('stage_crew')).toBe(false);
  });

  it('slugifies custom names and formats readable labels', () => {
    expect(slugifyPersonnelRole('First Aid / Nurse')).toBe('first_aid_nurse');
    expect(slugifyPersonnelRole('  Stage Crew  ')).toBe('stage_crew');
    expect(formatPersonnelRoleLabel('stage_crew')).toBe('Stage Crew');
    expect(formatPersonnelRoleLabel('first_aid_nurse', 'First Aid / Nurse')).toBe('First Aid / Nurse');
  });

  it('merges custom services, protects core roles from archiving, and hides archived services from active lists', () => {
    const dbRows = [
      { role: 'janitorial', available: 26, note: '26 janitors', isArchived: true }, // core: must remain active
      { role: 'operator', available: 0, note: '', isArchived: true }, // non-core built-in: archived
      { role: 'stage_crew', label: 'Stage Crew', available: 5, note: 'Event setup team', isArchived: false },
      { role: 'traffic_marshall', label: 'Traffic Marshall', available: 2, note: '', isArchived: true },
    ];

    const active = mergePersonnelServices(dbRows, { includeArchived: false });
    expect(active.find((s) => s.role === 'janitorial')?.isArchived).toBe(false);
    expect(active.find((s) => s.role === 'janitorial')?.available).toBe(26);
    expect(active.find((s) => s.role === 'operator')).toBeUndefined();
    expect(active.find((s) => s.role === 'stage_crew')).toMatchObject({
      label: 'Stage Crew',
      available: 5,
      isCustom: true,
      isProtected: false,
      isArchived: false,
    });
    expect(active.find((s) => s.role === 'traffic_marshall')).toBeUndefined();

    const all = mergePersonnelServices(dbRows, { includeArchived: true });
    expect(all.find((s) => s.role === 'operator')?.isArchived).toBe(true);
    expect(all.find((s) => s.role === 'traffic_marshall')?.isArchived).toBe(true);
  });
});
