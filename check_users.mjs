import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
const users = await prisma.user.findMany({ 
  select: { name: true, email: true, role: true, subtype: true },
  orderBy: { role: 'asc' }
});
console.log('\n=== USER SUBTYPES IN DATABASE ===');
users.forEach(u => {
  const sub = u.subtype || 'NULL ⚠️';
  console.log(`${u.role.padEnd(10)} | ${sub.padEnd(22)} | ${u.email}`);
});
console.log('=================================\n');
await prisma.$disconnect();
