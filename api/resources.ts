import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '../lib/auth.js';

const prisma = new PrismaClient();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const tokenUser = verifyToken(req);
  if (!tokenUser) return res.status(401).json({ error: 'Unauthorized' });

  // GET: list all resources (with per-date availability if dates provided)
  if (req.method === 'GET') {
    try {
      const { dateStart, dateEnd } = req.query;

      const resources = await prisma.resource.findMany({
        orderBy: [{ category: 'asc' }, { name: 'asc' }],
        include: { resourceRequests: true },
      });

      // If date range provided, calculate per-date availability
      if (dateStart && dateEnd) {
        const start = new Date(dateStart as string);
        const end = new Date(dateEnd as string);

        // Find all PENDING or APPROVED reservations overlapping this date range
        const overlapping = await prisma.resourceRequest.findMany({
          where: {
            reservation: {
              status: { in: ['pending', 'approved'] },
              timeStart: { lt: end },
              timeEnd: { gt: start },
            },
          },
          include: { resource: true },
        });

        // Sum up requested quantities per resource during overlap
        const takenByResource: Record<string, number> = {};
        for (const req of overlapping) {
          takenByResource[req.resourceId] = (takenByResource[req.resourceId] || 0) + req.quantityRequested;
        }

        const withAvailability = resources.map(r => ({
          id: r.id,
          name: r.name,
          category: r.category,
          quantity: r.quantity,
          available: Math.max(0, r.quantity - (takenByResource[r.id] || 0)),
          condition: r.condition,
          location: r.location,
          notes: r.notes,
        }));

        return res.status(200).json(withAvailability);
      }

      // No dates: return with global running totals
      const result = resources.map(r => ({
        id: r.id,
        name: r.name,
        category: r.category,
        quantity: r.quantity,
        available: r.quantity,  // Without date context, show full quantity
        condition: r.condition,
        location: r.location,
        notes: r.notes,
      }));

      return res.status(200).json(result);
    } catch (error: any) {
      console.error('GET /api/resources error:', error);
      return res.status(500).json({ error: 'Failed to fetch resources', details: String(error) });
    }
  }

  // POST: create new resource (admin only)
  if (req.method === 'POST') {
    if (!['admin', 'staff'].includes((tokenUser as any).role)) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    try {
      const { name, category, quantity, condition, location, notes } = req.body;
      if (!name || !category) return res.status(400).json({ error: 'name and category are required' });

      const resource = await prisma.resource.create({
        data: {
          name,
          category,
          quantity: parseInt(quantity) || 1,
          condition: condition || 'good',
          location,
          notes,
        },
      });
      return res.status(201).json(resource);
    } catch (error: any) {
      console.error('POST /api/resources error:', error);
      return res.status(500).json({ error: 'Failed to create resource', details: String(error) });
    }
  }

  // PATCH: update resource (admin only)
  if (req.method === 'PATCH') {
    if (!['admin', 'staff'].includes((tokenUser as any).role)) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    try {
      const { id, name, category, quantity, condition, location, notes } = req.body;
      if (!id) return res.status(400).json({ error: 'id is required' });

      const resource = await prisma.resource.update({
        where: { id },
        data: {
          ...(name !== undefined && { name }),
          ...(category !== undefined && { category }),
          ...(quantity !== undefined && { quantity: parseInt(quantity) }),
          ...(condition !== undefined && { condition }),
          ...(location !== undefined && { location }),
          ...(notes !== undefined && { notes }),
        },
      });
      return res.status(200).json(resource);
    } catch (error: any) {
      console.error('PATCH /api/resources error:', error);
      return res.status(500).json({ error: 'Failed to update resource', details: String(error) });
    }
  }

  // DELETE: remove resource (admin only)
  if (req.method === 'DELETE') {
    if (!['admin'].includes((tokenUser as any).role)) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    try {
      const { id } = req.body;
      if (!id) return res.status(400).json({ error: 'id is required' });
      await prisma.resource.delete({ where: { id } });
      return res.status(200).json({ success: true });
    } catch (error: any) {
      console.error('DELETE /api/resources error:', error);
      return res.status(500).json({ error: 'Failed to delete resource', details: String(error) });
    }
  }

  return res.status(405).json({ message: 'Method not allowed' });
}
