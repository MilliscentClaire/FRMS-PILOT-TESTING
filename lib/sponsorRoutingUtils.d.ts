import type { AccreditedOrgRecord } from './accreditedOrgsData.js';

export interface SponsorRoutingResult {
  isUniversityWideOrg: boolean;
  shouldSkipDeanStage: boolean;
  targetDepartment: string | null;
  matchedOrg: AccreditedOrgRecord | null;
}

export interface ResolvedOrgAdviser {
  orgName: string;
  category: string;
  department: string | null;
  adviserName: string;
  adviserEmail: string;
  adviserListed: boolean;
  isOsaFallback: boolean;
  presidentTitle: string | null;
  isAccredited: boolean;
}

export interface ConnectedOrganization {
  name: string;
  category: string;
  department: string | null;
  adviserName: string;
  adviserEmail: string;
  adviserListed: boolean;
  isOsaFallback: boolean;
  presidentTitle: string | null;
  isAccredited: boolean;
}

export type StudentBookingIdentityResult =
  | {
      ok: true;
      mode: 'organization' | 'department';
      requestingOrg: string;
      adviserName: string | null;
      adviserEmail: string | null;
      isOsaFallback: boolean;
      includeOrganizationAdviser: boolean;
      matchedConnectedOrg: ConnectedOrganization | null;
    }
  | {
      ok: false;
      error: string;
    };

export function normalizeDepartmentKey(dept?: string | null): string;
export function canManageOrgDirectory(user?: {
  role?: string | null;
  subtype?: string | null;
  isSuperUser?: boolean;
  isEndorsed?: boolean;
} | null): boolean;
export function mergeAccreditedDirectory(
  overrides?: Partial<AccreditedOrgRecord>[],
): AccreditedOrgRecord[];
export function findAccreditedOrganization(
  orgName?: string | null,
  directory?: AccreditedOrgRecord[],
): AccreditedOrgRecord | null;
export function resolveSponsorRouting(
  requestingOrg?: string | null,
  fallbackUserDepartment?: string | null,
  directory?: AccreditedOrgRecord[],
): SponsorRoutingResult;
export function stripOrgRoleSuffix(rawName?: string | null): string;
export function parseUserOrganizationNames(rawOrganizations?: unknown): string[];
export function resolveOrganizationAdviser(
  orgName?: string | null,
  directory?: AccreditedOrgRecord[],
): ResolvedOrgAdviser | null;
export function getUserConnectedOrganizations(
  user?: {
    email?: string | null;
    department?: string | null;
    organizations?: unknown;
  } | null,
  directory?: AccreditedOrgRecord[],
): ConnectedOrganization[];
export function isInstitutionalOrgAccount(
  connectedOrgs?: ConnectedOrganization[],
): boolean;
export function canStudentRequestAsDepartment(
  user?: {
    department?: string | null;
  } | null,
  connectedOrgs?: ConnectedOrganization[],
): boolean;
export function resolveStudentBookingIdentity(
  user?: {
    role?: string | null;
    email?: string | null;
    department?: string | null;
    organizations?: unknown;
  } | null,
  requestedOrg?: string | null,
  directory?: AccreditedOrgRecord[],
): StudentBookingIdentityResult;
