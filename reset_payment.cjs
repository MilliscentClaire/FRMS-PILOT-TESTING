const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const reservationId = '8e957a06-2e45-481d-aff5-66c62ee103aa';
  
  // Reset the payment record
  await prisma.payment.updateMany({
    where: { reservationId: reservationId, amountDue: 3000 },
    data: {
      paymentStatus: 'unpaid',
      amountPaid: 0,
      orNumber: null,
      verifiedBy: null,
      verifiedAt: null,
      receiptPhotoUrl: null
    }
  });

  // Reset Accountant stage (Stage 4)
  await prisma.workflowStage.updateMany({
    where: { reservationId: reservationId, stageOrder: 4 },
    data: { status: 'waiting', comments: null, approvedAt: null }
  });

  console.log("Reset payment and stages successfully.");
}
main().catch(console.error).finally(() => prisma.$disconnect());
