export const SAFE_USER_SELECT: Record<string, true>;

export function sanitizeUser<T extends Record<string, any> | null | undefined>(user: T): T;
export function isGlobalAdminUser(user: any): boolean;
export function isGbmoAdminUser(user: any): boolean;
export function isVpAdminUser(user: any): boolean;
export function isAccountingStaffUser(user: any): boolean;
export function isPropertyOfficeUser(user: any): boolean;
export function canManageResources(user: any): boolean;
export function canManageResourceRecord(user: any, resource: any): boolean;
export function canManageBlockedDates(user: any): boolean;
export function canManagePaymentsAsStaff(user: any): boolean;
export function canCreatePrivilegedUser(user: any): boolean;

export function resolveEffectiveApproverIdentity(actor: any): {
  role: string;
  subtype: string;
  department: string;
  isEndorsed: boolean;
};

export function canUserActOnWorkflowStage(
  actor: any,
  stage: { roleType?: string | null; stageName?: string | null },
  reservation?: { userId?: string; adviserEmail?: string | null; endorsedAdviserEmail?: string | null } | null
): { allowed: boolean; reason?: string };
