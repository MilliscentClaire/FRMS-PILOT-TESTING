import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { verifyToken } from '../lib/auth.js';
import { createUserSchema, updateUserSchema } from '../lib/schemas.js';

const prisma = new PrismaClient();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // Allow unauthenticated POST for self-service registration
  // All other methods (GET, PATCH, DELETE) require a valid token
  if (req.method !== 'POST') {
    const tokenUser = verifyToken(req);
    if (!tokenUser) return res.status(401).json({ error: 'Unauthorized' });
  }

  // GET: Fetch all users
  if (req.method === 'GET') {
    try {
      const users = await prisma.user.findMany({
        select: {
          id: true, name: true, email: true,
          role: true, subtype: true, department: true, idNumber: true, createdAt: true,
          _count: { select: { reservations: true } }
        },
        orderBy: [{ role: 'asc' }, { name: 'asc' }],
      });
      return res.json(users);
    } catch (error) {
      return res.status(500).json({ error: 'Failed to fetch users' });
    }
  }

  // POST: Create new user
  if (req.method === 'POST') {
    try {
      const parsed = createUserSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Validation failed', details: parsed.error.format() });
      }
      const { name, email, role, subtype, department, idNumber, password } = parsed.data;
      const passwordHash = await bcrypt.hash(password, 10);
      const user = await prisma.user.create({
        data: { name, email, role: role || 'student', subtype: subtype || null, department: department || 'Unassigned', idNumber, passwordHash },
        select: { id: true, name: true, email: true, role: true, subtype: true, department: true, idNumber: true, createdAt: true },
      });
      return res.status(201).json(user);
    } catch (error: any) {
      if (error?.code === 'P2002') return res.status(409).json({ error: 'Email already in use' });
      return res.status(500).json({ error: 'Failed to create user' });
    }
  }

  // PATCH: Update user
  if (req.method === 'PATCH') {
    try {
      const parsed = updateUserSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Validation failed', details: parsed.error.format() });
      }
      const { id, name, email, role, subtype, department, idNumber, password } = parsed.data;
      const updateData: any = {};
      if (name) updateData.name = name;
      if (email) updateData.email = email;
      if (role) updateData.role = role;
      if (subtype !== undefined) updateData.subtype = subtype || null;
      if (department !== undefined) updateData.department = department;
      if (idNumber !== undefined) updateData.idNumber = idNumber;
      if (password) updateData.passwordHash = await bcrypt.hash(password, 10);

      const user = await prisma.user.update({
        where: { id },
        data: updateData,
        select: { id: true, name: true, email: true, role: true, subtype: true, department: true, idNumber: true, createdAt: true },
      });
      return res.json(user);
    } catch (error: any) {
      if (error?.code === 'P2002') return res.status(409).json({ error: 'Email already in use' });
      return res.status(500).json({ error: 'Failed to update user' });
    }
  }

  // DELETE: Remove user
  if (req.method === 'DELETE') {
    try {
      const { id } = req.body || req.query;
      if (!id) return res.status(400).json({ error: 'User ID required' });
      await prisma.notification.deleteMany({ where: { userId: id as string } });
      await prisma.user.delete({ where: { id: id as string } });
      return res.json({ success: true });
    } catch (error) {
      return res.status(500).json({ error: 'Failed to delete user' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
