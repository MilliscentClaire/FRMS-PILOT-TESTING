export interface RoutableStage {
  id?: string;
  roleType?: string | null;
  status?: string;
  [key: string]: any;
}

export const GBMO_ROLE: string;
export const VPAA_ROLE: string;
export const ACCOUNTANT_INVOICE_ROLE: string;
export const CLIENT_RECEIPT_ROLE: string;
export const ACCOUNTANT_REVALIDATION_ROLE: string;
export const TRACK_B_ROLES: string[];

export function isTrackBRole(roleType?: string | null): boolean;
export function isInitialOperationalRole(roleType?: string | null): boolean;
export function getStageTrack(roleType?: string | null): 'A' | 'B' | 'FINAL';
export function getPrerequisiteStages<T extends RoutableStage>(stage: RoutableStage, allStages: T[]): T[];
export function getInitialStageStatus(roleType: string, allStages?: RoutableStage[]): 'pending' | 'waiting';
export function getUnlockableStages<T extends RoutableStage>(allStages: T[]): T[];
export function isWorkflowComplete(allStages: RoutableStage[]): boolean;
