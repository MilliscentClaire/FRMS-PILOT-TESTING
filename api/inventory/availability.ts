import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '../../lib/auth.js';

const prisma = new PrismaClient();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { startDate, endDate } = req.query;

  if (!startDate || !endDate) {
    return res.status(400).json({ error: 'Missing startDate or endDate query parameters' });
  }

  try {
    const start = new Date(startDate as string);
    const end = new Date(endDate as string);

    // 1. Fetch all resources to know their total quantity
    const allResources = await prisma.resource.findMany();

    // 2. Find all approved or pending reservations that overlap with this time window
    // and have resource requests. We consider a resource "in use" if the reservation
    // overlaps and is not rejected, completed, or returned.
    const overlappingRequests = await prisma.resourceRequest.findMany({
      where: {
        status: { in: ['pending', 'approved'] },
        reservation: {
          status: { in: ['pending', 'approved', 'confirmed'] },
          timeStart: { lte: end },
          timeEnd: { gte: start },
        }
      },
      select: {
        resourceId: true,
        quantityRequested: true
      }
    });

    // 3. Calculate how many are in use for each resource
    const inUseCounts: Record<string, number> = {};
    for (const req of overlappingRequests) {
      if (!inUseCounts[req.resourceId]) inUseCounts[req.resourceId] = 0;
      inUseCounts[req.resourceId] += req.quantityRequested;
    }

    // 4. Calculate available quantity = total - inUse - damaged - repair - unrepairable
    const availabilityMap: Record<string, number> = {};
    const nameToIdMap: Record<string, string> = {
      'Monobloc Chairs': 'monoblocChairs',
      'Pavilion Table': 'pavilionTable',
      'Long Table': 'longTable',
      'Display Boards': 'displayBoards',
      'Air Conditioner': 'aircon',
      'Air Coolers': 'airCooler',
      'Mako Fan': 'makoFan',
      'Microphones': 'microphone',
      'Computer(s)': 'computer',
      'Printer(s)': 'printer',
      'Projection Screen': 'projectionScreen',
      'Aeratron': 'aeratron',
      'Standby Generator': 'standbyGenerator',
    };

    for (const res of allResources) {
      const frontendId = nameToIdMap[res.name] || res.name;
      availabilityMap[frontendId] = Math.max(0, res.quantity - (inUseCounts[res.id] || 0) - res.underRepairQuantity - res.unrepairableQuantity - res.damagedQuantity);
    }

    return res.json({ availability: availabilityMap });
  } catch (error) {
    console.error('Availability fetch error:', error);
    return res.status(500).json({ error: 'Failed to fetch availability' });
  }
}
