import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import { expireOverduePendingReservations } from '../../lib/expirationUtils.js';
import { computeInventoryAvailability } from '../../lib/resourceAvailabilityUtils.js';

const prisma = new PrismaClient();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { startDate, endDate, dates, dateTimes, excludeReservationId } = req.query;

  if (!startDate && !endDate && !dates) {
    return res.status(400).json({ error: 'Missing startDate/endDate or dates query parameters' });
  }

  try {
    await expireOverduePendingReservations(prisma);
    const result = await computeInventoryAvailability(prisma, {
      startDate: startDate ? String(startDate) : undefined,
      endDate: endDate ? String(endDate) : undefined,
      dates: dates ? String(dates) : undefined,
      dateTimes: dateTimes ? String(dateTimes) : undefined,
      excludeReservationId: excludeReservationId ? String(excludeReservationId) : undefined,
    });

    return res.json({
      availability: result.availability,
      availabilityById: result.availabilityById,
      resources: result.resources,
    });
  } catch (error) {
    console.error('Availability fetch error:', error);
    return res.status(500).json({ error: 'Failed to fetch availability' });
  }
}
