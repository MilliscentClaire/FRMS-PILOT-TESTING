import { describe, expect, it } from 'vitest';
import {
  SAFE_USER_SELECT,
  canCreatePrivilegedUser,
  canManageBlockedDates,
  canManagePaymentsAsStaff,
  canManageResourceRecord,
  canManageResources,
  canUserActOnWorkflowStage,
  sanitizeUser,
} from '../lib/rbacUtils';

describe('rbacUtils — Security & Stage-Role Matrix', () => {
  it('excludes passwordHash and temporaryCode from SAFE_USER_SELECT and sanitizeUser', () => {
    expect((SAFE_USER_SELECT as Record<string, unknown>).passwordHash).toBeUndefined();
    expect((SAFE_USER_SELECT as Record<string, unknown>).temporaryCode).toBeUndefined();

    const cleaned = sanitizeUser({
      id: 'u1',
      name: 'Juan Dela Cruz',
      email: 'student@unc.edu.ph',
      passwordHash: '$2a$10$secret',
      temporaryCode: 'AB12CD',
    });
    expect(cleaned.passwordHash).toBeUndefined();
    expect(cleaned.temporaryCode).toBeUndefined();
    expect(cleaned.email).toBe('student@unc.edu.ph');
  });

  it('enforces the stage-role approval matrix across roles and endorsed delegates', () => {
    const student = { id: 's1', email: 'student@unc.edu.ph', role: 'student', subtype: 'college' };
    const ictTech = { id: 'it1', email: 'ict.tech@unc.edu.ph', role: 'staff', subtype: 'ict_tech_head', department: 'ICT Technical Services' };
    const ictHead = { id: 'ih1', email: 'ict.head@unc.edu.ph', role: 'staff', subtype: 'ict_head', department: 'Information and Communications Technology Office' };
    const safety = { id: 'sf1', email: 'safety@unc.edu.ph', role: 'staff', subtype: 'safety_officer' };
    const vpAdmin = { id: 'vp1', email: 'vp@unc.edu.ph', role: 'admin', subtype: 'vp_admin' };
    const gbmo = { id: 'gb1', email: 'admin.gbmo@unc.edu.ph', role: 'admin', subtype: 'gbmo' };
    const globalAdmin = { id: 'ga1', email: 'global@unc.edu.ph', role: 'admin', subtype: 'global_admin', isSuperUser: true };

    // Students cannot approve operational stages
    expect(canUserActOnWorkflowStage(student, { roleType: 'safety-officer' }).allowed).toBe(false);
    expect(canUserActOnWorkflowStage(student, { roleType: 'resource-ict' }).allowed).toBe(false);
    expect(canUserActOnWorkflowStage(student, { roleType: 'final-admin' }).allowed).toBe(false);
    expect(canUserActOnWorkflowStage(student, { roleType: 'vp-admin' }).allowed).toBe(false);

    // Students CAN submit receipts for their own reservation
    expect(canUserActOnWorkflowStage(student, { roleType: 'client-receipt-submission' }, { userId: 's1' }).allowed).toBe(true);
    expect(canUserActOnWorkflowStage(student, { roleType: 'client-receipt-submission' }, { userId: 'other' }).allowed).toBe(false);

    // ICT Technical Services vs ICT Head separation
    expect(canUserActOnWorkflowStage(ictTech, { roleType: 'resource-ict' }).allowed).toBe(true);
    expect(canUserActOnWorkflowStage(ictHead, { roleType: 'resource-ict' }).allowed).toBe(false);
    expect(canUserActOnWorkflowStage(ictHead, { roleType: 'ict-director' }).allowed).toBe(true);
    expect(canUserActOnWorkflowStage(ictTech, { roleType: 'safety-officer' }).allowed).toBe(false);

    // Safety Officer scoped to safety stage
    expect(canUserActOnWorkflowStage(safety, { roleType: 'safety-officer' }).allowed).toBe(true);
    expect(canUserActOnWorkflowStage(safety, { roleType: 'venue-coordinator' }).allowed).toBe(false);

    // GBMO vs VPAA vs Global Admin
    expect(canUserActOnWorkflowStage(gbmo, { roleType: 'final-admin' }).allowed).toBe(true);
    expect(canUserActOnWorkflowStage(gbmo, { roleType: 'vp-admin' }).allowed).toBe(false);
    expect(canUserActOnWorkflowStage(vpAdmin, { roleType: 'vp-admin' }).allowed).toBe(true);
    expect(canUserActOnWorkflowStage(globalAdmin, { roleType: 'vp-admin' }).allowed).toBe(true);

    // Endorsed temporary approver inherits delegator's stage authority
    const endorsedSafetyDelegate = {
      id: 'd1',
      email: 'delegate@unc.edu.ph',
      role: 'staff',
      subtype: 'technical',
      isEndorsed: true,
      endorsedByRole: 'staff',
      endorsedBySubtype: 'safety_officer',
      endorsedByDepartment: 'Safety Office',
    };
    expect(canUserActOnWorkflowStage(endorsedSafetyDelegate, { roleType: 'safety-officer' }).allowed).toBe(true);
    expect(canUserActOnWorkflowStage(endorsedSafetyDelegate, { roleType: 'vp-admin' }).allowed).toBe(false);
  });

  it('scopes resource, blocked-date, payment, and user-creation permissions by role', () => {
    const student = { role: 'student', subtype: 'college' };
    const ictTech = { role: 'staff', subtype: 'ict_tech_head' };
    const gbmo = { role: 'admin', subtype: 'gbmo' };
    const property = { role: 'staff', subtype: 'property_office' };
    const accountant = { role: 'staff', subtype: 'accountant' };

    expect(canManageResources(student)).toBe(false);
    expect(canManageBlockedDates(student)).toBe(false);
    expect(canManagePaymentsAsStaff(student)).toBe(false);
    expect(canCreatePrivilegedUser(student)).toBe(false);

    expect(canManageResourceRecord(ictTech, { category: 'ict', managedBy: 'ict' })).toBe(true);
    expect(canManageResourceRecord(ictTech, { category: 'physical', managedBy: 'gbmo' })).toBe(false);

    expect(canManageResourceRecord(gbmo, { category: 'physical', managedBy: 'gbmo' })).toBe(true);
    expect(canManageResourceRecord(gbmo, { category: 'ict', managedBy: 'ict' })).toBe(false);

    expect(canManageResourceRecord(property, { category: 'ict', managedBy: 'ict' })).toBe(true);
    expect(canManageResourceRecord(property, { category: 'physical', managedBy: 'gbmo' })).toBe(true);

    expect(canManagePaymentsAsStaff(accountant)).toBe(true);
    expect(canManageBlockedDates(gbmo)).toBe(true);
  });
});
