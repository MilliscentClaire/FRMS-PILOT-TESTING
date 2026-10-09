const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const stages = await prisma.workflowStage.findMany({ where: { reservationId: '8e957a06-2e45-481d-aff5-66c62ee103aa' } });
  console.log(JSON.stringify(stages, null, 2));
}
main().catch(console.error).finally(() => prisma.$disconnect());
