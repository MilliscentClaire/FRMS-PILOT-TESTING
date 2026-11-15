import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { verifyToken } from '../lib/auth.js';
import { normalizeEmail } from '../lib/authUtils.js';
import { createUserSchema, updateUserSchema } from '../lib/schemas.js';

const prisma = new PrismaClient();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // Allow unauthenticated POST for self-service registration
  // All other methods (GET, PATCH, DELETE) require a valid token
  if (req.method !== 'POST') {
    const tokenUser = verifyToken(req);
    if (!tokenUser) return res.status(401).json({ error: 'Unauthorized' });
  }

  // GET: Fetch all users or a specific user
  if (req.method === 'GET') {
    try {
      const { email } = req.query;
      const users = await prisma.user.findMany({
        where: email ? { email: String(email) } : undefined,
        select: {
          id: true, name: true, email: true,
          role: true, subtype: true, department: true, idNumber: true, organizations: true, isVerified: true, createdAt: true,
          _count: { select: { reservations: true } }
        },
        orderBy: [{ role: 'asc' }, { name: 'asc' }],
      });
      return res.json(email && users.length > 0 ? users[0] : (email ? null : users));
    } catch (error: any) {
      console.error('GET /api/users error:', error);
      return res.status(500).json({ error: 'Failed to fetch users', details: String(error) });
    }
  }

  // POST: Create new user
  if (req.method === 'POST') {
    try {
      const parsed = createUserSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Validation failed', details: parsed.error.format() });
      }
      const { name, email, role, subtype, department, idNumber, organizations, password, isVerified: parsedIsVerified } = parsed.data as any;
      const normalizedEmail = normalizeEmail(email);
      const normalizedRole = String(role || 'student').trim().toLowerCase();
      const passwordHash = await bcrypt.hash(password, 10);
      
      // External guests can sign in immediately after signup; internal roles await Admin verification unless explicitly set.
      const initialVerifiedState = typeof parsedIsVerified === 'boolean'
        ? parsedIsVerified
        : normalizedRole === 'guest';

      const user = await prisma.user.create({
        data: { name, email: normalizedEmail, role: normalizedRole, subtype: subtype || null, department: department || 'Unassigned', idNumber, organizations, passwordHash, isVerified: initialVerifiedState },
        select: { id: true, name: true, email: true, role: true, subtype: true, department: true, idNumber: true, organizations: true, isVerified: true, createdAt: true },
      });

      // Send notification to GBMO Admins if the account needs verification
      if (!initialVerifiedState) {
        const admins = await prisma.user.findMany({ where: { role: 'admin' } });
        const notifications = admins.map(admin => ({
          userId: admin.id,
          type: 'submission',
          title: 'New User Registration',
          message: `${name} (${role}) has registered and requires account verification.`,
        }));
        if (notifications.length > 0) {
          await prisma.notification.createMany({ data: notifications });
        }
      }

      return res.status(201).json(user);
    } catch (error: any) {
      console.error(error);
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
      const { id, name, email, role, subtype, department, idNumber, organizations, isVerified, password } = parsed.data;
      const updateData: any = {};
      if (name) updateData.name = name;
      if (email) updateData.email = email;
      if (role) updateData.role = role;
      if (subtype !== undefined) updateData.subtype = subtype || null;
      if (department !== undefined) updateData.department = department;
      if (idNumber !== undefined) updateData.idNumber = idNumber;
      if (organizations !== undefined) updateData.organizations = organizations;
      if (isVerified !== undefined) updateData.isVerified = isVerified;
      if (password) updateData.passwordHash = await bcrypt.hash(password, 10);

      // Check previous state for notification
      const previousUser = await prisma.user.findUnique({ where: { id } });

      const user = await prisma.user.update({
        where: { id },
        data: updateData,
        select: { id: true, name: true, email: true, role: true, subtype: true, department: true, idNumber: true, organizations: true, isVerified: true, createdAt: true },
      });

      // Send verification notification to user if status changed to true
      if (isVerified === true && previousUser?.isVerified === false) {
        await prisma.notification.create({
          data: {
            userId: user.id,
            type: 'approval',
            title: 'Account Verified',
            message: 'Your account has been verified by the GBMO Administrator. You can now access the platform.',
          }
        });
      }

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
