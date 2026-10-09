import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function fixStage5() {
  console.log("🔍 Fixing stuck Stage 5 (Client Receipt Submission)...");
  
  // Find all confirmed reservations
  const reservations = await prisma.reservation.findMany({
    where: { status: 'confirmed' },
    include: { workflowStages: true }
  });

  let fixedCount = 0;

  for (const res of reservations) {
    const stage5 = res.workflowStages.find(s => s.roleType === 'client-receipt-submission');
    const stage6 = res.workflowStages.find(s => s.roleType === 'accountant-revalidation');
    
    // If Stage 6 is approved but Stage 5 is somehow still pending (happened before the fix)
    if (stage5 && stage5.status === 'pending' && stage6 && stage6.status === 'approved') {
      console.log(`🛠️ Fixing Stage 5 for reservation: ${res.purpose}`);
      
      await prisma.workflowStage.update({
        where: { id: stage5.id },
        data: { status: 'approved', comments: 'Auto-resolved: Client had submitted receipt.', approvedAt: new Date() }
      });
      fixedCount++;
    }
  }

  console.log(`✅ Fixed ${fixedCount} stuck Stage 5 workflows!`);
}

fixStage5()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
