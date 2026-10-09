const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const reservationId = '8e957a06-2e45-481d-aff5-66c62ee103aa';
  
  await prisma.workflowStage.updateMany({
    where: { reservationId: reservationId, stageOrder: 4 },
    data: { status: 'approved', comments: 'Invoice generated.', approvedAt: new Date() }
  });

  console.log("Stage 4 approved successfully.");
}
main().catch(console.error).finally(() => prisma.$disconnect());
