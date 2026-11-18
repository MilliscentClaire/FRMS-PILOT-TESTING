// Idempotent database sync: fixes Engr. Leon B. Palmiano IV, adds missing
// office/head/adviser/pending-student placeholders, and seeds default StaffCapacity rows
// WITHOUT deleting any existing reservations or users in freas_db.

import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const pw = async (plain) => bcrypt.hash(plain, 10);
  const hStudent = await pw('student123');
  const hFaculty = await pw('faculty123');
  const hStaff = await pw('staff123');

  // 1. Fix VPAA surname in existing DB records (Palmiero -> Palmiano)
  const vpFix = await prisma.user.updateMany({
    where: {
      OR: [
        { email: 'admin.vp@unc.edu.ph' },
        { name: { contains: 'Palmiero' } },
      ],
    },
    data: { name: 'Engr. Leon B. Palmiano IV' },
  });
  console.log(`Updated VPAA Palmiano record(s): ${vpFix.count}`);

  // Fix legacy adviser orgs if unset
  await prisma.user.updateMany({
    where: { email: 'faculty.advisor@unc.edu.ph', organizations: null },
    data: { organizations: JSON.stringify(['Association of Computer Studies Students (ACSS)']) },
  });

  // 2. Upsert all missing office, dean, adviser, AMSCO & pending org officer placeholders
  const placeholders = [
    {
      email: 'dean.law@unc.edu.ph',
      name: 'Atty. Roberto Mendoza',
      role: 'faculty',
      subtype: 'dean',
      department: 'School of Law',
      passwordHash: hFaculty,
    },
    {
      email: 'dean.ssns@unc.edu.ph',
      name: 'Dr. Lorna Villanueva',
      role: 'faculty',
      subtype: 'dean',
      department: 'School of Social and Natural Sciences (SSNS)',
      passwordHash: hFaculty,
    },
    {
      email: 'dean.jhs@unc.edu.ph',
      name: 'Mr. Carlos Mendoza',
      role: 'faculty',
      subtype: 'dean',
      department: 'Junior High School',
      passwordHash: hFaculty,
    },
    {
      email: 'dean.shs@unc.edu.ph',
      name: 'Ms. Teresa Aquino',
      role: 'faculty',
      subtype: 'dean',
      department: 'Senior High School',
      passwordHash: hFaculty,
    },
    {
      email: 'nstp.coordinator@unc.edu.ph',
      name: 'NSTP Coordinator',
      role: 'faculty',
      subtype: 'coordinator',
      department: 'NSTP Office',
      passwordHash: hFaculty,
    },
    {
      email: 'adviser.glee@unc.edu.ph',
      name: 'Prof. Elena Villanueva',
      role: 'faculty',
      subtype: 'advisor',
      department: 'Office of Student Affairs',
      organizations: JSON.stringify(['UNC Glee Club']),
      passwordHash: hFaculty,
    },
    {
      email: 'adviser.usg@unc.edu.ph',
      name: 'Dr. Maria Santos',
      role: 'faculty',
      subtype: 'advisor',
      department: 'Office of Student Affairs',
      organizations: JSON.stringify(['University Student Government (USG)']),
      passwordHash: hFaculty,
    },
    {
      email: 'staff.amsco@unc.edu.ph',
      name: 'AMSCO Representative',
      role: 'staff',
      subtype: 'head_of_staff',
      department: 'AMSCO Office',
      passwordHash: hStaff,
    },
    {
      email: 'pending.officer@unc.edu.ph',
      name: 'Andrea Mae Torres',
      role: 'student',
      subtype: 'college',
      department: 'School of Computer and Information Sciences (SCIS)',
      idNumber: '24-00891',
      organizations: JSON.stringify(['Association of Computer Studies Students (ACSS) (President)']),
      isVerified: false,
      passwordHash: hStudent,
    },
  ];

  let inserted = 0;
  for (const u of placeholders) {
    const existing = await prisma.user.findUnique({ where: { email: u.email } });
    if (!existing) {
      await prisma.user.create({ data: u });
      inserted += 1;
    }
  }
  console.log(`Inserted missing placeholder user(s): ${inserted}`);

  // 3. Seed default GBMO StaffCapacity entries if not yet present
  const defaultCapacities = [
    { role: 'janitorial', available: 6, note: 'Default campus shift allocation (confirm exact headcount with GBMO)', updatedBy: 'Engr. Christian R. Encila' },
    { role: 'security', available: 4, note: 'Default security personnel allocation per event', updatedBy: 'Engr. Christian R. Encila' },
    { role: 'electrician', available: 2, note: 'Electrical & stage lighting maintenance', updatedBy: 'Engr. Christian R. Encila' },
    { role: 'ict_technician', available: 3, note: 'Managed by ICT Office (Sir Irvin)', updatedBy: 'Ronald G. Delos Santos' },
    { role: 'sound_operator', available: 2, note: 'Audio / PA operator on standby', updatedBy: 'Engr. Christian R. Encila' },
    { role: 'generator_operator', available: 1, note: 'Required for high-load venues (Rule 5.6)', updatedBy: 'Engr. Christian R. Encila' },
    { role: 'operator', available: 2, note: 'General utility equipment operator', updatedBy: 'Engr. Christian R. Encila' },
  ];

  let capAdded = 0;
  for (const cap of defaultCapacities) {
    const existing = await prisma.staffCapacity.findUnique({ where: { role: cap.role } });
    if (!existing) {
      await prisma.staffCapacity.create({ data: cap });
      capAdded += 1;
    }
  }
  console.log(`Inserted missing StaffCapacity row(s): ${capAdded}`);
}

main()
  .catch((e) => {
    console.error('Sync failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
