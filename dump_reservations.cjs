const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const reservations = await prisma.reservation.findMany();
  console.log(JSON.stringify(reservations.map(r => ({
    id: r.id,
    purpose: r.purpose,
    status: r.status,
    timeStart: r.timeStart,
    dates: r.dates
  })), null, 2));
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
