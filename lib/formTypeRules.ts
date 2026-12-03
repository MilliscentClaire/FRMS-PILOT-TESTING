export type FacilityFormVariant =
  | "internal-academic"
  | "internal-non-academic"
  | "external";

export interface FacilityFormMeta {
  variant: FacilityFormVariant;
  docControlNo: "UNC-FM-GB-24" | "UNC-FM-GB-25" | "UNC-FM-GB-26";
  title: string;
  subtitle: string;
  effectivityDate: "June 1, 2024";
  showSuspensionOfClasses: boolean;
  showAdviserAndOsa: boolean;
}

/**
 * Official UNC Grounds & Buildings Management Facility/Activity Sheet forms
 * (UNC-FM-GB-24 Internal-Academic, UNC-FM-GB-25 Internal-Non-Academic, UNC-FM-GB-26 External).
 * Talent Scholars (Glee Club, Band, Majorettes, DXMC, CAT/ROTC Colors) & HR Vans remain out-of-scope.
 */
export const FACILITY_FORM_CONFIGS: Record<
  FacilityFormVariant,
  FacilityFormMeta
> = {
  "internal-academic": {
    variant: "internal-academic",
    docControlNo: "UNC-FM-GB-24",
    title: "Internal - Academic Facility/Activity",
    subtitle:
      "Academic, college, and student-sponsored activities with class-suspension / offset option and DSAA oversight.",
    effectivityDate: "June 1, 2024",
    showSuspensionOfClasses: true,
    showAdviserAndOsa: true,
  },
  "internal-non-academic": {
    variant: "internal-non-academic",
    docControlNo: "UNC-FM-GB-25",
    title: "Internal - Non-Academic Facility/Activity",
    subtitle:
      "Non-academic university/office events and assemblies without DSAA oversight or class suspension requests.",
    effectivityDate: "June 1, 2024",
    showSuspensionOfClasses: false,
    showAdviserAndOsa: true,
  },
  external: {
    variant: "external",
    docControlNo: "UNC-FM-GB-26",
    title: "External Facility/Activity (With Rental)",
    subtitle:
      "External client events routed concurrently to Safety/GBMO Operational Track and CFO/Treasury Billing & OR Verification Track.",
    effectivityDate: "June 1, 2024",
    showSuspensionOfClasses: false,
    showAdviserAndOsa: false,
  },
};

export function getDefaultFormVariant(userRole?: string | null): FacilityFormVariant {
  const role = String(userRole || "").trim().toLowerCase();
  if (role === "guest") return "external";
  if (role === "staff" || role === "admin") return "internal-non-academic";
  return "internal-academic";
}

export function resolveReservationFormVariant(reservation: any): FacilityFormVariant {
  const explicit = String(reservation?.formVariant || "").trim().toLowerCase();
  if (
    explicit === "internal-academic" ||
    explicit === "internal-non-academic" ||
    explicit === "external"
  ) {
    return explicit;
  }

  const docNo = String(reservation?.docControlNo || "").toUpperCase();
  if (docNo.includes("GB-26")) return "external";
  if (docNo.includes("GB-25")) return "internal-non-academic";
  if (docNo.includes("GB-24")) return "internal-academic";

  const userRole = String(reservation?.user?.role || reservation?.requesterRole || "").toLowerCase();
  const actType = String(reservation?.activityType || "").toLowerCase();
  if (userRole === "guest" || actType === "guest") {
    return "external";
  }

  const stages = Array.isArray(reservation?.workflowStages) ? reservation.workflowStages : [];
  for (const s of stages) {
    const name = String(s?.stageName || "").toUpperCase();
    if (name.includes("UNC-FM-GB-26")) return "external";
    if (name.includes("UNC-FM-GB-25")) return "internal-non-academic";
    if (name.includes("UNC-FM-GB-24")) return "internal-academic";
  }

  return getDefaultFormVariant(userRole);
}

export function getFormClassificationBadgeMeta(reservation: any): {
  variant: FacilityFormVariant;
  docControlNo: "UNC-FM-GB-24" | "UNC-FM-GB-25" | "UNC-FM-GB-26";
  shortLabel: string;
  badgeClass: string;
} {
  const variant = resolveReservationFormVariant(reservation);
  if (variant === "external") {
    return {
      variant,
      docControlNo: "UNC-FM-GB-26",
      shortLabel: "External (UNC-FM-GB-26)",
      badgeClass: "bg-purple-50 text-purple-800 border-purple-200",
    };
  }
  if (variant === "internal-non-academic") {
    return {
      variant,
      docControlNo: "UNC-FM-GB-25",
      shortLabel: "Non-Academic (UNC-FM-GB-25)",
      badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    };
  }
  return {
    variant,
    docControlNo: "UNC-FM-GB-24",
    shortLabel: "Academic (UNC-FM-GB-24)",
    badgeClass: "bg-blue-50 text-blue-800 border-blue-200",
  };
}
