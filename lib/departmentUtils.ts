// Canonical department normalization and matching utilities
// Ensures that Department Heads / Deans only see, receive notifications for,
// and approve/reject requests originating from their own sponsoring department.

import { resolveSponsorRouting } from './sponsorRoutingUtils.js';
export { resolveSponsorRouting, findAccreditedOrganization } from './sponsorRoutingUtils.js';

export function normalizeDepartment(dept?: string | null): string {
  if (!dept) return '';
  const raw = dept.trim().toLowerCase();
  if (!raw || raw === 'unassigned' || raw === 'n/a' || raw === 'others') return '';

  // Computer Studies / School of Computer and Information Sciences (SCIS)
  if (
    raw.includes('computer') ||
    raw.includes('information sciences') ||
    raw.includes('information technology') ||
    raw.includes('(scis)') ||
    raw === 'scis' ||
    raw === 'ccs'
  ) {
    return 'scis';
  }

  // College of Engineering and Architecture (CEA)
  if (
    raw.includes('engineering') ||
    raw.includes('architecture') ||
    raw.includes('(cea)') ||
    raw === 'cea'
  ) {
    return 'cea';
  }

  // College of Business and Accountancy / School of Business and Accountancy (SBA)
  if (
    raw.includes('business') ||
    raw.includes('accountancy') ||
    raw.includes('(sba)') ||
    raw === 'sba' ||
    raw === 'cba'
  ) {
    return 'sba';
  }

  // College of Arts and Sciences / School of Social and Natural Sciences (SSNS)
  if (
    raw.includes('arts and sciences') ||
    raw.includes('social and natural sciences') ||
    raw.includes('(ssns)') ||
    raw === 'ssns' ||
    raw === 'cas'
  ) {
    return 'ssns';
  }

  // College of Nursing / School of Nursing and Allied Health Sciences (SNAHS)
  if (
    raw.includes('nursing') ||
    raw.includes('allied health') ||
    raw.includes('(snahs)') ||
    raw === 'snahs'
  ) {
    return 'snahs';
  }

  // College of Criminal Justice Education (CCJE)
  if (
    raw.includes('criminal justice') ||
    raw.includes('(ccje)') ||
    raw === 'ccje'
  ) {
    return 'ccje';
  }

  // College of Education / School of Teacher Education (STED)
  if (
    raw.includes('teacher education') ||
    raw.includes('college of education') ||
    raw.includes('(sted)') ||
    raw === 'sted' ||
    raw === 'education'
  ) {
    return 'sted';
  }

  // School of Law
  if (raw.includes('school of law') || raw === 'law') {
    return 'law';
  }

  // Basic Education levels
  if (raw.includes('elementary')) return 'elementary';
  if (raw.includes('junior high')) return 'jhs';
  if (raw.includes('senior high')) return 'shs';

  // Office of Student Affairs / SAC
  if (
    raw.includes('student affairs') ||
    raw.includes('student council') ||
    raw === 'osa' ||
    raw === 'sac'
  ) {
    return 'osa';
  }

  return raw;
}

export function isSameDepartment(
  approverDept?: string | null,
  requesterDept?: string | null,
): boolean {
  const normApprover = normalizeDepartment(approverDept);
  const normRequester = normalizeDepartment(requesterDept);
  if (!normApprover || !normRequester) return false;
  return normApprover === normRequester;
}

export function getRequesterDepartment(request: any): string {
  const routing = resolveSponsorRouting(
    request?.requestingOrg,
    request?.user?.department || request?.department,
  );
  if (routing.shouldSkipDeanStage) return '';
  return routing.targetDepartment || '';
}
