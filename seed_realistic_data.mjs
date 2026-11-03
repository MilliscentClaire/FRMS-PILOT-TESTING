import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Starting realistic database seeding for Defense...");

  // 1. Create a dummy password hash for all demo users
  const passwordHash = await bcrypt.hash('password123', 10);

  // 2. Create Realistic Users (if they don't exist)
  console.log("👤 Creating realistic users...");
  const student = await prisma.user.upsert({
    where: { email: 'juan.delacruz@unc.edu.ph' },
    update: {},
    create: {
      email: 'juan.delacruz@unc.edu.ph',
      name: 'Juan Dela Cruz',
      role: 'student',
      department: 'College of Computer Studies',
      idNumber: '2023-01234',
      organizations: 'Computer Science Society',
      passwordHash,
      isVerified: true
    }
  });

  const accountant = await prisma.user.upsert({
    where: { email: 'accounting@unc.edu.ph' },
    update: {},
    create: {
      email: 'accounting@unc.edu.ph',
      name: 'Sheryl M. Bascuña',
      role: 'staff',
      subtype: 'accountant',
      department: 'Finance Office',
      passwordHash,
      isVerified: true
    }
  });

  const guest = await prisma.user.upsert({
    where: { email: 'info@mariaclarafoundation.org' },
    update: {},
    create: {
      email: 'info@mariaclarafoundation.org',
      name: 'Maria Clara Foundation',
      role: 'guest',
      organizations: 'External Client',
      passwordHash,
      isVerified: true
    }
  });

  // 3. Create Realistic Facilities
  console.log("🏢 Creating realistic facilities...");
  const sportsPalace = await prisma.facility.upsert({
    where: { name: 'Sports Palace' },
    update: {
      amenities: 'Air Conditioning, Electronic Scoreboard, PA System, Locker Rooms',
      bundledResources: JSON.stringify([{ resourceId: 'dummy-scoreboard', quantity: 1 }])
    },
    create: {
      name: 'Sports Palace',
      type: 'sports',
      capacity: 1500,
      isAvailable: true,
      amenities: 'Air Conditioning, Electronic Scoreboard, PA System, Locker Rooms',
      bundledResources: JSON.stringify([{ resourceId: 'dummy-scoreboard', quantity: 1 }])
    }
  });

  const studentPavilion = await prisma.facility.upsert({
    where: { name: 'Student Pavilion' },
    update: {
      type: 'events',
      capacity: 400,
      amenities: '8 Aeratron Fans, 4 Ceiling Fans, 2 Flood Lights, 1 Mako Fan, Stage, Whiteboard, Monobloc Chairs',
    },
    create: {
      name: 'Student Pavilion',
      type: 'events',
      capacity: 400,
      isAvailable: true,
      amenities: '8 Aeratron Fans, 4 Ceiling Fans, 2 Flood Lights, 1 Mako Fan, Stage, Whiteboard, Monobloc Chairs',
    }
  });

  const courtA = await prisma.facility.upsert({
    where: { name: 'Covered Court A' },
    update: { capacity: 300, type: 'court', amenities: '2 Basketball Rings, Bleachers, Stage, Scoreboard, Monobloc Chairs' },
    create: { name: 'Covered Court A', capacity: 300, type: 'court', isAvailable: true, amenities: '2 Basketball Rings, Bleachers, Stage, Scoreboard, Monobloc Chairs' }
  });

  const courtB = await prisma.facility.upsert({
    where: { name: 'Covered Court B' },
    update: { capacity: 500, type: 'court', amenities: '2 Basketball Rings, Bleachers, Stage, Scoreboard, Monobloc Chairs' },
    create: { name: 'Covered Court B', capacity: 500, type: 'court', isAvailable: true, amenities: '2 Basketball Rings, Bleachers, Stage, Scoreboard, Monobloc Chairs' }
  });

  const chapel = await prisma.facility.upsert({
    where: { name: 'Chapel' },
    update: { capacity: 300, type: 'events', amenities: '4 Wall Speakers, 1 Microphone, Sound System, 5 Stand Fans, 2 Industrial Fans, 4 Wall Fans, Church Pews' },
    create: { name: 'Chapel', capacity: 300, type: 'events', isAvailable: true, amenities: '4 Wall Speakers, 1 Microphone, Sound System, 5 Stand Fans, 2 Industrial Fans, 4 Wall Fans, Church Pews' }
  });

  const socialHall = await prisma.facility.upsert({
    where: { name: 'Social Hall' },
    update: { capacity: 150, type: 'events', amenities: 'Stage, Approx. 150 Monobloc Chairs, Air-conditioning, Rostrum [RP]' },
    create: { name: 'Social Hall', capacity: 150, type: 'events', isAvailable: true, amenities: 'Stage, Approx. 150 Monobloc Chairs, Air-conditioning, Rostrum [RP]' }
  });

  const elibrary = await prisma.facility.upsert({
    where: { name: 'E-Library' },
    update: { capacity: 80, type: 'academic', amenities: '5 Air-conditioning Units, 8 Wall Fans, Tables, Monobloc Chairs, 1 Security Personnel' },
    create: { name: 'E-Library', capacity: 80, type: 'academic', isAvailable: true, amenities: '5 Air-conditioning Units, 8 Wall Fans, Tables, Monobloc Chairs, 1 Security Personnel' }
  });

  // 4. Create a Pending External Reservation (For the Payment Module Demo)
  console.log("📅 Creating a pending guest reservation for the Payment Demo...");
  
  // Set dates to a few days from now to make it look realistic
  const startDate = new Date();
  startDate.setDate(startDate.getDate() + 5);
  startDate.setHours(8, 0, 0, 0); // 8:00 AM
  
  const endDate = new Date(startDate);
  endDate.setHours(17, 0, 0, 0); // 5:00 PM

  // We will create a fresh reservation every time to ensure it exists
  const reservation = await prisma.reservation.create({
    data: {
      userId: guest.id,
      facilityId: studentPavilion.id,
      purpose: 'Annual Youth Leadership Summit 2026',
      activityType: 'guest',
      status: 'approved', // Approved by admin, waiting for payment
      expectedAttendees: 250,
      suspendClasses: false,
      timeStart: startDate,
      timeEnd: endDate,
      agreedToGuidelines: true,
      
      // Create the pending payment record simultaneously!
      payments: {
        create: {
          amountDue: 4500.00,
          amountPaid: 0.00,
          paymentStatus: 'unpaid', 
          paymentDeadline: new Date(endDate.getTime() + (7 * 24 * 60 * 60 * 1000)), // Deadline 7 days AFTER event
          notes: 'Standard venue rental fee for external foundation.'
        }
      }
    }
  });

  console.log(`✅ Successfully created Reservation: ${reservation.purpose}`);
  console.log("🎉 Seeding complete! You are ready for the live demo.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
