/**
 * Shared RBAC, Safe User Projection, and Workflow Stage-Role Matrix.
 * Used by server/index.js, server/features/collaboration.js, and unit tests.
 */

export const SAFE_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  subtype: true,
  department: true,
  idNumber: true,
  organizations: true,
  isVerified: true,
  status: true,
  deactivatedAt: true,
  isSuperUser: true,
  endorsedByFacultyId: true,
  endorsedByName: true,
  endorsedByEmail: true,
  endorsedByRole: true,
  endorsedBySubtype: true,
  endorsedByDepartment: true,
  endorsedTargetEmail: true,
  createdAt: true,
  updatedAt: true,
};

/**
 * Strip sensitive credentials (passwordHash, temporaryCode) from a user object.
 */
export function sanitizeUser(user) {
  if (!user || typeof user !== 'object') return user;
  const { passwordHash: _ph, temporaryCode: _tc, ...safe } = user;
  return safe;
}

export function isGlobalAdminUser(user) {
  if (!user) return false;
  const role = String(user.role || '').toLowerCase();
  const sub = String(user.subtype || '').toLowerCase();
  return (role === 'admin' && sub === 'global_admin') || user.isSuperUser === true;
}

export function isGbmoAdminUser(user) {
  if (!user) return false;
  if (isGlobalAdminUser(user)) return true;
  const role = String(user.role || '').toLowerCase();
  const sub = String(user.subtype || '').toLowerCase();
  return role === 'admin' && (sub === 'gbmo' || sub === '');
}

export function isVpAdminUser(user) {
  if (!user) return false;
  if (isGlobalAdminUser(user)) return true;
  const role = String(user.role || '').toLowerCase();
  const sub = String(user.subtype || '').toLowerCase();
  return role === 'admin' && (sub === 'vp_admin' || sub === 'vpaa');
}

export function isAccountingStaffUser(user) {
  if (!user) return false;
  const role = String(user.role || '').toLowerCase();
  const sub = String(user.subtype || '').toLowerCase();
  return role === 'staff' && (sub === 'accountant' || sub === 'accounting_staff');
}

export function isPropertyOfficeUser(user) {
  if (!user) return false;
  const role = String(user.role || '').toLowerCase();
  const sub = String(user.subtype || '').toLowerCase();
  return role === 'staff' && sub === 'property_office';
}

export function canManageResources(user) {
  if (!user) return false;
  if (String(user.role || '').toLowerCase() === 'admin') return true;
  const role = String(user.role || '').toLowerCase();
  const sub = String(user.subtype || '').toLowerCase();
  return (
    role === 'staff' &&
    ['ict_head', 'ict_tech_head', 'ict_supervisor', 'lab_custodian', 'property_office', 'technical'].includes(sub)
  );
}

export function canManageResourceRecord(user, resource) {
  if (!user || !canManageResources(user)) return false;
  if (isGlobalAdminUser(user) || isPropertyOfficeUser(user)) return true;

  const isIctItem =
    String(resource?.category || '').toLowerCase() === 'ict' ||
    String(resource?.managedBy || '').toLowerCase() === 'ict';

  const role = String(user.role || '').toLowerCase();
  const sub = String(user.subtype || '').toLowerCase();

  if (role === 'staff' && ['ict_head', 'ict_tech_head', 'ict_supervisor', 'lab_custodian', 'technical'].includes(sub)) {
    return isIctItem;
  }
  if (isGbmoAdminUser(user)) {
    return !isIctItem;
  }
  return false;
}

export function canManageBlockedDates(user) {
  if (!user) return false;
  return String(user.role || '').toLowerCase() === 'admin' || isGlobalAdminUser(user);
}

export function canManagePaymentsAsStaff(user) {
  if (!user) return false;
  return String(user.role || '').toLowerCase() === 'admin' || isAccountingStaffUser(user);
}

export function canCreatePrivilegedUser(user) {
  if (!user) return false;
  const role = String(user.role || '').toLowerCase();
  const sub = String(user.subtype || '').toLowerCase();
  if (role === 'admin' || isGlobalAdminUser(user)) return true;
  if (role === 'faculty') return true;
  if (
    role === 'staff' &&
    [
      'ict_head',
      'ict_tech_head',
      'ict_supervisor',
      'safety_officer',
      'accountant',
      'sports_development_office',
      'property_office',
      'venue_coordinator',
    ].includes(sub)
  ) {
    return true;
  }
  return false;
}

/**
 * Resolve effective approver identity (supporting both direct approvers
 * and temporary endorsed delegates via Endorsement Codes).
 */
export function resolveEffectiveApproverIdentity(actor) {
  if (!actor) {
    return { role: '', subtype: '', department: '', isEndorsed: false };
  }
  const isEndorsed = Boolean(actor.isEndorsed && actor.endorsedByRole);
  return {
    role: String((isEndorsed ? actor.endorsedByRole : actor.role) || '').toLowerCase(),
    subtype: String((isEndorsed ? actor.endorsedBySubtype : actor.subtype) || '').toLowerCase(),
    department: String((isEndorsed ? actor.endorsedByDepartment : actor.department) || '').toLowerCase(),
    isEndorsed,
  };
}

/**
 * Strict Stage-Role Authorization Matrix for POST /api/approve.
 * Returns { allowed: boolean, reason?: string }.
 */
export function canUserActOnWorkflowStage(actor, stage, reservation = null) {
  if (!actor) {
    return { allowed: false, reason: 'Authenticated user is required.' };
  }
  if (isGlobalAdminUser(actor)) {
    return { allowed: true };
  }

  const eff = resolveEffectiveApproverIdentity(actor);
  const roleType = String(stage?.roleType || '').trim().toLowerCase();
  const stageNameLower = String(stage?.stageName || '').trim().toLowerCase();

  // Students and external guests can never approve operational workflow stages
  // (only client-receipt-submission for their own reservation)
  if (['student', 'guest'].includes(eff.role) && roleType !== 'client-receipt-submission') {
    return {
      allowed: false,
      reason: 'Students and external guests are not authorized to approve workflow stages.',
    };
  }

  // 1. Organization Adviser stage
  if (roleType === 'organization-adviser' || stageNameLower.includes('organization adviser')) {
    if (isGbmoAdminUser(actor)) return { allowed: true };
    const actorEmail = String(actor.email || '').trim().toLowerCase();
    const assignedEmail = String(reservation?.adviserEmail || '').trim().toLowerCase();
    const endorsedEmail = String(reservation?.endorsedAdviserEmail || '').trim().toLowerCase();
    if (
      (assignedEmail && actorEmail === assignedEmail) ||
      (endorsedEmail && actorEmail === endorsedEmail) ||
      (eff.role === 'faculty' && eff.subtype === 'advisor')
    ) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: 'Only the assigned Organization Adviser (or GBMO admin) may act on this stage.',
    };
  }

  // 2. College Dean / Department Head stage
  if (roleType === 'initial-faculty' || stageNameLower.includes('dean') || stageNameLower.includes('department head')) {
    if (isGbmoAdminUser(actor)) return { allowed: true };
    if (eff.role === 'faculty' && eff.subtype !== 'advisor') {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: 'Only a Dean or Department Head may act on this stage.',
    };
  }

  // 3. SAC / OSA stage
  if (roleType === 'sac' || roleType === 'osa' || stageNameLower.includes('student activities coordinator')) {
    if (isGbmoAdminUser(actor)) return { allowed: true };
    if (
      (eff.role === 'faculty' && ['sac', 'osa', 'coordinator'].includes(eff.subtype)) ||
      eff.department.includes('student affairs') ||
      eff.department.includes('osa')
    ) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: 'Only the Student Activities Coordinator / OSA may act on this stage.',
    };
  }

  // 4. Safety Officer stage
  if (roleType === 'safety-officer' || stageNameLower.includes('safety')) {
    if (isGbmoAdminUser(actor)) return { allowed: true };
    if (eff.role === 'staff' && eff.subtype === 'safety_officer') return { allowed: true };
    return { allowed: false, reason: 'Only the Safety Officer may act on this stage.' };
  }

  // 5. Venue Coordinator (GBMO Staff) stage
  if (roleType === 'venue-coordinator' || stageNameLower.includes('venue coordinator')) {
    if (isGbmoAdminUser(actor)) return { allowed: true };
    if (eff.role === 'staff' && eff.subtype === 'venue_coordinator') return { allowed: true };
    return { allowed: false, reason: 'Only the Venue Coordinator (GBMO Staff) may act on this stage.' };
  }

  // 6. Sports Development Office stage
  if (roleType === 'sports-development-office' || stageNameLower.includes('sports development')) {
    if (isGbmoAdminUser(actor)) return { allowed: true };
    if (eff.role === 'staff' && eff.subtype === 'sports_development_office') return { allowed: true };
    return { allowed: false, reason: 'Only the Sports Development Office may act on this stage.' };
  }

  // 7. ICT Technical Services (ICT Resource Approval) stage
  if (roleType === 'resource-ict' || stageNameLower.includes('ict technical services')) {
    if (isGbmoAdminUser(actor)) return { allowed: true };
    if (
      (eff.role === 'staff' && ['ict_tech_head', 'ict_supervisor'].includes(eff.subtype)) ||
      eff.department.includes('ict tech') ||
      eff.department.includes('ict services')
    ) {
      return { allowed: true };
    }
    return { allowed: false, reason: 'Only ICT Technical Services may act on ICT Resource Approval stages.' };
  }

  // 8. ICT Head / Director (Computer Lab Approval) stage
  if (roleType === 'ict-director' || stageNameLower.includes('ict head') || stageNameLower.includes('ict director')) {
    if (isGbmoAdminUser(actor)) return { allowed: true };
    if (
      (eff.role === 'staff' && ['ict_head', 'ict_tech_head', 'ict_supervisor'].includes(eff.subtype)) ||
      eff.department.includes('information and communications technology')
    ) {
      return { allowed: true };
    }
    return { allowed: false, reason: 'Only the ICT Head / ICT Director may act on this stage.' };
  }

  // 9. Lab Custodian stage
  if (roleType === 'lab-custodian' || stageNameLower.includes('lab custodian')) {
    if (isGbmoAdminUser(actor)) return { allowed: true };
    if (eff.role === 'staff' && ['lab_custodian', 'ict_head', 'ict_tech_head'].includes(eff.subtype)) {
      return { allowed: true };
    }
    return { allowed: false, reason: 'Only the Laboratory Custodian or ICT Head may act on this stage.' };
  }

  // 10. NSTP Coordinator (LED Wall) stage
  if (roleType === 'nstp-coordinator' || roleType === 'resource-nstp' || stageNameLower.includes('nstp')) {
    if (isGbmoAdminUser(actor)) return { allowed: true };
    if (eff.department.includes('nstp') || eff.subtype === 'nstp_coordinator') {
      return { allowed: true };
    }
    return { allowed: false, reason: 'Only the NSTP Coordinator may act on this stage.' };
  }

  // 11. Mechanical Engineer (Standby Generator) stage
  if (roleType === 'mechanical-engineer' || stageNameLower.includes('mechanical engineer')) {
    if (isGbmoAdminUser(actor)) return { allowed: true };
    if (eff.role === 'staff' && eff.subtype === 'mechanical_engineer') return { allowed: true };
    return { allowed: false, reason: 'Only the Mechanical Engineer may act on this stage.' };
  }

  // 12. Accountant / Accounting Revalidation stage
  if (
    roleType === 'accountant' ||
    roleType === 'accountant-revalidation' ||
    stageNameLower.includes('accountant') ||
    stageNameLower.includes('accounting')
  ) {
    if (isGbmoAdminUser(actor)) return { allowed: true };
    if (eff.role === 'staff' && ['accountant', 'accounting_staff'].includes(eff.subtype)) {
      return { allowed: true };
    }
    return { allowed: false, reason: 'Only Accounting / CFO staff may act on this stage.' };
  }

  // 13. Client Receipt Submission stage
  if (roleType === 'client-receipt-submission') {
    if (isGbmoAdminUser(actor) || isAccountingStaffUser(actor)) return { allowed: true };
    if (reservation && String(actor.id) === String(reservation.userId)) return { allowed: true };
    return { allowed: false, reason: 'Only the requester or Accounting may act on receipt submission.' };
  }

  // 14. GBMO Superintendent (Final Admin Clearance)
  if (roleType === 'final-admin' || roleType === 'final-admin-final') {
    if (eff.role === 'admin' && ['gbmo', 'global_admin', ''].includes(eff.subtype)) {
      return { allowed: true };
    }
    return { allowed: false, reason: 'Only the GBMO Superintendent or Global Admin may act on this stage.' };
  }

  // 15. VP for Administration & Auxiliary Services (Final Approval)
  if (roleType === 'vp-admin' || roleType === 'vpaa') {
    if (eff.role === 'admin' && ['vp_admin', 'vpaa', 'global_admin'].includes(eff.subtype)) {
      return { allowed: true };
    }
    return { allowed: false, reason: 'Only the VP for Administration & Auxiliary Services (VPAA) may act on this stage.' };
  }

  // Fallback for any other non-student operational stage
  if (eff.role === 'admin' || eff.role === 'faculty' || eff.role === 'staff') {
    return { allowed: true };
  }
  return { allowed: false, reason: 'You are not authorized to act on this workflow stage.' };
}
