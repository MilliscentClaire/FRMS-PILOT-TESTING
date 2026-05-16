import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { signToken } from '../lib/auth.js';
import { loginSchema } from '../lib/schemas.js';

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

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const validPassword = await bcrypt.compare(password, user.passwordHash);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (!user.isVerified) {
      return res.status(403).json({ error: 'Account pending Admin approval. Please contact the GBMO.' });
    }

    // ── Role enforcement: selectedRole from frontend must match DB role ────────
    if (selectedRole) {
      const normalised = selectedRole === 'administrator' ? 'admin' : selectedRole;
      if (user.role !== normalised) {
        return res.status(401).json({
          error: `Incorrect role selected. This account is registered as "${user.role}". Please select the correct role.`
        });
      }
    }
    // ─────────────────────────────────────────────────────────────────────────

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
