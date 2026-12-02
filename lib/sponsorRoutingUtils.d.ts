import type { AccreditedOrgRecord } from './accreditedOrgsData.js';

export interface SponsorRoutingResult {
  isUniversityWideOrg: boolean;
  shouldSkipDeanStage: boolean;
  targetDepartment: string | null;
  matchedOrg: AccreditedOrgRecord | null;
}

export function normalizeDepartmentKey(dept?: string | null): string;
export function findAccreditedOrganization(orgName?: string | null): AccreditedOrgRecord | null;
export function resolveSponsorRouting(
  requestingOrg?: string | null,
  fallbackUserDepartment?: string | null,
): SponsorRoutingResult;
