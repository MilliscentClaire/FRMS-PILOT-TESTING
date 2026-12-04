export interface StaffCapacityRow {
  id?: string;
  role: string;
  label?: string | null;
  available: number;
  note?: string | null;
  isArchived?: boolean;
  updatedBy?: string | null;
}

export interface MergedPersonnelService {
  role: string;
  label: string;
  available: number;
  note: string;
  isProtected: boolean;
  isCustom: boolean;
  isArchived: boolean;
}

export const DEFAULT_PERSONNEL_SERVICES: ReadonlyArray<{
  role: string;
  label: string;
  isProtected: boolean;
}>;

export const CORE_PROTECTED_PERSONNEL_ROLES: ReadonlySet<string>;

export function isCoreProtectedPersonnelRole(role: string): boolean;
export function slugifyPersonnelRole(name: string): string;
export function formatPersonnelRoleLabel(role: string, explicitLabel?: string | null): string;
export function mergePersonnelServices(
  dbRows?: StaffCapacityRow[],
  options?: { includeArchived?: boolean }
): MergedPersonnelService[];
