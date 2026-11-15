// Approver Mapping Database
// Maps requesting departments to their respective approvers at each stage

export interface ApproverInfo {
  id: string;
  name: string;
  role: string;
  email: string;
}

// Stage 1: Department Head / Faculty Advisor approvers
export const departmentHeads: Record<string, ApproverInfo> = {
  "College Student Council": {
    id: "dean-student-affairs",
    name: "Dean of Student Affairs",
    role: "Department Head",
    email: "dean.studentaffairs@unc.edu.ph",
  },

  "School of Computer and Information Sciences": {
    id: "dean-cs",
    name: "Dean of School of Computer and Information Sciences",
    role: "Department Head",
    email: "dean.cs@unc.edu.ph",
  },
  "Information Technology Department": {
    id: "dean-cs",
    name: "Dean of School of Computer and Information Sciences",
    role: "Department Head",
    email: "dean.cs@unc.edu.ph",
  },
  "College of Engineering": {
    id: "dean-engineering",
    name: "Dean of Engineering",
    role: "Department Head",
    email: "dean.engineering@unc.edu.ph",
  },
  "Career Development Office": {
    id: "director-cdo",
    name: "Director of Career Development",
    role: "Department Head",
    email: "director.cdo@unc.edu.ph",
  },
  "College of Business Administration": {
    id: "dean-cba",
    name: "Dean of Business Administration",
    role: "Department Head",
    email: "dean.cba@unc.edu.ph",
  },
  "College of Arts and Sciences": {
    id: "dean-cas",
    name: "Dean of Arts and Sciences",
    role: "Department Head",
    email: "dean.cas@unc.edu.ph",
  },
  "College of Education": {
    id: "dean-education",
    name: "Dean of Education",
    role: "Department Head",
    email: "dean.education@unc.edu.ph",
  },
};

// Stage 2: Facilities/Venue Coordinator approvers
export const venueCoordinators: Record<string, ApproverInfo> = {
  "Sports Palace": {
    id: "coord-sports-palace",
    name: "Sports Palace Coordinator",
    role: "Venue Coordinator",
    email: "coord.sportspalace@unc.edu.ph",
  },
  Chapel: {
    id: "coord-chapel",
    name: "Chapel Coordinator",
    role: "Venue Coordinator",
    email: "coord.chapel@unc.edu.ph",
  },
  "Social Hall": {
    id: "coord-social-hall",
    name: "Social Hall Coordinator",
    role: "Venue Coordinator",
    email: "coord.socialhall@unc.edu.ph",
  },
  "Covered Court A": {
    id: "coord-covered-court",
    name: "Covered Court Coordinator",
    role: "Venue Coordinator",
    email: "coord.courts@unc.edu.ph",
  },
  "Covered Court B": {
    id: "coord-covered-court",
    name: "Covered Court Coordinator",
    role: "Venue Coordinator",
    email: "coord.courts@unc.edu.ph",
  },
  "Student Pavilion": {
    id: "coord-pavilion",
    name: "Student Pavilion Coordinator",
    role: "Venue Coordinator",
    email: "coord.pavilion@unc.edu.ph",
  },
  "AVR / E-Library": {
    id: "coord-avr",
    name: "AVR Coordinator",
    role: "Venue Coordinator",
    email: "coord.avr@unc.edu.ph",
  },
  "AVR-EA": {
    id: "coord-avr-ea",
    name: "AVR-EA Coordinator",
    role: "Venue Coordinator",
    email: "coord.avrea@unc.edu.ph",
  },
  "Dance Studio": {
    id: "coord-dance-studio",
    name: "Dance Studio Coordinator",
    role: "Venue Coordinator",
    email: "coord.dancestudio@unc.edu.ph",
  },
};

// Stage 3: Central Administrator (Final approval)
export const finalAdministrator: ApproverInfo = {
  id: "admin-gbmo",
  name: "GBMO Administrator",
  role: "Central Administrator",
  email: "admin.gbmo@unc.edu.ph",
};

export const sportsDevelopmentOffice: ApproverInfo = {
  id: "admin-sports-development-office",
  name: "Sports Development Office",
  role: "Co-Approver",
  email: "sportsdev@unc.edu.ph",
};

// Get approver for Stage 1 based on requesting department
export function getStage1Approver(requestingDept: string): ApproverInfo | null {
  return departmentHeads[requestingDept] || null;
}

// Get approver for Stage 2 based on facility/venue
export function getStage2Approver(facility: string): ApproverInfo {
  return (
    venueCoordinators[facility] || {
      id: "coord-general",
      name: "Facilities Coordinator",
      role: "Venue Coordinator",
      email: "coord.facilities@unc.edu.ph",
    }
  );
}

// Get approver for Stage 3 (always the same)
export function getStage3Approver(facility?: string): ApproverInfo {
  if (facility?.toLowerCase().includes("sports palace")) {
    return sportsDevelopmentOffice;
  }
  return finalAdministrator;
}

// Get all approvers for a request
export function getApproversForRequest(
  requestingDept: string,
  facility: string,
) {
  return {
    stage1: getStage1Approver(requestingDept),
    stage2: getStage2Approver(facility),
    stage3: getStage3Approver(facility),
  };
}
