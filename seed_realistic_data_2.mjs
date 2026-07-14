import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Starting SECOND realistic database seeding for practice...");

  // 1. Password hash
  const passwordHash = await bcrypt.hash('password123', 10);

  // 2. Create another realistic external guest
  console.log("👤 Creating a new guest user...");
  const guest2 = await prisma.user.upsert({
    where: { email: 'events@nagacity.gov.ph' },
    update: {},
    create: {
      email: 'events@nagacity.gov.ph',
      name: 'Naga City Local Government',
      role: 'guest',
      organizations: 'LGU Naga',
      passwordHash,
      isVerified: true
    }
  });

  // 3. Ensure the Sports Palace exists
  const sportsPalace = await prisma.facility.findUnique({
    where: { name: 'Sports Palace' }
  });

  if (!sportsPalace) {
    throw new Error("Facility 'Sports Palace' not found. Please run the first seed script first!");
  }

  // 4. Create a second Pending External Reservation
  console.log("📅 Creating another pending guest reservation for practice...");
  
  // Set dates to a week from now
  const startDate = new Date();
  startDate.setDate(startDate.getDate() + 7);
  startDate.setHours(9, 0, 0, 0); // 9:00 AM
  
  const endDate = new Date(startDate);
  endDate.setHours(18, 0, 0, 0); // 6:00 PM

  const reservation2 = await prisma.reservation.create({
    data: {
      userId: guest2.id,
      facilityId: sportsPalace.id,
      purpose: 'Naga City Inter-Barangay Sports Festival 2026',
      activityType: 'guest',
      status: 'approved', // Approved by admin, waiting for payment
      expectedAttendees: 1200,
      suspendClasses: false,
      timeStart: startDate,
      timeEnd: endDate,
      agreedToGuidelines: true,
      
      // Create a larger pending payment record!
      payments: {
        create: {
          amountDue: 8500.00,
          amountPaid: 0.00,
          paymentStatus: 'unpaid', 
          paymentDeadline: new Date(startDate.getTime() - (2 * 24 * 60 * 60 * 1000)),
          notes: 'Full-day venue rental fee for LGU Sports Festival.'
        }
      }
    }
  });

  console.log(`✅ Successfully created Reservation: ${reservation2.purpose}`);
  console.log("🎉 Second scenario seeding complete! You can now practice verifying this new payment.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
