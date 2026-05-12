import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '../lib/auth.js';
import { createEquipmentSchema, updateEquipmentSchema } from '../lib/schemas.js';

const prisma = new PrismaClient();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const tokenUser = verifyToken(req);
  if (!tokenUser) return res.status(401).json({ error: 'Unauthorized' });
  if (req.method === 'GET') {
    try {
      const equipment = await prisma.equipment.findMany({ orderBy: { name: 'asc' } });
      return res.json(equipment);
    } catch (error) {
      return res.status(500).json({ error: 'Failed to fetch equipment' });
    }
  }

  if (req.method === 'POST') {
    try {
      const parsed = createEquipmentSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Validation failed', details: parsed.error.format() });
      }
      const { name, category, quantity, available, condition, location, notes } = parsed.data;
      const eq = await prisma.equipment.create({
        data: { name, category, quantity: quantity || 1, available: available ?? quantity ?? 1, condition: condition || 'good', location, notes },
      });
      return res.status(201).json(eq);
    } catch (error: any) {
      if (error?.code === 'P2002') return res.status(409).json({ error: 'Equipment with that name already exists' });
      return res.status(500).json({ error: 'Failed to create equipment' });
    }
  }

  if (req.method === 'PATCH') {
    try {
      const parsed = updateEquipmentSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Validation failed', details: parsed.error.format() });
      }
      const { id, ...updates } = parsed.data;
      const eq = await prisma.equipment.update({ where: { id }, data: updates });
      return res.json(eq);
    } catch (error) {
      return res.status(500).json({ error: 'Failed to update equipment' });
    }
  }

  if (req.method === 'DELETE') {
    try {
      const { id } = req.body || req.query;
      if (!id) return res.status(400).json({ error: 'Equipment ID required' });
      await prisma.equipment.delete({ where: { id: id as string } });
      return res.json({ success: true });
    } catch (error) {
      return res.status(500).json({ error: 'Failed to delete equipment' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
