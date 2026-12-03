// Member-roster ("sub-profile") access rules, shared by the server and the UI.
//
//  - Each adviser keeps the roster of their organization(s).
//  - Each dean / coordinator keeps the roster of their department.
//  - Each unit head (ICT, janitorial, security, electrical, ...) keeps the roster of their unit.
//  - GBMO / VPAA (admin) and the OSA Director can VIEW every roster but never edit it.
//    (Same idea as equipment: you can only edit what you own.)

/** Staff subtypes that head a unit with people under them. */
export const ROSTER_UNIT_SUBTYPES = [
  'janitorial',
  'security',
  'electrician',
  'technical',
  'head_of_staff',
  'ict_head',
  'ict_tech_head',
  'ict_supervisor',
  'lab_custodian',
  'accountant',
  'sports_development_office',
  'safety_officer',
];

const OFFICER_SUFFIX = /\s*\((President|Vice President|Secretary|Treasurer|Auditor|PRO \/ Authorized Officer|Chairperson|President \/ Chairperson|Editor-in-Chief)\)\s*$/i;

/** Parses User.organizations (JSON array or comma list) into clean organization names. */
export function parseOrganizationNames(raw) {
  if (!raw) return [];
  let list = [];
  try {
    const parsed = JSON.parse(raw);
    list = Array.isArray(parsed) ? parsed : [String(parsed)];
  } catch {
    list = String(raw).split(',');
  }
  return [...new Set(list.map((s) => String(s).replace(OFFICER_SUFFIX, '').trim()).filter(Boolean))];
}

export const ROSTER_POSITION_SUGGESTIONS = {
  org: [
    'Faculty Adviser',
    'President',
    'Internal Vice-President',
    'External Vice-President',
    'Vice President',
    'Secretary',
    'Treasurer',
    'Auditor',
    'Public Relations Officer',
    'Public Information Officer',
    'Business Manager',
    'PRO / Authorized Officer',
    '1st Year Representative',
    '2nd Year Representative',
    '3rd Year Representative',
    '4th Year Representative',
    '5th Year Representative',
    'Research Director',
    'Research Co-Director',
    'Financial Director',
    'Financial Co-Director',
    'Secretariat Director',
    'Secretariat Co-Director',
    'Creatives Director',
    'Creatives Co-Director',
    'Logistics Director',
    'Logistics Co-Director',
    'Technical and Event Director',
    'Technical and Event Co-Director',
    'Documentation Director',
    'Documentation Co-Director',
    'Committee Member',
    'Officer',
    'Member',
  ],
  department: ['Faculty', 'Program Head', 'Student Officer', 'Staff'],
  unit: ['Head', 'Supervisor', 'Technician', 'Operator', 'Janitor', 'Security Guard', 'Electrician', 'Assistant', 'Staff'],
};

/**
 * @returns {{ mode: 'edit'|'view'|'none', scopeType: 'org'|'department'|'unit'|'all'|null,
 *             scopeNames: string[], title: string, description: string }}
 */
export function getRosterAccess(user) {
  const none = { mode: 'none', scopeType: null, scopeNames: [], title: '', description: '' };
  if (!user || user.isEndorsed) return none;

  const role = String(user.role || '').toLowerCase();
  const sub = String(user.subtype || '').toLowerCase();

  if (role === 'admin') {
    if (sub === 'global_admin' || user.isSuperUser) {
      return {
        mode: 'edit',
        scopeType: 'all',
        scopeNames: [],
        title: 'Global Administrator Roster Governance',
        description:
          'Global Administrators have full authority to view and manage all organization, department, and unit rosters across the university.',
      };
    }
    return {
      mode: 'view',
      scopeType: 'all',
      scopeNames: [],
      title: 'All Member Rosters (View Only)',
      description:
        'Every adviser, dean and unit head maintains the roster under their own organization, department or unit. As an administrator you can view all of them but cannot edit them directly.',
    };
  }

  if (role === 'faculty') {
    if (sub === 'sac') {
      return {
        mode: 'view',
        scopeType: 'all',
        scopeNames: [],
        title: 'Organization Rosters (View Only)',
        description:
          'Student organization rosters are maintained by each organization adviser. The Office of Student Affairs can view them but not edit them.',
      };
    }
    if (sub === 'advisor') {
      const names = parseOrganizationNames(user.organizations);
      return {
        mode: 'edit',
        scopeType: 'org',
        scopeNames: names,
        title: 'My Organization Members',
        description:
          'Record the officers and members of the organization(s) you advise, with their roles. Only you (the adviser) can edit this list.',
      };
    }
    if (sub === 'dean' || sub === 'coordinator') {
      const dept = String(user.department || '').trim();
      return {
        mode: 'edit',
        scopeType: 'department',
        scopeNames: dept ? [dept] : [],
        title: 'Department Roster',
        description: `Record the people under ${dept || 'your department'} and their roles. Only you can edit this list.`,
      };
    }
    return none;
  }

  if (role === 'staff' && ROSTER_UNIT_SUBTYPES.includes(sub)) {
    const dept = String(user.department || '').trim();
    return {
      mode: 'edit',
      scopeType: 'unit',
      scopeNames: dept ? [dept] : [],
      title: 'My Unit Roster',
      description: `Record the staff under ${dept || 'your unit'} with their roles and details (used for liability when they are assigned to events). Only you can edit this list.`,
    };
  }

  return none;
}

export function canAccessRoster(user) {
  return getRosterAccess(user).mode !== 'none';
}
