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
  const hStudent  = await pw('student123');
  const hFaculty  = await pw('faculty123');
  const hAdmin    = await pw('admin123');
  const hGuest    = await pw('guest123');
  const hStaff    = await pw('staff123');
  const hCoord    = await pw('coord123');
  const hSafety   = await pw('safety123');
  const hAccountant = await pw('accountant123');
  const hSportsOffice = await pw('sports123');

  // ─── USERS ────────────────────────────────────────────────

  // 1. Student
  await prisma.user.create({ data: {
    email: 'student@unc.edu.ph', name: 'Juan Dela Cruz',
    role: 'student', department: 'School of Computer and Information Sciences (SCIS)', passwordHash: hStudent,
  }});

  // 2. Faculty — Deans of Departments (Stage 2 approver)
  await prisma.user.create({ data: { email: 'dean.cs@unc.edu.ph', name: 'Dr. Roberto Cruz', role: 'faculty', subtype: 'dean', department: 'School of Computer and Information Sciences (SCIS)', passwordHash: hFaculty }});
  await prisma.user.create({ data: { email: 'dean.ea@unc.edu.ph', name: 'Dr. Maria Santos', role: 'faculty', subtype: 'dean', department: 'College of Engineering and Architecture', passwordHash: hFaculty }});
  await prisma.user.create({ data: { email: 'dean.ba@unc.edu.ph', name: 'Dr. Juan Reyes', role: 'faculty', subtype: 'dean', department: 'College of Business and Accountancy', passwordHash: hFaculty }});
  await prisma.user.create({ data: { email: 'dean.as@unc.edu.ph', name: 'Dr. Elena Gomez', role: 'faculty', subtype: 'dean', department: 'College of Arts and Sciences', passwordHash: hFaculty }});
  await prisma.user.create({ data: { email: 'dean.nur@unc.edu.ph', name: 'Dr. Clara Perez', role: 'faculty', subtype: 'dean', department: 'College of Nursing', passwordHash: hFaculty }});
  await prisma.user.create({ data: { email: 'dean.cje@unc.edu.ph', name: 'Dr. Antonio Luna', role: 'faculty', subtype: 'dean', department: 'College of Criminal Justice Education', passwordHash: hFaculty }});
  await prisma.user.create({ data: { email: 'dean.edu@unc.edu.ph', name: 'Dr. Jose Rizal', role: 'faculty', subtype: 'dean', department: 'College of Education', passwordHash: hFaculty }});
  await prisma.user.create({ data: { email: 'dean.law@unc.edu.ph', name: 'Atty. Roberto Mendoza', role: 'faculty', subtype: 'dean', department: 'School of Law', passwordHash: hFaculty }});
  await prisma.user.create({ data: { email: 'dean.ssns@unc.edu.ph', name: 'Dr. Lorna Villanueva', role: 'faculty', subtype: 'dean', department: 'School of Social and Natural Sciences (SSNS)', passwordHash: hFaculty }});
  await prisma.user.create({ data: { email: 'dean.jhs@unc.edu.ph', name: 'Mr. Carlos Mendoza', role: 'faculty', subtype: 'dean', department: 'Junior High School', passwordHash: hFaculty }});
  await prisma.user.create({ data: { email: 'dean.shs@unc.edu.ph', name: 'Ms. Teresa Aquino', role: 'faculty', subtype: 'dean', department: 'Senior High School', passwordHash: hFaculty }});
  await prisma.user.create({ data: { email: 'nstp.coordinator@unc.edu.ph', name: 'NSTP Coordinator', role: 'faculty', subtype: 'coordinator', department: 'NSTP Office', passwordHash: hFaculty }});

  // 3. Faculty — SAC / Dean of Student Affairs (Stage 2 approver)
  await prisma.user.create({ data: {
    email: 'coordinator.sa@unc.edu.ph', name: 'Dr. Maria Santos',
    role: 'faculty', subtype: 'sac', department: 'Office of Student Affairs', passwordHash: hFaculty,
  }});

  // 4. Venue Coordinator / GBMO Staff (Stage 3 approver)
  await prisma.user.create({ data: {
    email: 'coord.sportspalace@unc.edu.ph', name: 'Ms. Ana Reyes',
    role: 'staff', subtype: 'venue_coordinator', department: 'Grounds & Buildings Management Office', passwordHash: hCoord,
  }});

  // 5. Admin — Grounds and Buildings Superintendent (Stage 4 approver)
  await prisma.user.create({ data: {
    email: 'admin.gbmo@unc.edu.ph', name: 'Engr. Christian R. Encila',
    role: 'admin', subtype: 'gbmo', department: 'Grounds & Buildings Management Office', passwordHash: hAdmin,
  }});

  // 5b. Global Administrator (Super-User — manages everything incl. super-user assignments)
  await prisma.user.create({ data: {
    email: 'global.admin@unc.edu.ph', name: 'UNC Global Administrator',
    role: 'admin', subtype: 'global_admin', department: 'Information and Communications Technology Office',
    isSuperUser: true, status: 'active', isVerified: true, passwordHash: hAdmin,
  }});

  // 5c. Property Office Custodian (encodes facilities & asset status)
  await prisma.user.create({ data: {
    email: 'property.office@unc.edu.ph', name: 'Property Office Custodian',
    role: 'staff', subtype: 'property_office', department: 'Property & Supply Management Office',
    status: 'active', isVerified: true, passwordHash: hStaff,
  }});

  // 6. Staff — Sports Development Office (approver for Sports Palace only)
  await prisma.user.create({ data: {
    email: 'sportsdev@unc.edu.ph', name: 'Sports Development Office',
    role: 'staff', subtype: 'sports_development_office', department: 'Sports Development Office', passwordHash: hSportsOffice,
  }});

  // 7. Admin — VP for Administration & Auxiliary Services (Stage 5 / Final approver)
  await prisma.user.create({ data: {
    email: 'admin.vp@unc.edu.ph', name: 'Engr. Leon B. Palmiano IV',
    role: 'admin', subtype: 'vp_administration', department: 'Office of the VP for Administration & Auxiliary Services', passwordHash: hAdmin,
  }});

  // 8. Staff — Safety Officer (Stage 1 approver — Safety Compliance)
  await prisma.user.create({ data: {
    email: 'safety.officer@unc.edu.ph', name: 'Mr. Roy Segurado',
    role: 'staff', subtype: 'safety_officer', department: 'Safety & Security Office', passwordHash: hSafety,
  }});

  // 8. Staff — Chief Financial Officer (Payment Verification — Guest & Fundraising workflow)
  await prisma.user.create({ data: {
    email: 'accountant@unc.edu.ph', name: 'Sheryl M. Bascuña',
    role: 'staff', subtype: 'accountant', department: 'Accounting Office', passwordHash: hAccountant,
  }});

  // ─── PERSONNEL STAFF (notification-only) ──────────────────

  // 9. Janitorial
  await prisma.user.create({ data: {
    email: 'staff.janitorial@unc.edu.ph', name: 'Pedro Santos',
    role: 'staff', subtype: 'janitorial', department: 'Janitorial Services', passwordHash: hStaff,
  }});

  // 10. Security
  await prisma.user.create({ data: {
    email: 'staff.security@unc.edu.ph', name: 'Sgt. Ramon dela Cruz',
    role: 'staff', subtype: 'security', department: 'Security Office', passwordHash: hStaff,
  }});

  // 11. Electrician
  await prisma.user.create({ data: {
    email: 'staff.electrician@unc.edu.ph', name: 'Mario Electricista',
    role: 'staff', subtype: 'electrician', department: 'Facilities & Maintenance', passwordHash: hStaff,
  }});

  // 12. Operator
  await prisma.user.create({ data: {
    email: 'staff.operator@unc.edu.ph', name: 'Frank Operator',
    role: 'staff', subtype: 'operator', department: 'Technical Services', passwordHash: hStaff,
  }});

  // 13. ICT Technician (notification-only staff)
  await prisma.user.create({ data: {
    email: 'staff.ict@unc.edu.ph', name: 'Lenny Technico',
    role: 'staff', subtype: 'ict_technician', department: 'ICT Services', passwordHash: hStaff,
  }});

  // 13b. ICT Head (resource management for ICT equipment)
  await prisma.user.create({ data: {
    email: 'ict.head@unc.edu.ph', name: 'Ronald G. Delos Santos',
    role: 'staff', subtype: 'ict_head', department: 'Information and Communications Technology Office', passwordHash: hStaff,
  }});

  // 14. Sound System Operator
  await prisma.user.create({ data: {
    email: 'staff.sound@unc.edu.ph', name: 'Ricky Soundman',
    role: 'staff', subtype: 'sound_operator', department: 'Technical Services', passwordHash: hStaff,
  }});

  // 15. Generator Set Operator
  await prisma.user.create({ data: {
    email: 'staff.generator@unc.edu.ph', name: 'Greg Genset',
    role: 'staff', subtype: 'generator_operator', department: 'Facilities & Maintenance', passwordHash: hStaff,
  }});

  // 16. Guests
  await prisma.user.create({ data: {
    email: 'guest@example.com', name: 'Maria Clara Foundation',
    role: 'guest', department: 'External Organization', passwordHash: hGuest,
  }});
  await prisma.user.create({ data: {
    email: 'events@nagacity.gov.ph', name: 'LGU Naga Event Office',
    role: 'guest', department: 'External Organization', passwordHash: await pw('password123'),
  }});

  // 17-21. Additional Faculty / Students
  await prisma.user.create({ data: { email: 'faculty.elem@unc.edu.ph', name: 'Mrs. Elem Teacher', role: 'faculty', subtype: 'regular', department: 'Elementary', passwordHash: hFaculty }});
  await prisma.user.create({ data: { email: 'faculty.jhs@unc.edu.ph',  name: 'Mr. JHS Teacher',  role: 'faculty', subtype: 'regular', department: 'Junior High School', passwordHash: hFaculty }});
  await prisma.user.create({ data: { email: 'faculty.shs@unc.edu.ph',  name: 'Ms. SHS Teacher',  role: 'faculty', subtype: 'regular', department: 'Senior High School', passwordHash: hFaculty }});
  await prisma.user.create({ data: { email: 'student.jhs@unc.edu.ph',  name: 'JHS Student',       role: 'student', subtype: '7-10th_grade',  department: 'Junior High School', passwordHash: hStudent }});
  await prisma.user.create({ data: { email: 'student.shs@unc.edu.ph',  name: 'SHS Student',       role: 'student', subtype: '11-12th_grade', department: 'Senior High School', passwordHash: hStudent }});

  // 22. Organization Advisers & Pending Verification Student Officer Placeholders
  await prisma.user.create({ data: {
    email: 'faculty.advisor@unc.edu.ph', name: 'Ms. Luisa M. Bautista',
    role: 'faculty', subtype: 'advisor', department: 'School of Computer and Information Sciences (SCIS)',
    organizations: JSON.stringify(['Association of Computer Studies Students (ACSS)']),
    passwordHash: hFaculty,
  }});
  await prisma.user.create({ data: {
    email: 'adviser.glee@unc.edu.ph', name: 'Prof. Elena Villanueva',
    role: 'faculty', subtype: 'advisor', department: 'Office of Student Affairs',
    organizations: JSON.stringify(['UNC Glee Club']),
    passwordHash: hFaculty,
  }});
  await prisma.user.create({ data: {
    email: 'adviser.usg@unc.edu.ph', name: 'Dr. Maria Santos',
    role: 'faculty', subtype: 'advisor', department: 'Office of Student Affairs',
    organizations: JSON.stringify(['University Student Government (USG)']),
    passwordHash: hFaculty,
  }});
  await prisma.user.create({ data: {
    email: 'staff.amsco@unc.edu.ph', name: 'AMSCO Representative',
    role: 'staff', subtype: 'head_of_staff', department: 'AMSCO Office',
    passwordHash: hStaff,
  }});
  await prisma.user.create({ data: {
    email: 'pending.officer@unc.edu.ph', name: 'Andrea Mae Torres',
    role: 'student', subtype: 'college', department: 'School of Computer and Information Sciences (SCIS)',
    idNumber: '24-00891',
    organizations: JSON.stringify(['Association of Computer Studies Students (ACSS) (President)']),
    isVerified: false,
    passwordHash: hStudent,
  }});

  console.log('✅ Users seeded (all department deans, unit heads, advisers & pending org officer placeholder)');

  // Real directory data: interviewed staff names + OSA 2026-2027 organizations (adviser/president accounts + rosters)
  await syncDirectory(prisma);

  // ─── FACILITIES ────────────────────────────────────────────
  const facilitiesData = [
    { name: 'Sports Palace',    type: 'sports',   capacity: 3000, rentalFee: 5000, facilityStatus: 'available', description: 'The university\'s primary indoor sports and event venue, suited to major athletic competitions, tournaments, assemblies, and other large campus gatherings. The gymnasium includes a basketball court, spectator bleachers, scoreboard, and PA system. Event layouts, equipment access, and availability are subject to venue coordination. Reservations require approval from both GBMO and the Sports Development Office.', amenities: 'Basketball court, Bleachers, Scoreboard, PA System', imageUrl: '/venues/sports-palace.png' },
    { name: 'Covered Court A',  type: 'sports',   capacity: 500,  rentalFee: 1500, facilityStatus: 'available', description: 'A covered outdoor court for basketball, volleyball, physical education classes, intramurals, and medium-sized campus activities. Its court layout and concrete flooring support active recreation and sports use, with basketball hoops and a volleyball net available. Applicants should include setup needs and intended use in their request; equipment and court configuration are subject to availability.', amenities: 'Basketball hoops, Volleyball net, Concrete flooring', imageUrl: 'https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=800&q=80' },
    { name: 'Covered Court B',  type: 'sports',   capacity: 500,  rentalFee: 1500, facilityStatus: 'available', description: 'A second covered outdoor court for basketball, volleyball, physical education, intramurals, and other court-based activities. It provides an alternative to Covered Court A when schedules or event plans require a separate venue. The space has basketball hoops, a volleyball net, and concrete flooring; requested setup and equipment are subject to availability.', amenities: 'Basketball hoops, Volleyball net, Concrete flooring', imageUrl: 'https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=800&q=80' },
    { name: 'Student Pavilion', type: 'sports',   capacity: 200,  rentalFee: 3500, facilityStatus: 'available', description: 'An open-air gathering space for student organization activities, rehearsals, informal presentations, and small campus events. The pavilion offers an adaptable open area, benches, and electrical outlets for basic event needs. As an outdoor venue, it is best suited to activities that can accommodate open-air conditions; organizers should describe their layout and power requirements when requesting the space.', amenities: 'Open space, Electrical outlets, Benches', imageUrl: 'https://images.unsplash.com/photo-1576226132717-578d65507ff2?auto=format&fit=crop&w=800&q=80' },
    { name: 'Chapel',           type: 'events',   capacity: 300,  rentalFee: 2000, facilityStatus: 'available', description: 'A dedicated campus worship and reflection space for religious services, prayer gatherings, baccalaureate masses, and other solemn university occasions. The chapel is arranged around an altar with pew seating and includes a sound system. Activities should respect the venue\'s religious purpose, and any changes to seating or service setup should be coordinated in advance.', amenities: 'Altar, Pews, Sound system', imageUrl: 'https://images.unsplash.com/photo-1437604537894-3a52c3c1264c?auto=format&fit=crop&w=800&q=80' },
    { name: 'Social Hall',      type: 'events',   capacity: 250,  rentalFee: 2500, facilityStatus: 'available', description: 'A flexible indoor venue for seminars, conferences, orientations, banquets, and formal university functions. The hall includes a stage and projector screen for presentations, banquet tables for arranged seating or dining, and a professional sound system. Air conditioning supports longer programs. Include the expected attendance and preferred room arrangement in the reservation request so the setup can be coordinated.', amenities: 'Stage, Banquet tables, Projector screen, Professional sound system, Air conditioning', imageUrl: 'https://images.unsplash.com/photo-1519167758481-83f550bb49b3?auto=format&fit=crop&w=800&q=80' },
    { name: 'AVR / E-Library',  type: 'academic', capacity: 100,  rentalFee: 1200, facilityStatus: 'available', description: 'An audio-visual learning room for lectures, film screenings, multimedia presentations, and academic discussions. Theater-style seating focuses attention on the front presentation area, while the high-definition projector and surround-sound system support video and other media. The room is air-conditioned. Specify any presentation or playback requirements when booking so equipment compatibility can be confirmed.', amenities: 'High-definition projector, Surround sound, Theater seating, Air conditioning', imageUrl: 'https://images.unsplash.com/photo-1517502884422-41eaead166d4?auto=format&fit=crop&w=800&q=80' },
    { name: 'AVR-EA',           type: 'academic', capacity: 80,   rentalFee: 1000, facilityStatus: 'available', description: 'A smaller audio-visual room for classes, meetings, lectures, and presentations that need a focused indoor setting. The space includes a projector and whiteboard for instruction, theater-style seating for attendees, and air conditioning. It is suitable for groups that do not require the larger AVR / E-Library; include presentation setup needs in the booking request.', amenities: 'Projector, Whiteboard, Theater seating, Air conditioning', imageUrl: 'https://images.unsplash.com/photo-1517502884422-41eaead166d4?auto=format&fit=crop&w=800&q=80' },
    { name: 'Dance Studio',     type: 'academic', capacity: 40,   rentalFee: 800,  facilityStatus: 'available', description: 'A studio for dance rehearsals, movement practice, choreography, and physical education activities in a smaller group setting. Wall mirrors support technique and formation practice, while the hardwood flooring and sound system accommodate movement and music-based sessions. The studio is air-conditioned. Users should plan for indoor footwear and confirm any equipment or room-setup requirements ahead of time.', amenities: 'Wall mirrors, Hardwood flooring, Sound system, Air conditioning', imageUrl: 'https://images.unsplash.com/photo-1549887552-cb1071d3e5ca?auto=format&fit=crop&w=800&q=80' },
  ];
  for (const f of facilitiesData) {
    await prisma.facility.create({ data: f });
  }
  console.log(`✅ Facilities seeded: ${facilitiesData.length} venues`);

  // ─── RESOURCES (from GBM Sheet UNC-FM-GB-25) ───────────────
  // Section III – Resources Needed (Physical)
  // Section IV  – ICT Resources
  const resourcesData = [
    // ICT Resources (Section IV) — managed by ICT Head
    { name: 'Sound System',             category: 'ict',      quantity: 2,   condition: 'good', location: 'AV Storage Room',   managedBy: 'ict', minStockAlert: 1 },
    { name: 'Microphone (Wireless)',     category: 'ict',      quantity: 10,  condition: 'good', location: 'AV Storage Room',   managedBy: 'ict', minStockAlert: 2 },
    { name: 'Computer',                 category: 'ict',      quantity: 4,   condition: 'good', location: 'ICT Office',         managedBy: 'ict', minStockAlert: 1 },
    { name: 'Printer',                  category: 'ict',      quantity: 3,   condition: 'good', location: 'ICT Office',         managedBy: 'ict', minStockAlert: 1 },
    { name: 'Multi-Media Projector',    category: 'ict',      quantity: 5,   condition: 'good', location: 'AV Storage Room',   managedBy: 'ict', minStockAlert: 1 },
    { name: 'Projection Screen',        category: 'ict',      quantity: 4,   condition: 'good', location: 'AV Storage Room',   managedBy: 'ict', minStockAlert: 1 },
    { name: 'LED Wall',                 category: 'ict',      quantity: 1,   condition: 'good', location: 'Main Auditorium',   managedBy: 'ict', minStockAlert: 1 },

    // Resources Needed (Section III — physical, single-count) — managed by GBMO
    { name: 'Philippine Flag',          category: 'physical', quantity: 2,   condition: 'good', location: 'GBMO Office',       managedBy: 'gbmo' },
    { name: 'UNC Flag',                 category: 'physical', quantity: 3,   condition: 'good', location: 'GBMO Office',       managedBy: 'gbmo' },
    { name: 'Rostrum',                  category: 'physical', quantity: 2,   condition: 'good', location: 'GBMO Warehouse',    managedBy: 'gbmo' },
    { name: 'Red Carpet',               category: 'physical', quantity: 2,   condition: 'good', location: 'GBMO Warehouse',    managedBy: 'gbmo' },
    { name: 'Standby Generator',        category: 'physical', quantity: 2,   condition: 'good', location: 'GBMO Warehouse',    managedBy: 'gbmo' },
    { name: 'Aeratron',                 category: 'physical', quantity: 3,   condition: 'good', location: 'GBMO Warehouse',    managedBy: 'gbmo' },

    // Resources Needed (Section III — quantity-based) — managed by GBMO
    { name: 'Air Conditioner',          category: 'quantity', quantity: 8,   condition: 'good', location: 'GBMO Warehouse',    managedBy: 'gbmo', minStockAlert: 2 },
    { name: 'Air Cooler',               category: 'quantity', quantity: 10,  condition: 'good', location: 'GBMO Warehouse',    managedBy: 'gbmo', minStockAlert: 2 },
    { name: 'Mako Fan',                 category: 'quantity', quantity: 15,  condition: 'good', location: 'GBMO Warehouse',    managedBy: 'gbmo', minStockAlert: 3 },
    { name: 'Display Boards',           category: 'quantity', quantity: 12,  condition: 'good', location: 'GBMO Warehouse',    managedBy: 'gbmo', minStockAlert: 2 },
    { name: 'Pavilion Table',           category: 'quantity', quantity: 20,  condition: 'good', location: 'GBMO Warehouse',    managedBy: 'gbmo', minStockAlert: 4 },
    { name: 'Monobloc Chairs',          category: 'quantity', quantity: 200, condition: 'fair', location: 'GBMO Warehouse',    managedBy: 'gbmo', minStockAlert: 20 },
    { name: 'Long Table',               category: 'quantity', quantity: 30,  condition: 'good', location: 'GBMO Warehouse',    managedBy: 'gbmo', minStockAlert: 5 },
  ];
  for (const r of resourcesData) {
    await prisma.resource.create({ data: r });
  }
  console.log(`✅ Resources seeded: ${resourcesData.length} items`);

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
