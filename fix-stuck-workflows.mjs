import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function fixStuckWorkflows() {
  console.log("🔍 Scanning for reservations where payment is verified but workflow is stuck at Stage 6...");
  
  // Find all reservations that are confirmed (which means payment was verified)
  const reservations = await prisma.reservation.findMany({
    where: { status: 'confirmed' },
    include: { workflowStages: true }
  });

  let fixedCount = 0;

  for (const res of reservations) {
    const stage6 = res.workflowStages.find(s => s.roleType === 'accountant-revalidation');
    const stage7 = res.workflowStages.find(s => s.roleType === 'vp-admin');
    
    // If Stage 6 is pending or waiting while the reservation is already confirmed (payment verified)
    if (stage6 && (stage6.status === 'pending' || stage6.status === 'waiting')) {
      console.log(`🛠️ Fixing reservation: ${res.purpose}`);
      
      // Approve Stage 6
      await prisma.workflowStage.update({
        where: { id: stage6.id },
        data: { status: 'approved', comments: 'Auto-resolved by fix script (Payment was already verified)', approvedAt: new Date() }
      });

      // Activate Stage 7
      if (stage7 && stage7.status === 'waiting') {
        await prisma.workflowStage.update({
          where: { id: stage7.id },
          data: { status: 'pending' }
        });
        
        // Find VP and notify
        const vps = await prisma.user.findMany({ where: { role: 'admin' } });
        for (const vp of vps) {
          if (vp.email === 'admin.vp@unc.edu.ph' || vp.name.includes('VP')) {
            await prisma.notification.create({
              data: {
                type: 'pending',
                title: 'Final Confirmation Required (System Fix)',
                message: `The payment for "${res.purpose}" has been verified. Final confirmation is now required.`,
                userId: vp.id,
                reservationId: res.id
              }
            });
          }
        }
      }
      fixedCount++;
    }
  }

  console.log(`✅ Fixed ${fixedCount} stuck workflows!`);
}

fixStuckWorkflows()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
