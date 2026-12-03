// Idempotent, NON-destructive import of real directory data into freas_db.
//
//   node prisma/sync_directory.js
//
//  1. Interviewed staff (names confirmed in the stakeholder interviews) -> renamed / added accounts.
//  2. OSA 2026-2027 Directory of Student Organizations -> one ADVISER account + one PRESIDENT
//     (or Chairperson / Editor-in-Chief) account per organization, each with dummy passwords.
//  3. Each organization's roster is seeded with its president (rosters are edited by the adviser).
//
// Never deletes users / reservations. Existing accounts are only updated where noted.
// Dummy passwords (demo only): advisers = faculty123, presidents = student123, staff = staff123.

import { pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';
import {
  ACCREDITED_ORGANIZATIONS_DATA,
  OSA_ADVISER_FALLBACK,
} from '../lib/accreditedOrgsData.js';
import { parseOrganizationNames } from '../lib/rosterScopes.js';
import { mergeAccreditedDirectory } from '../lib/sponsorRoutingUtils.js';

const ICT_OFFICE = 'Information and Communications Technology Office';

// Names come from the interviews. Emails are role-based DUMMY addresses (real personal addresses
// were not provided, except the CFO's, which the workflow engine cannot use as a login yet).
export const STAFF_RENAMES = [
  { email: 'ict.head@unc.edu.ph', name: 'Irvin Villanueva' }, // ICT Director
  { email: 'staff.electrician@unc.edu.ph', name: 'Herbert Odiamar' }, // Head Electric Technician (aircon)
  { email: 'staff.generator@unc.edu.ph', name: 'Romelo Corre' }, // Generator Operator - main staff
  { email: 'coordinator.sa@unc.edu.ph', name: 'Geo-Nell E. Rivera' }, // Director of Student Affairs
  { email: 'safety.officer@unc.edu.ph', name: 'Erwin Oliver' }, // Safety Officer (Sports Palace right corner)
  { email: 'staff.security@unc.edu.ph', name: 'Restituto Funtanilla' }, // Head of Security
  { email: 'staff.sound@unc.edu.ph', name: 'Noel Bañola' }, // Sound System / Audio Room & ICT Technical alternate
  { email: 'nstp.coordinator@unc.edu.ph', name: "Ma'am Glo (NSTP Coordinator)" }, // LED Wall owner/approver
  { email: 'accounting.staff@unc.edu.ph', name: 'Raymart Tejero Santiago' }, // Assistant to the CFO
  { email: 'lab.custodian@unc.edu.ph', name: 'Cassiopeia Obelidor' }, // Computer Laboratory Custodian
];

export const STAFF_ACCOUNTS = [
  { email: 'accounting.staff@unc.edu.ph', name: 'Raymart Tejero Santiago', subtype: 'accounting_staff', department: 'Accounting Office' },
  { email: 'ict.techservices@unc.edu.ph', name: 'Victor Sabroso', subtype: 'ict_tech_head', department: 'ICT Tech Services' },
  { email: 'ict.supervisor@unc.edu.ph', name: 'Sandee Flores', subtype: 'ict_supervisor', department: ICT_OFFICE },
  { email: 'lab.custodian@unc.edu.ph', name: 'Cassiopeia Obelidor', subtype: 'lab_custodian', department: 'Computer Laboratory' },
  { email: 'comp.lab.alt@unc.edu.ph', name: 'Alan Catindig', subtype: 'lab_custodian', department: 'ICT Network & Communications' },
  { email: 'mech.engineer@unc.edu.ph', name: 'Engr. Badiola', subtype: 'mechanical_engineer', department: 'Facilities & Maintenance' },
  { email: 'osa.admin@unc.edu.ph', name: 'Angelo Ann Abenilla', subtype: 'osa_staff', department: 'Office of Student Affairs' },
  { email: 'property.office@unc.edu.ph', name: 'Property Office Custodian', subtype: 'property_office', department: 'Property & Supply Management Office' },
];

export const VERIFIED_STAFF_CAPACITIES = [
  { role: 'janitorial', available: 26, note: '26 janitors assigned per area; managed internally via Notice of Activity' },
  { role: 'electrician', available: 6, note: '6 electricians on duty daily (7 total w/ rotating days off); default 2 per event; 24/7 shifts' },
  { role: 'generator_operator', available: 2, note: '2 operators (Engineering: 2 gensets w/ backup; New Bldg/Pavilion: 1 genset); auto-included w/ Standby Generator' },
  { role: 'security', available: 18, note: 'Ideal 1:500 crowd ratio; guard augmentation approved by TWG via Security Agency' },
  { role: 'ict_technician', available: 4, note: '1-2 technicians per event; 1-day advance notice required (Victor Sabroso / Noel Bañola)' },
  { role: 'sound_operator', available: 2, note: 'Audio room under Noel Bañola (ICT Technical Unit); 1-day advance notice required' },
];

export const VERIFIED_FACILITY_UPDATES = {
  'Sports Palace': { capacity: 1500, type: 'sports', socialMediaUrl: 'https://www.facebook.com/uncnagacity' },
  'Covered Court A': { capacity: 300, type: 'sports', socialMediaUrl: 'https://www.facebook.com/uncnagacity' },
  'Covered Court B': { capacity: 500, type: 'sports', socialMediaUrl: 'https://www.facebook.com/uncnagacity' },
  'Student Pavilion': { capacity: 400, type: 'events', socialMediaUrl: 'https://www.facebook.com/uncnagacity' },
  'Chapel': { capacity: 300, type: 'events', socialMediaUrl: 'https://www.facebook.com/uncnagacity' },
  'Social Hall': { capacity: 150, type: 'events', socialMediaUrl: 'https://www.facebook.com/uncnagacity' },
  'AVR / E-Library': { socialMediaUrl: 'https://www.facebook.com/uncnagacity' },
  'AVR-EA': { socialMediaUrl: 'https://www.facebook.com/uncnagacity' },
  'Dance Studio': { socialMediaUrl: 'https://www.facebook.com/uncnagacity' },
};

export const VERIFIED_RESOURCE_UPDATES = {
  'Monobloc Chairs': { quantity: 1000, condition: 'fair', notes: 'Capped at 1,000 max per request (GBMO policy)' },
  'Display Boards': { quantity: 36, notes: '36 display boards available (verified w/ Engr. Encila)' },
  'Pavilion Table': { quantity: 14, notes: '28 total owned; 14 allotted exclusively for Pavilion, capped at 14 for general lending' },
  'Rostrum': { quantity: 3, notes: "1 available glass rostrum (1 glass rostrum exclusive to President's Office) + 2 wooden rostrums" },
  'Philippine Flag': { quantity: 1, notes: '1 set remaining (formerly 3 sets)' },
  'UNC Flag': { quantity: 1, notes: '1 set remaining (formerly 3 sets)' },
  'Mako Fan': { quantity: 7, notes: 'Exclusive to Sports Palace (6) and Student Pavilion (1)' },
  'Aeratron': { notes: 'Installed/exclusive to Social Hall & Student Pavilion' },
  'Air Conditioner': { notes: 'Available only in Social Hall and enclosed air-conditioned rooms' },
  'Multi-Media Projector': { quantity: 2, managedBy: 'ict', notes: '2 ICT service projectors; 1-day advance notice required (Victor Sabroso / Noel Bañola)' },
  'LED Wall': { quantity: 1, managedBy: 'ict', isShareable: true, notes: "Owned & approved by NSTP (Ma'am Glo); operated by ICT Technical (Noel Bañola); Social Hall & Sports Palace only" },
  'Long Table': { quantity: 0, condition: 'out_of_service', notes: 'Discontinued by GBMO — requestors are referred to Computer Labs or Engineering Labs' },
};

export const DEFAULT_FACILITY_RATES = {
  'Sports Palace': 5000,
  'Student Pavilion': 3500,
  'Social Hall': 2500,
  'Chapel': 2000,
  'Covered Court A': 1500,
  'Covered Court B': 1500,
  'AVR / E-Library': 1200,
  'AVR-EA': 1000,
  'Dance Studio': 800,
  'Computer Lab GH 20': 1000,
  'Computer Lab GH 22': 1000,
  'Computer Lab GH 23': 1000,
  'Computer Lab GH 26': 1000,
  'Computer Lab GH 27': 1000,
  'Computer Lab GH 28': 1000,
  'Computer Lab GH 32': 1000,
  'Computer Lab GH 34': 1000,
  'Computer Lab GH 35': 1000,
  'Computer Lab AMS': 1200,
  'Computer Lab AM': 1000,
};

const LAB_COMMON_AMENITIES = 'Desktop Computers, High-Speed Internet / Wi-Fi, Lab Chairs, Air Conditioning';
const LAB_COMMON_DESC =
  'Computer laboratory managed by the Lab Custodian (Cassiopeia Obelidor) for room access and internet coordination. Sound systems and microphones are coordinated via ICT Technical Unit.';

export const COMPUTER_LAB_FACILITIES = [
  'Computer Lab GH 20',
  'Computer Lab GH 22',
  'Computer Lab GH 23',
  'Computer Lab GH 26',
  'Computer Lab GH 27',
  'Computer Lab GH 28',
  'Computer Lab GH 32',
  'Computer Lab GH 34',
  'Computer Lab GH 35',
  'Computer Lab AMS',
  'Computer Lab AM',
].map((name) => ({
  name,
  type: 'academic',
  capacity: name === 'Computer Lab AMS' ? 60 : 40,
  isAvailable: true,
  facilityStatus: 'available',
  rentalFee: name === 'Computer Lab AMS' ? 1200 : 1000,
  socialMediaUrl: 'https://www.facebook.com/uncnagacity',
  amenities: LAB_COMMON_AMENITIES,
  description: LAB_COMMON_DESC,
}));

export const OFFICIAL_LOBBY_FACILITIES = [
  'DHS Lobby',
  'EN Lobby',
  'AMS Lobby 1st floor near Marketing',
  'AMS Lobby 2nd floor near Old Museum',
  'AMS Lobby 1st floor near Security',
  'AMS Lobby 2nd floor side of AMS 213',
  'AMS Lobby 1st floor near Criminology',
  'AMS Lobby 2nd floor front of AMS 206',
  "JH Lobby near President's Office",
  'JH Lobby near Registrar Office',
  'New Building 2nd floor Lobby',
].map((name) => ({
  name,
  type: 'lobby',
  capacity: 60,
  isAvailable: true,
  facilityStatus: 'available',
  rentalFee: 500,
  socialMediaUrl: 'https://www.facebook.com/uncnagacity',
  amenities: 'Lobby Concourse, Foot Traffic Area',
  description: `Official campus lobby location (${name}) listed on UNC-FM-GB-16 Notice of Activity.`,
}));

export const OFFICIAL_GROUNDS_FACILITIES = [
  'Grounds in front of CC',
  'Grounds in front of Lolo Brown',
  'Grounds in front of Library',
].map((name) => ({
  name,
  type: 'grounds',
  capacity: 500,
  isAvailable: true,
  facilityStatus: 'available',
  rentalFee: 1500,
  socialMediaUrl: 'https://www.facebook.com/uncnagacity',
  amenities: 'Open Outdoor Campus Grounds (Parade / Assembly Area)',
  description: `Official outdoor grounds zone (${name}) from UNC-FM-GB-24/25/26.`,
}));

export const DEFAULT_RESOURCE_RATES = {
  'Sound System': 1500,
  'Microphone (Wireless)': 150,
  'Computer': 300,
  'Printer': 250,
  'Multi-Media Projector': 800,
  'Projection Screen': 300,
  'LED Wall': 5000,
  'Philippine Flag': 100,
  'UNC Flag': 100,
  'Rostrum': 200,
  'Red Carpet': 400,
  'Standby Generator': 2500,
  'Aeratron': 300,
  'Air Conditioner': 600,
  'Air Cooler': 350,
  'Mako Fan': 150,
  'Display Boards': 150,
  'Pavilion Table': 120,
  'Monobloc Chairs': 15,
  'Long Table': 150,
};

export async function syncDirectory(prisma, log = console.log) {
  const hStaff = await bcrypt.hash('staff123', 10);
  const hFaculty = await bcrypt.hash('faculty123', 10);
  const hStudent = await bcrypt.hash('student123', 10);
  const hAdmin = await bcrypt.hash('admin123', 10);
  const stats = { renamed: 0, staffAdded: 0, advisersAdded: 0, advisersUpdated: 0, presidentsAdded: 0, presidentsUpdated: 0, rosterAdded: 0, skipped: [] };

  // 0. Ensure Global Administrator exists
  await prisma.user.upsert({
    where: { email: 'global.admin@unc.edu.ph' },
    update: { isSuperUser: true, status: 'active', isVerified: true, subtype: 'global_admin' },
    create: {
      email: 'global.admin@unc.edu.ph',
      name: 'UNC Global Administrator',
      role: 'admin',
      subtype: 'global_admin',
      department: ICT_OFFICE,
      isSuperUser: true,
      status: 'active',
      isVerified: true,
      passwordHash: hAdmin,
    },
  });

  // Ensure default facility and resource rental rates for the External Services catalog
  for (const [name, fee] of Object.entries(DEFAULT_FACILITY_RATES)) {
    await prisma.facility.updateMany({ where: { name, rentalFee: 0 }, data: { rentalFee: fee } }).catch(() => {});
  }
  for (const [name, fee] of Object.entries(DEFAULT_RESOURCE_RATES)) {
    await prisma.resource.updateMany({ where: { name, rentalFee: 0 }, data: { rentalFee: fee } }).catch(() => {});
  }

  // 1. Interviewed staff & departments
  for (const r of STAFF_RENAMES) {
    const data = r.email === 'staff.sound@unc.edu.ph'
      ? { name: r.name, department: 'ICT Technical Unit' }
      : { name: r.name };
    const res = await prisma.user.updateMany({ where: { email: r.email, NOT: { name: r.name } }, data });
    stats.renamed += res.count;
  }
  for (const s of STAFF_ACCOUNTS) {
    const existing = await prisma.user.findUnique({ where: { email: s.email } });
    if (existing) continue;
    await prisma.user.create({ data: { ...s, role: 'staff', passwordHash: hStaff, isVerified: true } });
    stats.staffAdded += 1;
  }
  for (const cap of VERIFIED_STAFF_CAPACITIES) {
    // Non-destructive: insert baseline capacity only if missing so live GBMO edits survive restarts
    await prisma.staffCapacity.upsert({
      where: { role: cap.role },
      update: {},
      create: { role: cap.role, available: cap.available, note: cap.note, updatedBy: 'Engr. Christian R. Encila / Stakeholder Directory' },
    }).catch(() => {});
  }
  for (const [facName, updates] of Object.entries(VERIFIED_FACILITY_UPDATES)) {
    // Non-destructive: apply verified defaults only to uninitialized rows so live capacity/status edits survive restarts
    await prisma.facility.updateMany({ where: { name: facName, socialMediaUrl: null }, data: updates }).catch(() => {});
  }
  for (const lab of [...COMPUTER_LAB_FACILITIES, ...OFFICIAL_LOBBY_FACILITIES, ...OFFICIAL_GROUNDS_FACILITIES]) {
    // Non-destructive: seed missing labs/lobbies/grounds without clobbering live amenity or capacity edits
    await prisma.facility.upsert({
      where: { name: lab.name },
      update: {},
      create: lab,
    }).catch(() => {});
  }
  for (const [resName, updates] of Object.entries(VERIFIED_RESOURCE_UPDATES)) {
    // Non-destructive: populate default stock/notes only when notes haven't been initialized yet
    await prisma.resource.updateMany({ where: { name: resName, notes: null }, data: updates }).catch(() => {});
  }

  // 2. Organizations -> adviser + president accounts (respect live OSA Directory overrides saved in RosterMember!)
  let liveDirectory = ACCREDITED_ORGANIZATIONS_DATA;
  try {
    const overrideRows = await prisma.rosterMember.findMany({
      where: { scopeType: 'org_directory', isActive: true },
      orderBy: [{ updatedAt: 'asc' }],
    });
    const overrides = [];
    for (const row of overrideRows) {
      if (!row.notes) continue;
      try {
        const parsed = JSON.parse(row.notes);
        if (parsed && typeof parsed === 'object' && parsed.name) {
          overrides.push(parsed);
        }
      } catch {
        // Ignore malformed legacy notes
      }
    }
    if (overrides.length > 0) {
      liveDirectory = mergeAccreditedDirectory(overrides);
    }
  } catch {
    liveDirectory = ACCREDITED_ORGANIZATIONS_DATA;
  }

  const advisers = new Map();
  const presidents = new Map();
  for (const org of liveDirectory) {
    if (org.adviserListed && org.adviserEmail) {
      const key = org.adviserEmail;
      const entry = advisers.get(key) || { name: org.adviserName, email: key, department: org.department, orgs: [] };
      entry.orgs.push(org.name);
      advisers.set(key, entry);
    }
    if (org.presidentEmail) {
      const pkey = org.presidentEmail;
      const pentry = presidents.get(pkey) || { name: org.presidentName, email: pkey, department: org.department, orgs: [] };
      pentry.orgs.push(`${org.name} (${org.presidentTitle})`);
      presidents.set(pkey, pentry);
    }
  }

  for (const a of advisers.values()) {
    const existing = await prisma.user.findUnique({ where: { email: a.email } });
    if (!existing) {
      await prisma.user.create({
        data: {
          email: a.email, name: a.name, role: 'faculty', subtype: 'advisor', department: a.department,
          organizations: JSON.stringify(a.orgs), passwordHash: hFaculty, isVerified: true,
        },
      });
      stats.advisersAdded += 1;
    } else if (existing.role === 'faculty' && existing.subtype === 'advisor') {
      const merged = [...new Set([...parseOrganizationNames(existing.organizations), ...a.orgs])];
      const nextDept =
        !existing.department ||
        existing.department === 'Office of Student Affairs' ||
        existing.department === 'Unassigned'
          ? a.department
          : existing.department;
      await prisma.user.update({
        where: { id: existing.id },
        data: { organizations: JSON.stringify(merged), department: nextDept },
      });
      stats.advisersUpdated += 1;
    } else {
      stats.skipped.push(`${a.email} already exists as ${existing.role}/${existing.subtype || '-'}`);
    }
  }

  for (const p of presidents.values()) {
    const existing = await prisma.user.findUnique({ where: { email: p.email } });
    if (!existing) {
      await prisma.user.create({
        data: {
          email: p.email, name: p.name, role: 'student', subtype: 'college', department: p.department,
          organizations: JSON.stringify(p.orgs), passwordHash: hStudent, isVerified: true,
        },
      });
      stats.presidentsAdded += 1;
    } else if (existing.role === 'student') {
      const merged = [...new Set([...(safeParse(existing.organizations)), ...p.orgs])];
      const nextDept = p.department || existing.department;
      await prisma.user.update({
        where: { id: existing.id },
        data: { organizations: JSON.stringify(merged), department: nextDept },
      });
      stats.presidentsUpdated += 1;
    } else {
      stats.skipped.push(`${p.email} already exists as ${existing.role}/${existing.subtype || '-'}`);
    }
  }

  // 3. Seed each organization's initial roster head only when the org has no roster rows yet
  for (const org of liveDirectory) {
    if (!org.presidentEmail) continue;
    const anyExisting = await prisma.rosterMember.findFirst({ where: { scopeType: 'org', scopeName: org.name } });
    if (anyExisting) continue;
    await prisma.rosterMember.create({
      data: {
        scopeType: 'org', scopeName: org.name, fullName: org.presidentName, position: org.presidentTitle,
        email: org.presidentEmail, notes: 'Imported from the OSA 2026-2027 directory.',
        addedByName: 'OSA Directory Import',
      },
    });
    stats.rosterAdded += 1;
  }

  log(`Staff renamed (interview names): ${stats.renamed}`);
  log(`Staff accounts added: ${stats.staffAdded}`);
  log(`Adviser accounts added: ${stats.advisersAdded} (merged into existing: ${stats.advisersUpdated})`);
  log(`President/head accounts added: ${stats.presidentsAdded} (merged into existing: ${stats.presidentsUpdated})`);
  log(`Roster rows added: ${stats.rosterAdded}`);
  log(`Orgs without a listed adviser (OSA Director = ${OSA_ADVISER_FALLBACK.name}): ${ACCREDITED_ORGANIZATIONS_DATA.filter((o) => !o.adviserListed).length}`);
  if (stats.skipped.length) log('Skipped:\n  ' + stats.skipped.join('\n  '));
  return stats;
}

function safeParse(raw) {
  try {
    const v = JSON.parse(raw || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

// Run directly: node prisma/sync_directory.js
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { PrismaClient } = await import('@prisma/client');
  const prisma = new PrismaClient();
  try {
    await syncDirectory(prisma);
  } catch (e) {
    console.error('Directory sync failed:', e);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
