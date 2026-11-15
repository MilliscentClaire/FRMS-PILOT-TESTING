// api/equipment-requests.ts — backed by ResourceRequest model
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '../lib/auth.js';
import { expireOverduePendingReservations } from '../lib/expirationUtils.js';
import { applyEquipmentRequestUpdate } from '../lib/resourceAvailabilityUtils.js';

const prisma = new PrismaClient();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const tokenUser = verifyToken(req);
  if (!tokenUser) return res.status(401).json({ error: 'Unauthorized' });

  if (req.method === 'GET') {
    try {
      await expireOverduePendingReservations(prisma);
      const { reservationId, category, status } = req.query;
      const where: any = {};
      if (reservationId) where.reservationId = String(reservationId);
      if (status && status !== 'all') where.status = String(status);
      if (category && category !== 'all') {
        where.resource = { category: String(category) };
      }

      const requests = await prisma.resourceRequest.findMany({
        where,
        include: {
          resource: true,
          reservation: {
            include: { user: true, facility: true }
          }
        },
        orderBy: { id: 'desc' }
      });
      // Map 'resource' to 'equipment' for backward compatibility with the dashboard
      const mappedRequests = requests.map((reqItem: any) => ({
        ...reqItem,
        equipment: reqItem.resource
      }));
      return res.json(mappedRequests);
    } catch (error) {
      return res.status(500).json({ error: 'Failed to fetch resource requests', details: String(error) });
    }
  }

  if (req.method === 'PATCH') {
    try {
      const { id, status } = req.body;
      const result = await applyEquipmentRequestUpdate(prisma, {
        id,
        status,
        user: tokenUser as any,
      });
      if (result.error) {
        return res.status(result.errorStatus || 400).json({ error: result.error });
      }
      return res.json(result.updated);
    } catch (error) {
      return res.status(500).json({ error: 'Failed to update resource request', details: String(error) });
    }
  }

  return res.status(405).json({ message: 'Method not allowed' });
}
