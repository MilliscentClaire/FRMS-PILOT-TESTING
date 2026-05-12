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
      
      if (!userEmail) {
        return res.status(400).json({ error: 'userEmail query parameter is required' });
      }

      // Find user
      const user = await prisma.user.findUnique({
        where: { email: userEmail as string }
      });

      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      // Fetch notifications with linked reservation for staff calendar markers
      const notifications = await prisma.notification.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          reservation: {
            include: {
              facility: { select: { name: true } }
            }
          }
        }
      });

      return res.status(200).json(notifications);
    } catch (error: any) {
      console.error('GET /api/notifications error:', error);
      return res.status(500).json({ error: 'Failed to fetch notifications', details: String(error) });
    }
  }

  // Handle Mark as Read
  if (req.method === 'PATCH') {
    try {
      const { id, markAll, userEmail } = req.body;

      if (markAll && userEmail) {
        // Mark all as read for user
        const user = await prisma.user.findUnique({ where: { email: userEmail } });
        if (!user) return res.status(404).json({ error: 'User not found' });

        await prisma.notification.updateMany({
          where: { userId: user.id, read: false },
          data: { read: true }
        });
        return res.status(200).json({ success: true });
      }

      if (id) {
        // Mark specific single notification as read
        const notification = await prisma.notification.update({
          where: { id },
          data: { read: true }
        });
        return res.status(200).json(notification);
      }

      return res.status(400).json({ error: 'Missing id or markAll+userEmail' });

    } catch (error: any) {
      console.error('PATCH /api/notifications error:', error);
      return res.status(500).json({ error: 'Failed to update notification', details: String(error) });
    }
  }

  if (req.method === 'DELETE') {
    try {
      const { userEmail } = req.body;
      if (!userEmail) {
        return res.status(400).json({ error: 'userEmail query parameter is required' });
      }

      const user = await prisma.user.findUnique({
        where: { email: userEmail as string }
      });

      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      await prisma.notification.deleteMany({
        where: { userId: user.id }
      });

      return res.status(200).json({ success: true });
    } catch (error: any) {
      console.error('DELETE /api/notifications error:', error);
      return res.status(500).json({ error: 'Failed to delete notifications', details: String(error) });
    }
  }

  return res.status(405).json({ message: 'Method not allowed' });
}
