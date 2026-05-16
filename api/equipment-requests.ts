// api/equipment-requests.ts — LEGACY shim, now backed by ResourceRequest model
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '../lib/auth.js';

const prisma = new PrismaClient();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const tokenUser = verifyToken(req);
  if (!tokenUser) return res.status(401).json({ error: 'Unauthorized' });

  if (req.method === 'GET') {
    try {
      const { reservationId } = req.query;
      const where = reservationId ? { reservationId: String(reservationId) } : {};
      const requests = await (prisma as any).resourceRequest.findMany({
        where,
        include: { 
          resource: true,
          reservation: {
            include: { user: true, facility: true }
          }
        }
      });
      // Map 'resource' to 'equipment' for backward compatibility with the dashboard
      const mappedRequests = requests.map((req: any) => ({
        ...req,
        equipment: req.resource
      }));
      return res.json(mappedRequests);
    } catch (error) {
      return res.status(500).json({ error: 'Failed to fetch resource requests', details: String(error) });
    }
  }

  if (req.method === 'PATCH') {
    try {
      const { id, status } = req.body;
      if (!id) return res.status(400).json({ error: 'id is required' });
      const updated = await (prisma as any).resourceRequest.update({
        where: { id },
        data: { status, updatedAt: new Date() }
      });
      return res.json(updated);
    } catch (error) {
      return res.status(500).json({ error: 'Failed to update resource request', details: String(error) });
    }
  }

  return res.status(405).json({ message: 'Method not allowed' });
}
