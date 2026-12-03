// Accredited UNC student organizations (OSA 2026-2027 Directory) & scoped account-management helpers.
// Data lives in lib/accreditedOrgsData.js (generated from the OSA Excel directory so server scripts can share it).

import {
  ACCREDITED_ORGANIZATIONS_DATA,
  OSA_ADVISER_FALLBACK,
  type AccreditedOrgRecord,
} from "./accreditedOrgsData.js";

export {
  canManageOrgDirectory,
  canStudentRequestAsDepartment,
  getUserConnectedOrganizations,
  isInstitutionalOrgAccount,
  mergeAccreditedDirectory,
  normalizeDepartmentKey,
  resolveOrganizationAdviser,
  resolveStudentBookingIdentity,
  type ConnectedOrganization,
  type ResolvedOrgAdviser,
  type StudentBookingIdentityResult,
} from "./sponsorRoutingUtils.js";

export interface AccreditedOrg extends AccreditedOrgRecord {
  /** Adviser used for Stage 1 routing. Falls back to the OSA Director when the directory lists none. */
  adviserName: string;
  adviserEmail: string;
}

export const ACCREDITED_ORGANIZATIONS: AccreditedOrg[] = ACCREDITED_ORGANIZATIONS_DATA.map((o) => ({
  ...o,
  adviserName: o.adviserListed ? o.adviserName : `${OSA_ADVISER_FALLBACK.name} (OSA - no adviser listed)`,
  adviserEmail: o.adviserListed ? o.adviserEmail : OSA_ADVISER_FALLBACK.email,
}));

export const ORG_CATEGORIES = [
  "Academic",
  "Non-Academic",
  "Fraternity / Sorority",
  "Student Government & Councils",
  "School Publication",
] as const;
export const OFFICER_POSITIONS = [
  "President",
  "Vice President",
  "Secretary",
  "Treasurer",
  "Auditor",
  "PRO / Authorized Officer",
  "Project Head / Logistics Officer / Committee Member",
];

export interface UserScopeInfo {
  canManage: boolean;
  mode: "global" | "department_students" | "org_students" | "unit_staff" | "none";
  title: string;
  description: string;
  allowedSubtypes: string[];
}

const UNIT_HEAD_SUBTYPES: Record<string, string[]> = {
  ict_head: ["ict_technician", "ict_tech_head", "ict_supervisor", "lab_custodian", "ict_head"],
  // Head of ICT Tech Services (Victor Sabroso) - delegated equipment handler under the ICT Director.
  // Pending confirmation from the Monday interview.
  ict_tech_head: ["ict_technician", "lab_custodian"],
  ict_supervisor: ["ict_technician", "lab_custodian"],
  lab_custodian: ["lab_custodian"],
  accountant: ["accounting_staff", "accountant"],
  safety_officer: ["security", "safety_officer"],
  sports_development_office: ["sports_development_office"],
  janitorial: ["janitorial"],
  security: ["security"],
  electrician: ["electrician", "generator_operator"],
  technical: ["technical", "sound_operator", "operator"],
  head_of_staff: [
    "janitorial",
    "security",
    "electrician",
    "operator",
    "sound_operator",
    "generator_operator",
    "ict_technician",
    "technical",
  ],
};

export function getUserManagementScope(user: {
  role?: string;
  subtype?: string | null;
  department?: string | null;
  organizations?: string | null;
}): UserScopeInfo {
  const role = (user.role || "").toLowerCase();
  const sub = (user.subtype || "").toLowerCase();

  if (role === "admin") {
    if (sub === "global_admin") {
      return {
        canManage: true,
        mode: "global",
        title: "Global Administrator & Super-User Governance",
        description:
          "Full unrestricted control over all accounts, super-user assignments, status lifecycles, policies, and activity logs.",
        allowedSubtypes: [],
      };
    }
    return {
      canManage: true,
      mode: "global",
      title: "Global Account Management",
      description: "Manage all university, office head, staff, student, and guest accounts.",
      allowedSubtypes: [],
    };
  }

  if (role === "faculty") {
    if (sub === "advisor") {
      return {
        canManage: true,
        mode: "org_students",
        title: "Student Organization Member Management",
        description: `Verify and manage @unc.edu.ph student officers under your organization / department (${user.department || "Assigned Org"}).`,
        allowedSubtypes: [
          "1st_year",
          "2nd_year",
          "3rd_year",
          "4th_year",
          "5th_year",
          "college",
          "11-12th_grade",
          "7-10th_grade",
        ],
      };
    }
    if (["dean", "coordinator", "sac"].includes(sub)) {
      return {
        canManage: true,
        mode: "department_students",
        title:
          sub === "sac"
            ? "OSA Accredited Org Student Management"
            : "Department Student Org Management",
        description:
          sub === "sac"
            ? "Verify and manage @unc.edu.ph student organization officer accounts across UNC."
            : `Verify and manage @unc.edu.ph student organization accounts under ${user.department || "your department"}.`,
        allowedSubtypes: [
          "1st_year",
          "2nd_year",
          "3rd_year",
          "4th_year",
          "5th_year",
          "college",
          "11-12th_grade",
          "7-10th_grade",
        ],
      };
    }
  }

  if (role === "staff" && UNIT_HEAD_SUBTYPES[sub]) {
    return {
      canManage: true,
      mode: "unit_staff",
      title: "Unit Staff Account Management",
      description: `Manage staff and technician accounts assigned under your unit (${sub.replace(/_/g, " ").toUpperCase()}).`,
      allowedSubtypes: UNIT_HEAD_SUBTYPES[sub],
    };
  }

  return {
    canManage: false,
    mode: "none",
    title: "Account Management",
    description: "",
    allowedSubtypes: [],
  };
}

export function canManageUsers(user: {
  role?: string;
  subtype?: string | null;
}): boolean {
  return getUserManagementScope(user).canManage;
}

