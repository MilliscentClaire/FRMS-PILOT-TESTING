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
  recommendingApprovers: string[];
  finalApprovers: string[];
  distributionCopies: string[];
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
    title: "Internal - Academic Facility/Activity Sheet",
    subtitle:
      "Academic, college, and student-sponsored activities with class-suspension / offset option and DSAA oversight.",
    effectivityDate: "June 1, 2024",
    showSuspensionOfClasses: true,
    showAdviserAndOsa: true,
    recommendingApprovers: [
      "Engr. Christian R. Encila (Grounds and Buildings Superintendent)",
      "Mr. Kenji E. Jimenea (Dean of Students and Alumni Affairs)",
    ],
    finalApprovers: [
      "Engr. Leon B. Palmiano IV (VP for Administration & Auxiliary Services)",
    ],
    distributionCopies: [
      "VPAA",
      "DSAA",
      "GBM",
      "ICT",
      "Security",
      "Generator",
      "File Copy",
    ],
  },
  "internal-non-academic": {
    variant: "internal-non-academic",
    docControlNo: "UNC-FM-GB-25",
    title: "Internal - Non-Academic Facility/Activity Sheet",
    subtitle:
      "Non-academic university/office events and assemblies without DSAA oversight or class suspension requests.",
    effectivityDate: "June 1, 2024",
    showSuspensionOfClasses: false,
    showAdviserAndOsa: true,
    recommendingApprovers: [
      "Engr. Christian R. Encila (Grounds and Buildings Superintendent)",
    ],
    finalApprovers: [
      "Engr. Leon B. Palmiano IV (VP for Administration & Auxiliary Services)",
    ],
    distributionCopies: ["VPAAS", "GBM", "Security", "Generator", "File Copy"],
  },
  external: {
    variant: "external",
    docControlNo: "UNC-FM-GB-26",
    title: "External Facility/Activity Sheet (With Rental)",
    subtitle:
      "External client events routed concurrently to Safety/GBMO Operational Track and CFO/Treasury Billing & OR Verification Track.",
    effectivityDate: "June 1, 2024",
    showSuspensionOfClasses: false,
    showAdviserAndOsa: false,
    recommendingApprovers: [
      "Engr. Christian R. Encila (Grounds and Buildings Superintendent)",
    ],
    finalApprovers: [
      "Sheryl M. Bascuña (Chief Financial Officer concurrent University Accountant)",
      "Engr. Leon B. Palmiano IV (VP for Administration & Auxiliary Services)",
    ],
    distributionCopies: [
      "VPAAS",
      "CFO",
      "GBM",
      "ICT",
      "Security",
      "Generator",
      "File Copy",
    ],
  },
};

export function getDefaultFormVariant(userRole?: string | null): FacilityFormVariant {
  const role = String(userRole || "").trim().toLowerCase();
  if (role === "guest") return "external";
  if (role === "staff" || role === "admin") return "internal-non-academic";
  return "internal-academic";
}
