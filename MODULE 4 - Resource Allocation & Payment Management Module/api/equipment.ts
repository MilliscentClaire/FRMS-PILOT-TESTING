// api/equipment.ts — REDIRECTS to /api/resources for backward compatibility
// The Equipment model has been renamed to Resource per GBM Sheet UNC-FM-GB-25
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '../lib/auth.js';

const prisma = new PrismaClient();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const tokenUser = verifyToken(req);
  if (!tokenUser) return res.status(401).json({ error: 'Unauthorized' });

  // GET: list all resources (acts as a compat shim for old /api/equipment calls)
  if (req.method === 'GET') {
    try {
      const resources = await (prisma as any).resource.findMany({ orderBy: { name: 'asc' } });
      // Return in old equipment shape so old client code still works
      return res.json(resources.map((r: any) => ({
        id: r.id,
        name: r.name,
        category: r.category,
        quantity: r.quantity,
        available: r.quantity,
        condition: r.condition,
        location: r.location,
        notes: r.notes,
      })));
    } catch (error) {
      return res.status(500).json({ error: 'Failed to fetch resources', details: String(error) });
    }
  }

  return res.status(405).json({ message: 'Use /api/resources for resource management' });
}
