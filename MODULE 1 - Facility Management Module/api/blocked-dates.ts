import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '../lib/auth.js';

const prisma = new PrismaClient();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const tokenUser = verifyToken(req);
  if (!tokenUser) return res.status(401).json({ error: 'Unauthorized' });
  if (req.method === 'GET') {
    try {
      const blocked = await prisma.blockedDate.findMany({
        include: { facility: true },
        orderBy: { dateStart: 'desc' },
      });
      return res.json(blocked);
    } catch (error) {
      return res.status(500).json({ error: 'Failed to fetch blocked dates' });
    }
  }

  if (req.method === 'POST') {
    try {
      const { facilityId, dateStart, dateEnd, reason, blockedBy } = req.body;
      if (!facilityId || !dateStart || !dateEnd || !reason || !blockedBy) {
        return res.status(400).json({ error: 'All fields required' });
      }
      const blocked = await prisma.blockedDate.create({
        data: {
          facilityId,
          dateStart: new Date(dateStart),
          dateEnd: new Date(dateEnd),
          reason,
          blockedBy,
        },
        include: { facility: true },
      });
      return res.status(201).json(blocked);
    } catch (error) {
      return res.status(500).json({ error: 'Failed to block dates' });
    }
  }

  if (req.method === 'DELETE') {
    try {
      const { id } = req.body || req.query;
      if (!id) return res.status(400).json({ error: 'Blocked date ID required' });
      await prisma.blockedDate.delete({ where: { id: id as string } });
      return res.json({ success: true });
    } catch (error) {
      return res.status(500).json({ error: 'Failed to unblock dates' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
