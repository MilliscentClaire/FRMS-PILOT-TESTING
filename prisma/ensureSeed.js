// Idempotent startup bootstrap for Railway / production deployments.
// - On a brand-new empty MySQL database (0 users or 0 facilities), runs prisma/seed.js
//   so base accounts, facilities, resources, and the 2026-2027 OSA directory exist immediately.
// - On subsequent restarts/deploys, runs non-destructive syncDirectory(prisma) only,
//   preserving existing bookings, audit logs, and custom accounts.

import { execFileSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';
import { syncDirectory } from './sync_directory.js';

const prisma = new PrismaClient();

async function ensureSeed() {
  const [userCount, facilityCount] = await Promise.all([
    prisma.user.count(),
    prisma.facility.count(),
  ]);

  if (userCount === 0 || facilityCount === 0) {
    console.log('[ensureSeed] Empty database detected — running initial seed (prisma/seed.js)...');
    await prisma.$disconnect();
    execFileSync(process.execPath, ['prisma/seed.js'], { stdio: 'inherit' });
    return;
  }

  console.log(
    `[ensureSeed] Existing data found (${userCount} users, ${facilityCount} facilities) — running non-destructive syncDirectory...`,
  );
  await syncDirectory(prisma);
}

ensureSeed()
  .catch((err) => {
    console.error('[ensureSeed] Failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
