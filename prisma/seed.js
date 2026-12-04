// ============================================================
// F.R.M.S. Database Seed File — Updated per GBM Sheet UNC-FM-GB-25
// ============================================================

import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { syncDirectory } from './sync_directory.js';

const prisma = new PrismaClient();

async function main() {
  console.log('🧹 Cleaning existing database data...\n');

  await prisma.auditLog.deleteMany({});
  await prisma.resourceRequest.deleteMany({});
  await prisma.reservationPersonnel.deleteMany({});
  await prisma.payment.deleteMany({});
  await prisma.notification.deleteMany({});
  await prisma.workflowStage.deleteMany({});
  await prisma.blockedDate.deleteMany({});
  await prisma.reservation.deleteMany({});
  await prisma.rosterMember.deleteMany({});
  await prisma.resource.deleteMany({});
  await prisma.facility.deleteMany({});
  await prisma.user.deleteMany({});

  console.log('✅ All existing data cleared\n');
  console.log('🌱 Seeding FRMS database (GBM Sheet v2)...\n');

  const pw = async (plain) => bcrypt.hash(plain, 10);
  const hStudent = await pw('student123');
  const hFaculty = await pw('faculty123');
  const hAdmin = await pw('admin123');
  const hGuest = await pw('guest123');
  const hStaff = await pw('staff123');
  const hCoord = await pw('coord123');
  const hSafety = await pw('safety123');
  const hAccountant = await pw('accountant123');
  const hSportsOffice = await pw('sports123');

  // ─── USERS ────────────────────────────────────────────────

  // 1. Student
  await prisma.user.create({
    data: {
      email: 'student@unc.edu.ph', name: 'Juan Dela Cruz',
      role: 'student', department: 'School of Computer and Information Sciences (SCIS)', passwordHash: hStudent,
    }
  });

  // 2. Faculty — Deans of Departments (Stage 2 approver)
  await prisma.user.create({ data: { email: 'dean.cs@unc.edu.ph', name: 'Dr. Roberto Cruz', role: 'faculty', subtype: 'dean', department: 'School of Computer and Information Sciences (SCIS)', passwordHash: hFaculty } });
  await prisma.user.create({ data: { email: 'dean.ea@unc.edu.ph', name: 'Dr. Maria Santos', role: 'faculty', subtype: 'dean', department: 'College of Engineering and Architecture', passwordHash: hFaculty } });
  await prisma.user.create({ data: { email: 'dean.ba@unc.edu.ph', name: 'Dr. Juan Reyes', role: 'faculty', subtype: 'dean', department: 'College of Business and Accountancy', passwordHash: hFaculty } });
  await prisma.user.create({ data: { email: 'dean.as@unc.edu.ph', name: 'Dr. Elena Gomez', role: 'faculty', subtype: 'dean', department: 'College of Arts and Sciences', passwordHash: hFaculty } });
  await prisma.user.create({ data: { email: 'dean.nur@unc.edu.ph', name: 'Dr. Clara Perez', role: 'faculty', subtype: 'dean', department: 'College of Nursing', passwordHash: hFaculty } });
  await prisma.user.create({ data: { email: 'dean.cje@unc.edu.ph', name: 'Dr. Antonio Luna', role: 'faculty', subtype: 'dean', department: 'College of Criminal Justice Education', passwordHash: hFaculty } });
  await prisma.user.create({ data: { email: 'dean.edu@unc.edu.ph', name: 'Dr. Jose Rizal', role: 'faculty', subtype: 'dean', department: 'College of Education', passwordHash: hFaculty } });
  await prisma.user.create({ data: { email: 'dean.law@unc.edu.ph', name: 'Atty. Roberto Mendoza', role: 'faculty', subtype: 'dean', department: 'School of Law', passwordHash: hFaculty } });
  await prisma.user.create({ data: { email: 'dean.ssns@unc.edu.ph', name: 'Dr. Lorna Villanueva', role: 'faculty', subtype: 'dean', department: 'School of Social and Natural Sciences (SSNS)', passwordHash: hFaculty } });
  await prisma.user.create({ data: { email: 'dean.jhs@unc.edu.ph', name: 'Mr. Carlos Mendoza', role: 'faculty', subtype: 'dean', department: 'Junior High School', passwordHash: hFaculty } });
  await prisma.user.create({ data: { email: 'dean.shs@unc.edu.ph', name: 'Ms. Teresa Aquino', role: 'faculty', subtype: 'dean', department: 'Senior High School', passwordHash: hFaculty } });
  await prisma.user.create({ data: { email: 'nstp.coordinator@unc.edu.ph', name: "Ma'am Glo (NSTP Coordinator)", role: 'faculty', subtype: 'coordinator', department: 'NSTP Office', passwordHash: hFaculty } });

  // 3. Faculty — SAC / Director of Student Affairs (Stage 2 approver)
  await prisma.user.create({
    data: {
      email: 'coordinator.sa@unc.edu.ph', name: 'Geo-Nell E. Rivera',
      role: 'faculty', subtype: 'sac', department: 'Office of Student Affairs', passwordHash: hFaculty,
    }
  });

  // 4. Venue Coordinator / GBMO Staff (Stage 3 approver)
  await prisma.user.create({
    data: {
      email: 'coord.sportspalace@unc.edu.ph', name: 'Ms. Ana Reyes',
      role: 'staff', subtype: 'venue_coordinator', department: 'Grounds & Buildings Management Office', passwordHash: hCoord,
    }
  });

  // 5. Admin — Grounds and Buildings Superintendent (Stage 4 approver)
  await prisma.user.create({
    data: {
      email: 'admin.gbmo@unc.edu.ph', name: 'Engr. Christian R. Encila',
      role: 'admin', subtype: 'gbmo', department: 'Grounds & Buildings Management Office', passwordHash: hAdmin,
    }
  });

  // 5b. Global Administrator (Super-User — manages everything incl. super-user assignments)
  await prisma.user.create({
    data: {
      email: 'global.admin@unc.edu.ph', name: 'UNC Global Administrator',
      role: 'admin', subtype: 'global_admin', department: 'Information and Communications Technology Office',
      isSuperUser: true, status: 'active', isVerified: true, passwordHash: hAdmin,
    }
  });

  // 5c. Property Office Custodian (encodes facilities & asset status)
  await prisma.user.create({
    data: {
      email: 'property.office@unc.edu.ph', name: 'Property Office Custodian',
      role: 'staff', subtype: 'property_office', department: 'Property & Supply Management Office',
      status: 'active', isVerified: true, passwordHash: hStaff,
    }
  });

  // 6. Staff — Sports Development Office (approver for Sports Palace only)
  await prisma.user.create({
    data: {
      email: 'sportsdev@unc.edu.ph', name: 'Sports Development Office',
      role: 'staff', subtype: 'sports_development_office', department: 'Sports Development Office', passwordHash: hSportsOffice,
    }
  });

  // 7. Admin — VP for Administration & Auxiliary Services (Stage 5 / Final approver)
  await prisma.user.create({
    data: {
      email: 'admin.vp@unc.edu.ph', name: 'Engr. Leon B. Palmiano IV',
      role: 'admin', subtype: 'vp_administration', department: 'Office of the VP for Administration & Auxiliary Services', passwordHash: hAdmin,
    }
  });

  // 8. Staff — Safety Officer (Stage 1 approver — Safety Compliance)
  await prisma.user.create({
    data: {
      email: 'safety.officer@unc.edu.ph', name: 'Erwin Oliver',
      role: 'staff', subtype: 'safety_officer', department: 'Safety & Security Office', passwordHash: hSafety,
    }
  });

  // 8. Staff — Chief Financial Officer (Payment Verification — Guest & Fundraising workflow)
  await prisma.user.create({
    data: {
      email: 'accountant@unc.edu.ph', name: 'Sheryl M. Bascuña',
      role: 'staff', subtype: 'accountant', department: 'Accounting Office', passwordHash: hAccountant,
    }
  });

  // ─── PERSONNEL STAFF (notification-only) ──────────────────

  // 9. Janitorial
  await prisma.user.create({
    data: {
      email: 'staff.janitorial@unc.edu.ph', name: 'Pedro Santos',
      role: 'staff', subtype: 'janitorial', department: 'Janitorial Services', passwordHash: hStaff,
    }
  });

  // 10. Security
  await prisma.user.create({
    data: {
      email: 'staff.security@unc.edu.ph', name: 'Restituto Funtanilla',
      role: 'staff', subtype: 'security', department: 'Security Office', passwordHash: hStaff,
    }
  });

  // 11. Electrician
  await prisma.user.create({
    data: {
      email: 'staff.electrician@unc.edu.ph', name: 'Herbert Odiamar',
      role: 'staff', subtype: 'electrician', department: 'Facilities & Maintenance', passwordHash: hStaff,
    }
  });

  // 12. Operator
  await prisma.user.create({
    data: {
      email: 'staff.operator@unc.edu.ph', name: 'Frank Operator',
      role: 'staff', subtype: 'operator', department: 'Technical Services', passwordHash: hStaff,
    }
  });

  // 13. ICT Technician (notification-only staff)
  await prisma.user.create({
    data: {
      email: 'staff.ict@unc.edu.ph', name: 'Lenny Technico',
      role: 'staff', subtype: 'ict_technician', department: 'ICT Services', passwordHash: hStaff,
    }
  });

  // 13b. ICT Head / Director (resource management for ICT equipment)
  await prisma.user.create({
    data: {
      email: 'ict.head@unc.edu.ph', name: 'Irvin Villanueva',
      role: 'staff', subtype: 'ict_head', department: 'Information and Communications Technology Office', passwordHash: hStaff,
    }
  });
  await prisma.user.create({
    data: {
      email: 'ict.tech@unc.edu.ph', name: 'Victor Sabroso',
      role: 'staff', subtype: 'ict_tech_head', department: 'ICT Technical Services', passwordHash: hStaff,
    }
  });

  // 14. Sound System Operator & Audio Room Signatory Alternate
  await prisma.user.create({
    data: {
      email: 'staff.sound@unc.edu.ph', name: 'Noel Bañola',
      role: 'staff', subtype: 'sound_operator', department: 'ICT Technical Unit', passwordHash: hStaff,
    }
  });

  // 15. Generator Set Operator
  await prisma.user.create({
    data: {
      email: 'staff.generator@unc.edu.ph', name: 'Romelo Corre',
      role: 'staff', subtype: 'generator_operator', department: 'Facilities & Maintenance', passwordHash: hStaff,
    }
  });

  // 16. Guests
  await prisma.user.create({
    data: {
      email: 'guest@example.com', name: 'Maria Clara Foundation',
      role: 'guest', department: 'External Organization', passwordHash: hGuest,
    }
  });
  await prisma.user.create({
    data: {
      email: 'events@nagacity.gov.ph', name: 'LGU Naga Event Office',
      role: 'guest', department: 'External Organization', passwordHash: await pw('password123'),
    }
  });

  // 17-21. Additional Faculty / Students
  await prisma.user.create({ data: { email: 'faculty.elem@unc.edu.ph', name: 'Mrs. Elem Teacher', role: 'faculty', subtype: 'regular', department: 'Elementary', passwordHash: hFaculty } });
  await prisma.user.create({ data: { email: 'faculty.jhs@unc.edu.ph', name: 'Mr. JHS Teacher', role: 'faculty', subtype: 'regular', department: 'Junior High School', passwordHash: hFaculty } });
  await prisma.user.create({ data: { email: 'faculty.shs@unc.edu.ph', name: 'Ms. SHS Teacher', role: 'faculty', subtype: 'regular', department: 'Senior High School', passwordHash: hFaculty } });
  await prisma.user.create({ data: { email: 'student.jhs@unc.edu.ph', name: 'JHS Student', role: 'student', subtype: '7-10th_grade', department: 'Junior High School', passwordHash: hStudent } });
  await prisma.user.create({ data: { email: 'student.shs@unc.edu.ph', name: 'SHS Student', role: 'student', subtype: '11-12th_grade', department: 'Senior High School', passwordHash: hStudent } });

  // 22. Organization Advisers & Pending Verification Student Officer Placeholders
  await prisma.user.create({
    data: {
      email: 'faculty.advisor@unc.edu.ph', name: 'Ms. Luisa M. Bautista',
      role: 'faculty', subtype: 'advisor', department: 'School of Computer and Information Sciences (SCIS)',
      organizations: JSON.stringify(['Association of Computer Studies Students (ACSS)']),
      passwordHash: hFaculty,
    }
  });
  await prisma.user.create({
    data: {
      email: 'adviser.glee@unc.edu.ph', name: 'Prof. Elena Villanueva',
      role: 'faculty', subtype: 'advisor', department: 'Office of Student Affairs',
      organizations: JSON.stringify(['UNC Glee Club']),
      passwordHash: hFaculty,
    }
  });
  await prisma.user.create({
    data: {
      email: 'adviser.usg@unc.edu.ph', name: 'Dr. Maria Santos',
      role: 'faculty', subtype: 'advisor', department: 'Office of Student Affairs',
      organizations: JSON.stringify(['University Student Government (USG)']),
      passwordHash: hFaculty,
    }
  });
  await prisma.user.create({
    data: {
      email: 'staff.amsco@unc.edu.ph', name: 'AMSCO Representative',
      role: 'staff', subtype: 'head_of_staff', department: 'AMSCO Office',
      passwordHash: hStaff,
    }
  });
  await prisma.user.create({
    data: {
      email: 'pending.officer@unc.edu.ph', name: 'Andrea Mae Torres',
      role: 'student', subtype: 'college', department: 'School of Computer and Information Sciences (SCIS)',
      idNumber: '24-00891',
      organizations: JSON.stringify(['Association of Computer Studies Students (ACSS) (President)']),
      isVerified: false,
      passwordHash: hStudent,
    }
  });

  console.log('✅ Users seeded (all department deans, unit heads, advisers & pending org officer placeholder)');

  // ─── FACILITIES ────────────────────────────────────────────
  const toAmenityJson = (names) =>
    JSON.stringify(names.map((name) => ({ name, available: true })));

  const facilitiesData = [
    { name: 'Sports Palace', type: 'sports', capacity: 1500, rentalFee: 5000, facilityStatus: 'available', socialMediaUrl: 'https://www.facebook.com/uncnagacity', description: 'The university\'s primary indoor sports and event venue, suited to major athletic competitions, tournaments, assemblies, and other large campus gatherings. The gymnasium includes a basketball court, spectator bleachers, scoreboard, 6 Mako fans, and PA system. Reservations require approval from both GBMO and the Sports Development Office.', amenities: toAmenityJson(['Hanging Speakers', 'Integrated Sound System', 'LED Wall', 'Mako Fans', 'Shotclocks', 'Scoreboards', 'Basketball Rings', 'Flat Screen TV', 'Permanent Stage']), imageUrl: '/venues/sports-palace.png' },
    { name: 'Covered Court A', type: 'sports', capacity: 300, rentalFee: 1500, facilityStatus: 'available', socialMediaUrl: 'https://www.facebook.com/uncnagacity', description: 'A covered outdoor court (near the gate) for basketball, volleyball, physical education classes, intramurals, and medium-sized campus activities (300 max; up to 1,000 when combined with Court B). Reservations require Sports Development Office co-approval.', amenities: toAmenityJson(['Basketball Rings', 'Bleacher Set', 'Stage', 'Scoreboard']), imageUrl: 'https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=800&q=80' },
    { name: 'Covered Court B', type: 'sports', capacity: 500, rentalFee: 1500, facilityStatus: 'available', socialMediaUrl: 'https://www.facebook.com/uncnagacity', description: 'A second covered outdoor court (volleyball side) for basketball, volleyball, physical education, intramurals, and court-based activities (500 max; up to 1,000 when merged with Court A). Reservations require Sports Development Office co-approval.', amenities: toAmenityJson(['Basketball Rings', 'Bleacher Set', 'Stage', 'Scoreboard']), imageUrl: 'https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=800&q=80' },
    { name: 'Student Pavilion', type: 'events', capacity: 400, rentalFee: 3500, facilityStatus: 'available', socialMediaUrl: 'https://www.facebook.com/uncnagacity', description: 'An event gathering space (reclassified from sports facilities under Event Spaces) for student organization assemblies, rehearsals, and cultural gatherings. Features 8 Aeratron fans, 4 ceiling fans, flood lights, 1 Mako fan, and 14 allotted Pavilion tables.', amenities: toAmenityJson(['Aeratron Fans', 'Ceiling Fans', 'Flood Lights & Fluorescent Lights', 'Mako Fan', 'Permanent Stage', 'Whiteboard']), imageUrl: 'https://images.unsplash.com/photo-1576226132717-578d65507ff2?auto=format&fit=crop&w=800&q=80' },
    { name: 'Chapel', type: 'events', capacity: 300, rentalFee: 2000, facilityStatus: 'available', socialMediaUrl: 'https://www.facebook.com/uncnagacity', description: 'A dedicated campus worship and reflection space for religious services, prayer gatherings, baccalaureate masses, and other solemn university occasions. The chapel is arranged around an altar with pew seating and includes a sound system.', amenities: toAmenityJson(['Wall Speakers', 'Microphone', 'Integrated Sound System', 'Stand Fans', 'Industrial Fans', 'Wall Fans', 'Fixed Church Pews']), imageUrl: 'https://images.unsplash.com/photo-1437604537894-3a52c3c1264c?auto=format&fit=crop&w=800&q=80' },
    { name: 'Social Hall', type: 'events', capacity: 150, rentalFee: 2500, facilityStatus: 'available', socialMediaUrl: 'https://www.facebook.com/uncnagacity', description: 'A flexible air-conditioned indoor venue (~150 monoblock capacity) for seminars, conferences, orientations, banquets, and formal university functions. Supports built-in Aeratron fans, air conditioning, stage, and LED wall setups.', amenities: toAmenityJson(['Built-in Stage', 'Air-conditioning Units', 'Dedicated Rostrum [RP]']), imageUrl: 'https://images.unsplash.com/photo-1519167758481-83f550bb49b3?auto=format&fit=crop&w=800&q=80' },
    { name: 'AVR / E-Library', type: 'academic', capacity: 100, rentalFee: 1200, facilityStatus: 'available', socialMediaUrl: 'https://www.facebook.com/uncnagacity', description: 'An audio-visual learning room for lectures, film screenings, multimedia presentations, and academic discussions. Theater-style seating focuses attention on the front presentation area, while the high-definition projector and surround-sound system support media.', amenities: toAmenityJson(['Air-Conditioning Units', 'Wall Fans', 'Reading Tables & Chairs', 'Assigned Security Personnel']), imageUrl: 'https://images.unsplash.com/photo-1517502884422-41eaead166d4?auto=format&fit=crop&w=800&q=80' },
    { name: 'AVR-EA', type: 'academic', capacity: 80, rentalFee: 1000, facilityStatus: 'available', socialMediaUrl: 'https://www.facebook.com/uncnagacity', description: 'A smaller audio-visual room for classes, meetings, lectures, and presentations that need a focused indoor setting with projector, whiteboard, theater seating, and air conditioning.', amenities: toAmenityJson(['Projector', 'Whiteboard', 'Theater seating', 'Air conditioning']), imageUrl: 'https://images.unsplash.com/photo-1517502884422-41eaead166d4?auto=format&fit=crop&w=800&q=80' },
    { name: 'Dance Studio', type: 'academic', capacity: 40, rentalFee: 800, facilityStatus: 'available', socialMediaUrl: 'https://www.facebook.com/uncnagacity', description: 'A studio for dance rehearsals, movement practice, choreography, and physical education activities in an air-conditioned setting with wall mirrors, hardwood flooring, and sound system.', amenities: toAmenityJson(['Wall mirrors', 'Hardwood flooring', 'Sound system', 'Air conditioning']), imageUrl: 'https://images.unsplash.com/photo-1549887552-cb1071d3e5ca?auto=format&fit=crop&w=800&q=80' },
  ];
  for (const f of facilitiesData) {
    await prisma.facility.create({ data: f });
  }
  console.log(`✅ Facilities seeded: ${facilitiesData.length} venues`);

  // ─── RESOURCES (from GBM Sheet UNC-FM-GB-25 & Interviews) ───────────────
  // Section III – Resources Needed (Physical)
  // Section IV  – ICT Resources
  const resourcesData = [
    // ICT Resources (Section IV) — managed by ICT Director & Technical Unit (1-day advance notice)
    { name: 'Sound System', category: 'ict', quantity: 2, condition: 'good', location: 'Audio Room (Noel Bañola)', managedBy: 'ict', minStockAlert: 1, notes: 'ICT Technical Unit — 1-day advance notice required' },
    { name: 'Microphone (Wireless)', category: 'ict', quantity: 10, condition: 'good', location: 'Audio Room (Noel Bañola)', managedBy: 'ict', minStockAlert: 2 },
    { name: 'Computer', category: 'ict', quantity: 4, condition: 'good', location: 'ICT Network & Comm.', managedBy: 'ict', minStockAlert: 1, notes: 'Managed by Network & Communications (Alan Catindig)' },
    { name: 'Printer', category: 'ict', quantity: 3, condition: 'good', location: 'ICT Office', managedBy: 'ict', minStockAlert: 1 },
    { name: 'Multi-Media Projector', category: 'ict', quantity: 2, condition: 'good', location: 'ICT Technical Unit', managedBy: 'ict', minStockAlert: 1, notes: '2 ICT service projectors; 1-day advance notice required' },
    { name: 'Projection Screen', category: 'ict', quantity: 4, condition: 'good', location: 'AV Storage Room', managedBy: 'ict', minStockAlert: 1 },
    { name: 'LED Wall', category: 'ict', quantity: 1, condition: 'good', location: 'Audio Room / NSTP', managedBy: 'ict', isShareable: true, minStockAlert: 1, notes: "Owned & approved by NSTP (Ma'am Glo); operated by ICT Technical; Social Hall & Sports Palace only" },

    // Resources Needed (Section III — physical, single-count) — managed by GBMO
    { name: 'Philippine Flag', category: 'physical', quantity: 1, condition: 'good', location: 'GBMO Office', managedBy: 'gbmo', notes: '1 set remaining (formerly 3 sets)' },
    { name: 'UNC Flag', category: 'physical', quantity: 1, condition: 'good', location: 'GBMO Office', managedBy: 'gbmo', notes: '1 set remaining (formerly 3 sets)' },
    { name: 'Rostrum', category: 'physical', quantity: 3, condition: 'good', location: 'GBMO Warehouse', managedBy: 'gbmo', notes: "1 available glass rostrum (1 exclusive to President's Office) + 2 wooden rostrums" },
    { name: 'Red Carpet', category: 'physical', quantity: 2, condition: 'good', location: 'GBMO Warehouse', managedBy: 'gbmo' },
    { name: 'Standby Generator', category: 'physical', quantity: 2, condition: 'good', location: 'Engineering / New Bldg', managedBy: 'gbmo', notes: '2 Engineering gensets (w/ backup), 1 New Bldg genset; auto-includes Generator Operator (signatory: Engr. Badiola)' },
    { name: 'Aeratron', category: 'physical', quantity: 3, condition: 'good', location: 'Social Hall / Pavilion', managedBy: 'gbmo', notes: 'Installed/exclusive to Social Hall & Student Pavilion' },

    // Resources Needed (Section III — quantity-based) — managed by GBMO
    { name: 'Air Conditioner', category: 'physical', quantity: 8, condition: 'good', location: 'Social Hall / AVR', managedBy: 'gbmo', minStockAlert: 2, notes: 'Available only in Social Hall and enclosed air-conditioned rooms' },
    { name: 'Air Cooler', category: 'physical', quantity: 10, condition: 'good', location: 'GBMO Warehouse', managedBy: 'gbmo', minStockAlert: 2 },
    { name: 'Mako Fan', category: 'physical', quantity: 7, condition: 'good', location: 'Sports Palace (6) / Pavilion (1)', managedBy: 'gbmo', minStockAlert: 2, notes: 'Exclusive to Sports Palace (6) and Student Pavilion (1)' },
    { name: 'Display Boards', category: 'physical', quantity: 36, condition: 'good', location: 'GBMO Warehouse', managedBy: 'gbmo', minStockAlert: 4 },
    { name: 'Pavilion Table', category: 'physical', quantity: 14, condition: 'good', location: 'GBMO / Pavilion', managedBy: 'gbmo', minStockAlert: 4, notes: '28 total owned; 14 allotted exclusively to Pavilion, capped at 14 for general lending' },
    { name: 'Monobloc Chairs', category: 'physical', quantity: 1000, condition: 'fair', location: 'GBMO Warehouse', managedBy: 'gbmo', minStockAlert: 50, notes: 'Capped at 1,000 max per request (GBMO policy)' },
    { name: 'Long Table', category: 'physical', quantity: 0, condition: 'out_of_service', location: 'N/A (Computer & Eng. Labs)', managedBy: 'gbmo', minStockAlert: 0, notes: 'Discontinued by GBMO — borrow directly from Computer Labs or Engineering Labs' },
  ];
  for (const r of resourcesData) {
    await prisma.resource.create({ data: r });
  }
  console.log(`✅ Resources seeded: ${resourcesData.length} items`);

  // Real directory data: interviewed staff names, verified rental fees, labs/lobbies/grounds & OSA 2026-2027 organizations
  await syncDirectory(prisma);

  console.log('\n🎉 Database seeding completed successfully!');
  console.log('\n📋 Demo Credentials:');
  console.log('════════════════════════════════════════════════════════════════════════');
  console.log('  STUDENTS');
  console.log('  College Student:                    student@unc.edu.ph / student123');
  console.log('  JHS Student:                        student.jhs@unc.edu.ph / student123');
  console.log('  SHS Student:                        student.shs@unc.edu.ph / student123');
  console.log('');
  console.log('  FACULTY (Stage 2 approvers — Dean/Department Head)');
  console.log('  Dean of CS:                         dean.cs@unc.edu.ph / faculty123');
  console.log('  SAC / Dean of Student Affairs:      coordinator.sa@unc.edu.ph / faculty123');
  console.log('  Elem Faculty:                       faculty.elem@unc.edu.ph / faculty123');
  console.log('  JHS Faculty:                        faculty.jhs@unc.edu.ph / faculty123');
  console.log('  SHS Faculty:                        faculty.shs@unc.edu.ph / faculty123');
  console.log('  Advisor (Notification only):        faculty.advisor@unc.edu.ph / faculty123');
  console.log('');
  console.log('  STAFF — Safety Officer (Stage 1 approver — Safety Compliance)');
  console.log('  Safety Officer:                     safety.officer@unc.edu.ph / safety123');
  console.log('');
  console.log('  STAFF — Sports Development Office (Sports Palace Co-Approval)');
  console.log('  Sports Development Office:          sportsdev@unc.edu.ph / sports123');
  console.log('');
  console.log('  STAFF — Venue Coordinator / GBMO Staff (Stage 3 approver)');
  console.log('  Venue Coordinator:                  coord.sportspalace@unc.edu.ph / coord123');
  console.log('');
  console.log('  STAFF — Chief Financial Officer (Guest & Fundraising payment verification)');
  console.log('  Chief Financial Officer:            accountant@unc.edu.ph / accountant123');
  console.log('');
  console.log('  STAFF — Personnel (notification-only)');
  console.log('  Janitorial:                         staff.janitorial@unc.edu.ph / staff123');
  console.log('  Security:                           staff.security@unc.edu.ph / staff123');
  console.log('  Electrician:                        staff.electrician@unc.edu.ph / staff123');
  console.log('  Operator:                           staff.operator@unc.edu.ph / staff123');
  console.log('  ICT Technician:                     staff.ict@unc.edu.ph / staff123');
  console.log('  ICT Head (Resource Mgmt):           ict.head@unc.edu.ph / staff123');
  console.log('  Sound System Operator:              staff.sound@unc.edu.ph / staff123');
  console.log('  Generator Set Operator:             staff.generator@unc.edu.ph / staff123');
  console.log('');
  console.log('  ADMIN — Grounds and Buildings Superintendent (Stage 4)');
  console.log('  GBMO Admin:                         admin.gbmo@unc.edu.ph / admin123');
  console.log('');
  console.log('  ADMIN — VP for Administration & Auxiliary Services (Stage 5 / Final)');
  console.log('  VP Admin:                           admin.vp@unc.edu.ph / admin123');
  console.log('');
  console.log('  GUEST');
  console.log('  Guest (External):                   guest@example.com / guest123');
  console.log('  Guest (LGU Naga):                   events@nagacity.gov.ph / password123');
  console.log('════════════════════════════════════════════════════════════════════════');
}

main()
  .catch((e) => { console.error('❌ Seed error:', e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
