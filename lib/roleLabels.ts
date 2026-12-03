import { getUserConnectedOrganizations } from "./sponsorRoutingUtils.js";

export interface RoleLabelUser {
  role?: string;
  subtype?: string | null;
  department?: string | null;
  email?: string | null;
  organizations?: string | null;
}

const STAFF_LABELS: Record<string, string> = {
  ict_head: "ICT DIRECTOR",
  ict_tech_head: "HEAD OF ICT TECH SERVICES",
  ict_supervisor: "ICT SUPERVISOR (NETWORK & COMMUNICATIONS)",
  lab_custodian: "LABORATORY CUSTODIAN",
  safety_officer: "SAFETY / SECURITY OFFICER",
  venue_coordinator: "VENUE COORDINATOR",
  accountant: "CHIEF FINANCIAL OFFICER",
  accounting_staff: "ASSISTANT TO THE CFO / ACCOUNTING STAFF",
  sports_development_office: "SPORTS DEVELOPMENT OFFICE",
  janitorial: "JANITORIAL HEAD",
  security: "SECURITY HEAD",
  electrician: "ELECTRICIAN / MAINTENANCE HEAD",
  ict_technician: "ICT TECHNICIAN",
  operator: "GENERAL OPERATOR",
  sound_operator: "SOUND SYSTEM OPERATOR",
  generator_operator: "GENERATOR SET OPERATOR",
  technical: "TECHNICAL SERVICES HEAD",
  head_of_staff: "HEAD / SUPERVISOR OF STAFF",
  property_office: "PROPERTY OFFICE CUSTODIAN",
  mechanical_engineer: "MECHANICAL ENGINEER (GENERATOR SIGNATORY)",
  osa_staff: "OSA ADMINISTRATIVE STAFF",
};

const ADMIN_LABELS: Record<string, string> = {
  global_admin: "GLOBAL ADMINISTRATOR",
  gbmo: "GBMO SUPERINTENDENT",
  vp_administration: "VPAA - VP FOR ADMIN & AUXILIARY SERVICES",
};

const clean = (s?: string | null) => (s || "").trim().toLowerCase();

function humanize(s: string): string {
  return s.replace(/[_-]+/g, " ").trim().toUpperCase();
}

/** Returns a specific, uppercase account-role label (never just "STAFF" when a subtype exists). */
export function getRoleLabel(user?: RoleLabelUser | null): string {
  const role = clean(user?.role);
  const subtype = clean(user?.subtype);
  switch (role) {
    case "staff":
      if (subtype && STAFF_LABELS[subtype]) return STAFF_LABELS[subtype];
      if (subtype) return `${humanize(subtype)} STAFF`;
      return "SUPPORT STAFF";
    case "admin":
      if (subtype && ADMIN_LABELS[subtype]) return ADMIN_LABELS[subtype];
      return subtype ? humanize(subtype) : "ADMINISTRATOR";
    case "faculty":
      if (subtype === "advisor") return "ORGANIZATION ADVISER";
      if (subtype === "sac") return "DIRECTOR OF STUDENT AFFAIRS";
      if (subtype === "regular") return "FACULTY MEMBER";
      return "DEAN / DEPARTMENT HEAD";
    case "student":
      return getUserConnectedOrganizations(user).length > 0
        ? "STUDENT ORGANIZATION"
        : "STUDENT";
    case "guest":
      return "EXTERNAL GUEST";
    default:
      return role ? humanize(role) : "USER";
  }
}
