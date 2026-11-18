// Accredited UNC student organizations & scoped account-management helpers.

export interface AccreditedOrg {
  name: string;
  department: string;
  adviserName: string;
  adviserEmail: string;
  category: "Academic" | "University-Wide" | "Performing Arts" | "High School";
}

export const ACCREDITED_ORGANIZATIONS: AccreditedOrg[] = [
  {
    name: "University Student Government (USG)",
    department: "Office of Student Affairs",
    adviserName: "Dr. Maria Santos",
    adviserEmail: "adviser.usg@unc.edu.ph",
    category: "University-Wide",
  },
  {
    name: "Association of Computer Studies Students (ACSS)",
    department: "School of Computer and Information Sciences (SCIS)",
    adviserName: "Ms. Luisa M. Bautista",
    adviserEmail: "faculty.advisor@unc.edu.ph",
    category: "Academic",
  },
  {
    name: "Junior Philippine Institute of Accountants (JPIA)",
    department: "School of Business and Accountancy (SBA)",
    adviserName: "Dr. Juan Reyes",
    adviserEmail: "dean.ba@unc.edu.ph",
    category: "Academic",
  },
  {
    name: "Philippine Institute of Civil Engineers (PICE-UNC)",
    department: "College of Engineering and Architecture (CEA)",
    adviserName: "Dr. Maria Santos",
    adviserEmail: "dean.ea@unc.edu.ph",
    category: "Academic",
  },
  {
    name: "UNC Nursing Student Council (NSC)",
    department: "School of Nursing and Allied Health Sciences (SNAHS)",
    adviserName: "Dr. Clara Perez",
    adviserEmail: "dean.nur@unc.edu.ph",
    category: "Academic",
  },
  {
    name: "UNC Law Student Government (LSG)",
    department: "School of Law",
    adviserName: "Atty. Roberto Mendoza",
    adviserEmail: "dean.law@unc.edu.ph",
    category: "Academic",
  },
  {
    name: "UNC Criminology Student Society",
    department: "College of Criminal Justice Education (CCJE)",
    adviserName: "Dr. Antonio Luna",
    adviserEmail: "dean.cje@unc.edu.ph",
    category: "Academic",
  },
  {
    name: "UNC Education Student Society",
    department: "School of Teacher Education (STED)",
    adviserName: "Dr. Jose Rizal",
    adviserEmail: "dean.edu@unc.edu.ph",
    category: "Academic",
  },
  {
    name: "UNC Glee Club",
    department: "Office of Student Affairs",
    adviserName: "Prof. Elena Villanueva",
    adviserEmail: "adviser.glee@unc.edu.ph",
    category: "Performing Arts",
  },
  {
    name: "UNC University Band",
    department: "Office of Student Affairs",
    adviserName: "Dr. Maria Santos",
    adviserEmail: "coordinator.sa@unc.edu.ph",
    category: "Performing Arts",
  },
  {
    name: "UNC Majorettes",
    department: "Office of Student Affairs",
    adviserName: "Dr. Maria Santos",
    adviserEmail: "coordinator.sa@unc.edu.ph",
    category: "Performing Arts",
  },
  {
    name: "Supreme Secondary Learner Government (SSLG)",
    department: "Senior High School",
    adviserName: "Ms. SHS Teacher",
    adviserEmail: "faculty.shs@unc.edu.ph",
    category: "High School",
  },
];

export const OFFICER_POSITIONS = [
  "President",
  "Vice President",
  "Secretary",
  "Treasurer",
  "Auditor",
  "PRO / Authorized Officer",
];

export interface UserScopeInfo {
  canManage: boolean;
  mode: "global" | "department_students" | "org_students" | "unit_staff" | "none";
  title: string;
  description: string;
  allowedSubtypes: string[];
}

const UNIT_HEAD_SUBTYPES: Record<string, string[]> = {
  ict_head: ["ict_technician", "ict_head"],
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
        allowedSubtypes: ["college", "11-12th_grade", "7-10th_grade"],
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
        allowedSubtypes: ["college", "11-12th_grade", "7-10th_grade"],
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
