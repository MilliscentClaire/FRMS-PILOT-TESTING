import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '../lib/auth.js';

const prisma = new PrismaClient();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const tokenUser = verifyToken(req);
  if (!tokenUser) return res.status(401).json({ error: 'Unauthorized' });
  if (req.method === 'GET') {
    try {
      const { userEmail } = req.query;
      const whereClause = userEmail ? { reservation: { user: { email: String(userEmail) } } } : {};
      const payments = await prisma.payment.findMany({
        where: whereClause,
        include: {
          reservation: {
            include: {
              user: { select: { name: true, email: true, role: true } },
              facility: { select: { name: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
      return res.json(payments);
    } catch (error) {
      return res.status(500).json({ error: 'Failed to fetch payments' });
    }
  }

  if (req.method === 'POST') {
    try {
      const { reservationId, amountDue, notes } = req.body;
      if (!reservationId || amountDue === undefined) {
        return res.status(400).json({ error: 'reservationId and amountDue required' });
      }
      const payment = await prisma.payment.create({
        data: { reservationId, amountDue: parseFloat(amountDue), notes },
        include: {
          reservation: {
            include: {
              user: { select: { name: true, email: true } },
              facility: { select: { name: true } },
            },
          },
        },
      });
      return res.status(201).json(payment);
    } catch (error) {
      return res.status(500).json({ error: 'Failed to create payment' });
    }
  }

  if (req.method === 'PATCH') {
    try {
      const { id, amountPaid, paymentMethod, paymentStatus, orNumber, paymentDate, verifiedBy, notes } = req.body;
      if (!id) return res.status(400).json({ error: 'Payment ID required' });
      
      const updateData: any = {};
      if (amountPaid !== undefined) updateData.amountPaid = parseFloat(amountPaid);
      if (paymentMethod) updateData.paymentMethod = paymentMethod;
      if (paymentStatus) updateData.paymentStatus = paymentStatus;
      if (orNumber) updateData.orNumber = orNumber;
      if (notes !== undefined) updateData.notes = notes;
      if (paymentDate) updateData.paymentDate = new Date(paymentDate);
      if (verifiedBy) {
        updateData.verifiedBy = verifiedBy;
        updateData.verifiedAt = new Date();
      }

      const payment = await prisma.payment.update({
        where: { id },
        data: updateData,
        include: {
          reservation: {
            include: {
              user: { select: { name: true, email: true } },
              facility: { select: { name: true } },
            },
          },
        },
      });
      return res.json(payment);
    } catch (error) {
      return res.status(500).json({ error: 'Failed to update payment' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
