import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '../lib/auth.js';
import { createFacilitySchema } from '../lib/schemas.js';

const prisma = new PrismaClient();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const tokenUser = verifyToken(req);
  if (!tokenUser) return res.status(401).json({ error: 'Unauthorized' });
  if (req.method === 'GET') {
    try {
      const facilities = await prisma.facility.findMany({
        orderBy: { name: 'asc' }
      });
      return res.status(200).json(facilities);
    } catch (error: any) {
      return res.status(500).json({ error: 'Failed to fetch facilities' });
    }
  }

  if (req.method === 'POST') {
    try {
      const parsed = createFacilitySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Validation failed', details: parsed.error.format() });
      }
      const { name, type, capacity } = parsed.data;
      const facility = await prisma.facility.create({
        data: { name, type, capacity },
      });
      return res.status(201).json(facility);
    } catch (error: any) {
      return res.status(500).json({ error: 'Failed to create facility' });
    }
  }

  return res.status(405).json({ message: 'Method not allowed' });
}
