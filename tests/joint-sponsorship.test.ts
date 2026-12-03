import { describe, it, expect } from 'vitest';
import { workflowEngine } from '../components/WorkflowEngine';
import { getInitialStageStatus } from '../lib/workflowRules.js';
import { buildJointContractHtml, getOfficialRentalAmount } from '../lib/jointContractUtils';

describe('Jointly Sponsored Activities & Contract (GBMO Guideline #8)', () => {
  it('adds the parallel Accounting & Contract track before VPAA when isJointSponsored is true', () => {
    const chain = workflowEngine.generateApprovalChain({
      requestingDepartment: 'School of Computer and Information Sciences (SCIS)',
      activityType: 'student',
      facility: 'Social Hall',
      isJointSponsored: true,
    });

    const roles = chain.map((s) => s.roleType);
    expect(roles).toContain('organization-adviser');
    expect(roles).toContain('initial-faculty');
    expect(roles).toContain('final-admin');
    expect(roles).toContain('accountant');
    expect(roles).toContain('client-receipt-submission');
    expect(roles).toContain('accountant-revalidation');
    expect(roles[roles.length - 1]).toBe('vp-admin');

    // Accountant billing starts pending in parallel; receipt, revalidation, and VPAA stay locked
    expect(getInitialStageStatus('accountant', chain)).toBe('pending');
    expect(getInitialStageStatus('client-receipt-submission', chain)).toBe('waiting');
    expect(getInitialStageStatus('accountant-revalidation', chain)).toBe('waiting');
    expect(getInitialStageStatus('vp-admin', chain)).toBe('waiting');
  });

  it('does NOT add the Accounting & Contract track for standard non-joint internal requests', () => {
    const chain = workflowEngine.generateApprovalChain({
      requestingDepartment: 'School of Computer and Information Sciences (SCIS)',
      activityType: 'university',
      facility: 'Social Hall',
      isJointSponsored: false,
    });

    const roles = chain.map((s) => s.roleType);
    expect(roles).not.toContain('accountant');
    expect(roles).not.toContain('client-receipt-submission');
    expect(roles).not.toContain('accountant-revalidation');
  });

  it('builds a printable contract containing facility, date, time, co-sponsor, and official rental amount', () => {
    const reservation = {
      id: 'res-joint-1',
      purpose: 'Bicol Tech Summit',
      requestingOrg: 'School of Computer and Information Sciences (SCIS)',
      facility: { name: 'Sports Palace' },
      user: { name: 'Juan Dela Cruz', department: 'SCIS' },
      timeStart: '2026-12-15T01:00:00.000Z',
      timeEnd: '2026-12-15T09:00:00.000Z',
      payments: [{ amount: 7500, paymentStatus: 'unpaid' }],
      jointSponsorship: {
        isJointSponsored: true,
        partnerName: 'Naga City Youth Council',
      },
    };

    expect(getOfficialRentalAmount(reservation)).toBe(7500);
    const html = buildJointContractHtml(reservation);
    expect(html).toContain('Bicol Tech Summit');
    expect(html).toContain('Naga City Youth Council');
    expect(html).toContain('Sports Palace');
    expect(html).toContain('PHP 7,500.00');
    expect(html).toContain('Rule #8');
  });
});
