import { describe, it, expect } from 'vitest';
import { getRequesterDepartment, isSameDepartment, resolveSponsorRouting } from '../lib/departmentUtils';
import { workflowEngine } from '../components/WorkflowEngine';

describe('Sponsoring Organization & Department Routing', () => {
  it('skips the Dean stage and does NOT route to SCIS when an SCIS student requests for a university-wide org', () => {
    const routing = resolveSponsorRouting(
      'Black Box Society',
      'School of Computer and Information Sciences (SCIS)',
    );
    expect(routing.isUniversityWideOrg).toBe(true);
    expect(routing.shouldSkipDeanStage).toBe(true);
    expect(routing.targetDepartment).toBeNull();

    const dept = getRequesterDepartment({
      requestingOrg: 'Black Box Society',
      user: { department: 'School of Computer and Information Sciences (SCIS)' },
    });
    expect(dept).toBe('');
    expect(isSameDepartment('SCIS', dept)).toBe(false);

    const chain = workflowEngine.generateApprovalChain({
      requestingDepartment: 'Black Box Society',
      activityType: 'student',
      facility: 'Social Hall',
    });
    expect(chain.some((s) => s.roleType === 'organization-adviser')).toBe(true);
    expect(chain.some((s) => s.roleType === 'initial-faculty')).toBe(false);
  });

  it('routes to the sponsoring college Dean (SBA), not requester SCIS, for a department-affiliated org', () => {
    const routing = resolveSponsorRouting(
      'Futuro Del Turismo',
      'School of Computer and Information Sciences (SCIS)',
    );
    expect(routing.isUniversityWideOrg).toBe(false);
    expect(routing.shouldSkipDeanStage).toBe(false);
    expect(isSameDepartment('SBA', routing.targetDepartment)).toBe(true);
    expect(isSameDepartment('SCIS', routing.targetDepartment)).toBe(false);

    const dept = getRequesterDepartment({
      requestingOrg: 'Futuro Del Turismo',
      user: { department: 'School of Computer and Information Sciences (SCIS)' },
    });
    expect(isSameDepartment('SBA', dept)).toBe(true);
    expect(isSameDepartment('SCIS', dept)).toBe(false);

    const chain = workflowEngine.generateApprovalChain({
      requestingDepartment: 'Futuro Del Turismo',
      activityType: 'student',
      facility: 'Social Hall',
    });
    expect(chain.some((s) => s.roleType === 'organization-adviser')).toBe(true);
    expect(chain.some((s) => s.roleType === 'initial-faculty')).toBe(true);
  });

  it('routes to the selected target department (CEA), not requester SCIS, when requesting on behalf of another department', () => {
    const dept = getRequesterDepartment({
      requestingOrg: 'College of Engineering and Architecture (CEA)',
      user: { department: 'School of Computer and Information Sciences (SCIS)' },
    });
    expect(isSameDepartment('CEA', dept)).toBe(true);
    expect(isSameDepartment('SCIS', dept)).toBe(false);
  });

  it('falls back to requester department (SCIS) when no other department/org is selected', () => {
    const dept = getRequesterDepartment({
      requestingOrg: '',
      user: { department: 'School of Computer and Information Sciences (SCIS)' },
    });
    expect(isSameDepartment('SCIS', dept)).toBe(true);

    const chain = workflowEngine.generateApprovalChain({
      requestingDepartment: 'School of Computer and Information Sciences (SCIS)',
      activityType: 'student',
      facility: 'Social Hall',
    });
    expect(chain.some((s) => s.roleType === 'initial-faculty')).toBe(true);
  });
});
