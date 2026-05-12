// ============================================================
// F.R.E.A.S. Database Seed File
// Full demo user roster with roles, subtypes, and equipment
// ============================================================

import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🧹 Cleaning existing database data...\n');

  await prisma.auditLog.deleteMany({});
  await prisma.equipmentRequest.deleteMany({});
  await prisma.reservationPersonnel.deleteMany({});
  await prisma.payment.deleteMany({});
  await prisma.notification.deleteMany({});
  await prisma.workflowStage.deleteMany({});
  await prisma.blockedDate.deleteMany({});
  await prisma.reservation.deleteMany({});
  await prisma.equipment.deleteMany({});
  await prisma.facility.deleteMany({});
  await prisma.user.deleteMany({});

  console.log('✅ All existing data cleared\n');
  console.log('🌱 Seeding FREAS database...\n');

  // ---- HASHED PASSWORDS ----
  const pw = async (plain) => bcrypt.hash(plain, 10);
  const hStudent  = await pw('student123');
  const hFaculty  = await pw('faculty123');
  const hAdmin    = await pw('admin123');
  const hGuest    = await pw('guest123');
  const hStaff    = await pw('staff123');
  const hCoord    = await pw('coord123');

  // ---- USERS ----
  // 1. Student
  await prisma.user.create({ data: {
    email: 'student@unc.edu.ph', name: 'Juan Dela Cruz',
    role: 'student', department: 'College of Computer Studies', passwordHash: hStudent,
  }});

  // 2. Faculty — Student Activities Coordinator (Stage 1 approver)
  await prisma.user.create({ data: {
    email: 'coordinator.sa@unc.edu.ph', name: 'Dr. Maria Santos',
    role: 'faculty', subtype: 'sac', department: 'Office of Student Affairs', passwordHash: hFaculty,
  }});

  // 3. Faculty — Dean (CS) — also Stage 1 approver for CS students
  await prisma.user.create({ data: {
    email: 'dean.cs@unc.edu.ph', name: 'Dr. Roberto Cruz',
    role: 'faculty', subtype: 'dean', department: 'College of Computer Studies', passwordHash: hFaculty,
  }});

  // 4. Admin — VP for Administration (Stage 2 approver)
  await prisma.user.create({ data: {
    email: 'admin.vp@unc.edu.ph', name: 'Dr. Antonio Reyes',
    role: 'admin', subtype: 'vp_administration', department: 'Office of the VP for Administration', passwordHash: hAdmin,
  }});

  // 5. Admin — GBMO (Final Stage 4 approver)
  await prisma.user.create({ data: {
    email: 'admin.gbmo@unc.edu.ph', name: 'Engr. Lito Bautista',
    role: 'admin', subtype: 'gbmo', department: 'General Building Maintenance Office', passwordHash: hAdmin,
  }});

  // 6. Staff — Venue Coordinator, Sports Palace (Stage 3 approver)
  await prisma.user.create({ data: {
    email: 'coord.sportspalace@unc.edu.ph', name: 'Ms. Ana Reyes',
    role: 'staff', subtype: 'venue_coordinator', department: 'Sports Palace', passwordHash: hCoord,
  }});

  // ── PERSONNEL STAFF (7 service types) — notification-only, no approval ──

  // 7. Janitorial
  await prisma.user.create({ data: {
    email: 'staff.janitorial@unc.edu.ph', name: 'Pedro Santos',
    role: 'staff', subtype: 'janitorial', department: 'Janitorial Services', passwordHash: hStaff,
  }});

  // 8. Security
  await prisma.user.create({ data: {
    email: 'staff.security@unc.edu.ph', name: 'Sgt. Ramon dela Cruz',
    role: 'staff', subtype: 'security', department: 'Security Office', passwordHash: hStaff,
  }});

  // 9. Electrician
  await prisma.user.create({ data: {
    email: 'staff.electrician@unc.edu.ph', name: 'Mario Electricista',
    role: 'staff', subtype: 'electrician', department: 'Facilities & Maintenance', passwordHash: hStaff,
  }});

  // 10. Operator (general)
  await prisma.user.create({ data: {
    email: 'staff.operator@unc.edu.ph', name: 'Frank Operator',
    role: 'staff', subtype: 'operator', department: 'Technical Services', passwordHash: hStaff,
  }});

  // 11. ICT Technician
  await prisma.user.create({ data: {
    email: 'staff.ict@unc.edu.ph', name: 'Lenny Technico',
    role: 'staff', subtype: 'ict_technician', department: 'ICT Services', passwordHash: hStaff,
  }});

  // 12. Sound System Operator
  await prisma.user.create({ data: {
    email: 'staff.sound@unc.edu.ph', name: 'Ricky Soundman',
    role: 'staff', subtype: 'sound_operator', department: 'Technical Services', passwordHash: hStaff,
  }});

  // 13. Generator Set Operator
  await prisma.user.create({ data: {
    email: 'staff.generator@unc.edu.ph', name: 'Greg Genset',
    role: 'staff', subtype: 'generator_operator', department: 'Facilities & Maintenance', passwordHash: hStaff,
  }});

  // 14. Guest
  await prisma.user.create({ data: {
    email: 'guest@example.com', name: 'Maria Clara Foundation',
    role: 'guest', department: 'External Organization', passwordHash: hGuest,
  }});

  // 15. Accountant — validates payment proof and marks reservation as payment-verified/confirmed
  const hAccountant = await pw('accountant123');
  await prisma.user.create({ data: {
    email: 'accountant@unc.edu.ph', name: 'Ms. Rosa Dimaculangan',
    role: 'staff', subtype: 'accountant', department: 'Accounting Office', passwordHash: hAccountant,
  }});

  // 16-20. Elementary/JHS/SHS Additional Users
  await prisma.user.create({ data: {
    email: 'faculty.elem@unc.edu.ph', name: 'Mrs. Elem Teacher',
    role: 'faculty', subtype: 'regular', department: 'Elementary', passwordHash: hFaculty,
  }});
  await prisma.user.create({ data: {
    email: 'faculty.jhs@unc.edu.ph', name: 'Mr. JHS Teacher',
    role: 'faculty', subtype: 'regular', department: 'Junior High School', passwordHash: hFaculty,
  }});
  await prisma.user.create({ data: {
    email: 'faculty.shs@unc.edu.ph', name: 'Ms. SHS Teacher',
    role: 'faculty', subtype: 'regular', department: 'Senior High School', passwordHash: hFaculty,
  }});
  await prisma.user.create({ data: {
    email: 'student.jhs@unc.edu.ph', name: 'JHS Student',
    role: 'student', subtype: '7-10th_grade', department: 'Junior High School', passwordHash: hStudent,
  }});
  await prisma.user.create({ data: {
    email: 'student.shs@unc.edu.ph', name: 'SHS Student',
    role: 'student', subtype: '11-12th_grade', department: 'Senior High School', passwordHash: hStudent,
  }});

  console.log('✅ Users seeded (20 accounts)');

  // ---- FACILITIES ----
  const facilitiesData = [
    { name: 'Sports Palace', type: 'sports', capacity: 3000 },
    { name: 'Covered Court A', type: 'sports', capacity: 500 },
    { name: 'Covered Court B', type: 'sports', capacity: 500 },
    { name: 'Student Pavilion', type: 'sports', capacity: 200 },
    { name: 'Chapel', type: 'events', capacity: 300 },
    { name: 'Social Hall', type: 'events', capacity: 250 },
    { name: 'AVR / E-Library', type: 'academic', capacity: 100 },
    { name: 'AVR-EA', type: 'academic', capacity: 80 },
    { name: 'Dance Studio', type: 'academic', capacity: 40 },
  ];
  for (const f of facilitiesData) {
    await prisma.facility.create({ data: f });
  }
  console.log(`✅ Facilities seeded: ${facilitiesData.length} venues`);

  // ---- EQUIPMENT ----
  const equipmentData = [
    { name: 'Projector', category: 'audio_visual', quantity: 5, available: 5, condition: 'good', location: 'AV Storage Room' },
    { name: 'Sound System', category: 'audio_visual', quantity: 3, available: 3, condition: 'good', location: 'AV Storage Room' },
    { name: 'Microphone (Wireless)', category: 'audio_visual', quantity: 10, available: 10, condition: 'good', location: 'AV Storage Room' },
    { name: 'LED Screen', category: 'audio_visual', quantity: 2, available: 2, condition: 'good', location: 'Main Auditorium' },
    { name: 'Laptop', category: 'audio_visual', quantity: 4, available: 4, condition: 'good', location: 'IT Office' },
    { name: 'Folding Tables', category: 'furniture', quantity: 50, available: 50, condition: 'good', location: 'GBMO Warehouse' },
    { name: 'Plastic Chairs', category: 'furniture', quantity: 200, available: 200, condition: 'good', location: 'GBMO Warehouse' },
    { name: 'Monobloc Chairs', category: 'furniture', quantity: 100, available: 100, condition: 'fair', location: 'GBMO Warehouse' },
    { name: 'Podium / Lectern', category: 'furniture', quantity: 3, available: 3, condition: 'good', location: 'AV Storage Room' },
    { name: 'Basketball Hoops (Portable)', category: 'sports', quantity: 4, available: 4, condition: 'good', location: 'Sports Palace' },
    { name: 'Volleyball Nets', category: 'sports', quantity: 3, available: 3, condition: 'good', location: 'Covered Court A' },
    { name: 'First Aid Kit', category: 'technical', quantity: 6, available: 6, condition: 'good', location: 'Clinic' },
    { name: 'Power Extension Cords', category: 'technical', quantity: 20, available: 20, condition: 'good', location: 'GBMO Warehouse' },
    { name: 'Generator (Portable)', category: 'technical', quantity: 2, available: 2, condition: 'good', location: 'GBMO Warehouse' },
    { name: 'Whiteboard (Portable)', category: 'technical', quantity: 5, available: 5, condition: 'good', location: 'Academic Building' },
    { name: 'Tents / Canopy', category: 'other', quantity: 8, available: 8, condition: 'fair', location: 'GBMO Warehouse' },
    { name: 'Registration Booth', category: 'other', quantity: 3, available: 3, condition: 'good', location: 'GBMO Warehouse' },
    { name: 'Banner Stands', category: 'other', quantity: 8, available: 8, condition: 'good', location: 'GBMO Warehouse' },
  ];
  for (const eq of equipmentData) {
    await prisma.equipment.create({ data: eq });
  }
  console.log(`✅ Equipment seeded: ${equipmentData.length} items`);

  console.log('\n🎉 Database seeding completed successfully!');
  console.log('\n📋 Demo Credentials:');
  console.log('════════════════════════════════════════════════════════════');
  console.log('  STUDENTS');
  console.log('  College Student:          student@unc.edu.ph / student123');
  console.log('  JHS Student:              student.jhs@unc.edu.ph / student123');
  console.log('  SHS Student:              student.shs@unc.edu.ph / student123');
  console.log('');
  console.log('  FACULTY (Stage 1 approvers)');
  console.log('  SAC:                      coordinator.sa@unc.edu.ph / faculty123');
  console.log('  Dean CS:                  dean.cs@unc.edu.ph / faculty123');
  console.log('  Elem Faculty:             faculty.elem@unc.edu.ph / faculty123');
  console.log('  JHS Faculty:              faculty.jhs@unc.edu.ph / faculty123');
  console.log('  SHS Faculty:              faculty.shs@unc.edu.ph / faculty123');
  console.log('');
  console.log('  STAFF — Accountant (Payment Verifier)');
  console.log('  Accountant:               accountant@unc.edu.ph / accountant123');
  console.log('');
  console.log('  STAFF — Venue Coordinator (Stage 3 approver)');
  console.log('  Venue Coord:              coord.sportspalace@unc.edu.ph / coord123');
  console.log('');
  console.log('  STAFF — Personnel (notification-only, 7 types)');
  console.log('  Janitorial:               staff.janitorial@unc.edu.ph / staff123');
  console.log('  Security:                 staff.security@unc.edu.ph / staff123');
  console.log('  Electrician:              staff.electrician@unc.edu.ph / staff123');
  console.log('  Operator:                 staff.operator@unc.edu.ph / staff123');
  console.log('  ICT Technician:           staff.ict@unc.edu.ph / staff123');
  console.log('  Sound System Operator:    staff.sound@unc.edu.ph / staff123');
  console.log('  Generator Set Operator:   staff.generator@unc.edu.ph / staff123');
  console.log('');
  console.log('  ADMIN');
  console.log('  VP for Administration:    admin.vp@unc.edu.ph / admin123');
  console.log('  GBMO (Final Admin):       admin.gbmo@unc.edu.ph / admin123');
  console.log('');
  console.log('  GUEST');
  console.log('  Guest:                    guest@example.com / guest123');
  console.log('════════════════════════════════════════════════════════════');
}

main()
  .catch((e) => { console.error('❌ Seed error:', e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
