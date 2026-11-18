// Shared approval-routing rules for F.R.M.S.-UNC (used by the server and the UI).
//
// Routing model (revised after the prototype defense):
//
//   TRACK A - Operational clearance
//     [Organization Adviser] [Dean/Dept Head] [Safety/Security Officer] [Venue Coordinator]
//     [Sports Dev. Office] [NSTP / ICT resource approvers]   <- all SIMULTANEOUS
//            |
//            v   (locked until EVERY initial operational stage above is approved)
//     [GBMO Superintendent]
//
//   TRACK B - Accounting & payment (external guests / fundraising only),
//   runs SIMULTANEOUSLY beside Track A, sequential inside:
//     [Accountant: issue invoice] -> [Client: submit OR] -> [Accountant: cross-reference OR]
//
//   CONVERGENCE
//     [VPAA] unlocks only after Track A and Track B are both fully approved.

export const GBMO_ROLE = 'final-admin';
export const VPAA_ROLE = 'vp-admin';
export const ACCOUNTANT_INVOICE_ROLE = 'accountant';
export const CLIENT_RECEIPT_ROLE = 'client-receipt-submission';
export const ACCOUNTANT_REVALIDATION_ROLE = 'accountant-revalidation';

/** Roles that belong to Track B (accounting & payment box). */
export const TRACK_B_ROLES = [
  ACCOUNTANT_INVOICE_ROLE,
  CLIENT_RECEIPT_ROLE,
  ACCOUNTANT_REVALIDATION_ROLE,
];

/** Roles that are NOT part of the simultaneous initial operational group. */
const NON_INITIAL_ROLES = new Set([GBMO_ROLE, VPAA_ROLE, ...TRACK_B_ROLES]);

export function isTrackBRole(roleType) {
  return TRACK_B_ROLES.includes(roleType || '');
}

/** Initial operational approvers (Track A, first tier) - all work simultaneously. */
export function isInitialOperationalRole(roleType) {
  return !NON_INITIAL_ROLES.has(roleType || '');
}

/** Which visual box a stage belongs to: 'A' (operations), 'B' (accounting), or 'FINAL' (VPAA). */
export function getStageTrack(roleType) {
  if (roleType === VPAA_ROLE) return 'FINAL';
  if (isTrackBRole(roleType)) return 'B';
  return 'A';
}

/**
 * Returns the stages that must be approved before `stage` can become pending.
 * Pass the full list of stages of the reservation.
 */
export function getPrerequisiteStages(stage, allStages) {
  const role = stage.roleType || '';
  const others = allStages.filter(
    (s) => s !== stage && (!stage.id || s.id !== stage.id) && s.roleType !== role
  );

  if (role === GBMO_ROLE) {
    // GBMO cannot approve until Security/Safety Officer + Venue Coordinator (and every
    // other initial operational approver) have approved.
    return others.filter((s) => isInitialOperationalRole(s.roleType));
  }
  if (role === ACCOUNTANT_INVOICE_ROLE) return [];
  if (role === CLIENT_RECEIPT_ROLE) {
    return others.filter((s) => s.roleType === ACCOUNTANT_INVOICE_ROLE);
  }
  if (role === ACCOUNTANT_REVALIDATION_ROLE) {
    return others.filter((s) => s.roleType === CLIENT_RECEIPT_ROLE);
  }
  if (role === VPAA_ROLE) {
    // Final convergence: Track A (incl. GBMO) and Track B must be complete.
    return others;
  }
  return [];
}

/** Status a stage should have when the reservation is first created. */
export function getInitialStageStatus(roleType, allStages) {
  const stage = { roleType };
  return getPrerequisiteStages(stage, allStages || []).length === 0 ? 'pending' : 'waiting';
}

/**
 * Given the current stage list, returns the 'waiting' stages that can now become 'pending'.
 * (Also rescues legacy 'waiting' stages that have no prerequisites.)
 */
export function getUnlockableStages(allStages) {
  return allStages.filter((s) => {
    if (s.status !== 'waiting') return false;
    const prereqs = getPrerequisiteStages(s, allStages);
    return prereqs.every((p) => p.status === 'approved');
  });
}

/** True when every stage has been approved. */
export function isWorkflowComplete(allStages) {
  return allStages.length > 0 && allStages.every((s) => s.status === 'approved');
}
