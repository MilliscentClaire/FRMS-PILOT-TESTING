export interface RoleLabelUser {
  role?: string;
  subtype?: string | null;
  department?: string | null;
}

const STAFF_LABELS: Record<string, string> = {
  ict_head: "ICT OFFICE HEAD",
  safety_officer: "SAFETY / SECURITY OFFICER",
  venue_coordinator: "VENUE COORDINATOR",
  accountant: "UNIVERSITY ACCOUNTANT",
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
};

const ADMIN_LABELS: Record<string, string> = {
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
      if (subtype === "sac") return "STUDENT AFFAIRS COORDINATOR";
      if (subtype === "regular") return "FACULTY MEMBER";
      return "DEAN / DEPARTMENT HEAD";
    case "student":
      return "STUDENT";
    case "guest":
      return "EXTERNAL GUEST";
    default:
      return role ? humanize(role) : "USER";
  }
}
