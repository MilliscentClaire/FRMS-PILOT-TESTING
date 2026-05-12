import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '../lib/auth.js';

const prisma = new PrismaClient();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const tokenUser = verifyToken(req);
  if (!tokenUser) return res.status(401).json({ error: 'Unauthorized' });

  if (req.method === 'GET') {
    try {
      const requests = await prisma.equipmentRequest.findMany({
        include: {
          equipment: true,
          reservation: {
            include: {
              facility: true,
              user: true
            }
          }
        },
        orderBy: {
          reservation: {
            timeStart: 'asc'
          }
        }
      });
      return res.status(200).json(requests);
    } catch (error: any) {
      return res.status(500).json({ error: 'Failed to fetch equipment requests', details: String(error) });
    }
  }

  if (req.method === 'PATCH') {
    try {
      const { id, status, quantityApproved, specialInstructions, staffNote } = req.body;
      if (!id) return res.status(400).json({ error: 'ID is required' });

      const updateData: any = {};
      if (status !== undefined) updateData.status = status;
      if (quantityApproved !== undefined) updateData.quantityApproved = parseInt(quantityApproved);
      if (specialInstructions !== undefined) updateData.specialInstructions = specialInstructions;
      if (staffNote !== undefined) updateData.staffNote = staffNote;

      if (status === 'prepared') updateData.preparedBy = tokenUser.name;
      if (status === 'returned_good' || status === 'returned_damaged') updateData.returnedAt = new Date();

      const updated = await prisma.equipmentRequest.update({
        where: { id },
        data: updateData,
        include: {
          equipment: true,
          reservation: {
            include: {
              facility: true,
              user: true
            }
          }
        }
      });

      return res.status(200).json(updated);
    } catch (error: any) {
      return res.status(500).json({ error: 'Failed to update equipment request', details: String(error) });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
