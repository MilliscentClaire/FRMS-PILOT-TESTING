export interface InvitedPerson {
  id: string;
  name: string;
  office: string;
  position: string;
}

export interface RequestFormData {
  // Step 1
  activityType: 'student' | 'university' | 'guest' | '';
  eventName: string;
  programDetails: string;
  selectedDates: Date[];
  timeStart: string;
  timeEnd: string;
  suspendClasses: boolean;
  offsetDetails: string;
  hasExternalGuests: boolean;
  invitedPersons: InvitedPerson[];
  requestingDept: string;
  customOrganization: string;
  participants: string;
  contactPerson: string;
  contactPhone: string;
  contactEmail: string;

  // Step 2
  venueCategory: string;
  selectedVenue: string;
  classroomNo: string;
  classroomBldg: string;
  classroomFloor: string;
  lobbyBldg: string;
  lobbyFloor: string;
  frontBldg: string;
  expectedNumber: string;

  // Step 3
  selectedResources: { [key: string]: boolean };
  resourceQuantities: { [key: string]: string };
  otherResource: string;
  selectedICT: { [key: string]: boolean };
  ictQuantities: { [key: string]: string };
  otherICT: string;
  equipmentRequests: { [key: string]: number };

  // Step 4
  selectedPersonnel: { [key: string]: boolean };
}
