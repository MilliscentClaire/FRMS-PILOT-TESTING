// lib/auth.ts
// -----------------------------------------------------------
// JWT Authentication Middleware for F.R.E.A.S. API Routes
// -----------------------------------------------------------

import jwt from 'jsonwebtoken';
import type { VercelRequest } from '@vercel/node';


const JWT_SECRET = process.env.JWT_SECRET || 'freas-unc-super-secret-jwt-key-2026-change-in-production';
const JWT_EXPIRES_IN = '8h'; // Token valid for 8 hours (one work day)

// Shape of the payload we embed inside the JWT
export interface TokenPayload {
  id: string;
  email: string;
  role: string;
  subtype?: string | null;
  name: string;
  department?: string | null;
}

// ------------------------------------------------------------------
// signToken — called in api/login.ts to generate a token on success
// ------------------------------------------------------------------
export function signToken(payload: TokenPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

// ------------------------------------------------------------------
// verifyToken — call this at the TOP of every protected API handler.
// Returns the decoded TokenPayload if valid, or null if invalid/missing.
// ------------------------------------------------------------------
export function verifyToken(req: VercelRequest): TokenPayload | null {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return null;
    }

    const token = authHeader.split(' ')[1];
    if (!token) return null;

    const decoded = jwt.verify(token, JWT_SECRET) as TokenPayload;
    return decoded;
  } catch (err) {
    // Token is expired, malformed, or tampered with
    return null;
  }
}

// ------------------------------------------------------------------
// requireRole — optional helper to check a specific role is allowed.
// Example: requireRole(tokenUser, ['admin', 'faculty'])
// ------------------------------------------------------------------
export function requireRole(
  tokenUser: TokenPayload | null,
  allowedRoles: string[]
): boolean {
  if (!tokenUser) return false;
  return allowedRoles.includes(tokenUser.role);
}
