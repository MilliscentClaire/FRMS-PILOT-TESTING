export type RosterScopeType = 'org' | 'department' | 'unit';

export interface RosterAccess {
  mode: 'edit' | 'view' | 'none';
  scopeType: RosterScopeType | 'all' | null;
  scopeNames: string[];
  title: string;
  description: string;
}

export interface RosterUserLike {
  role?: string | null;
  subtype?: string | null;
  department?: string | null;
  organizations?: string | null;
  isEndorsed?: boolean;
  isSuperUser?: boolean;
}

export const ROSTER_UNIT_SUBTYPES: string[];
export const ROSTER_POSITION_SUGGESTIONS: Record<RosterScopeType, string[]>;
export function parseOrganizationNames(raw?: string | null): string[];
export function getRosterAccess(user?: RosterUserLike | null): RosterAccess;
export function canAccessRoster(user?: RosterUserLike | null): boolean;
