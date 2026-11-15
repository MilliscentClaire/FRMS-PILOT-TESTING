import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { signToken } from '../lib/auth.js';
import { loginSchema } from '../lib/schemas.js';
import { authenticatePasswordUser } from '../lib/authUtils.js';

const prisma = new PrismaClient();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method not allowed' });
  }

  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Validation failed', details: parsed.error.format() });
    }
    const { email, password, role: selectedRole } = parsed.data;

    const authResult = await authenticatePasswordUser({
      prisma,
      bcrypt,
      email,
      password,
      role: selectedRole,
    });

    if (!authResult.ok) {
      return res.status(authResult.status).json({ error: authResult.error });
    }
    const { user } = authResult;

    // ── JWT: Sign a token containing the user identity ──────────────────────
    const token = signToken({
      id: user.id,
      email: user.email,
      role: user.role,
      subtype: user.subtype,
      name: user.name,
      department: user.department,
    });
    // ────────────────────────────────────────────────────────────────────────

    return res.status(200).json({
      token, // <── returned to frontend, stored in localStorage
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        subtype: user.subtype,
        department: user.department,
      }
    });
  } catch (error: any) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Internal server error', details: String(error) });
  }
}
