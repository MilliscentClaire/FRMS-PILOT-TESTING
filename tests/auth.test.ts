import { describe, it, expect } from 'vitest';
import { signToken, verifyToken, requireRole } from '../lib/auth';

describe('Auth Utilities', () => {
  it('should sign a token properly', () => {
    const token = signToken({
      id: '123',
      email: 'test@example.com',
      role: 'student',
      name: 'Test Student'
    });
    expect(typeof token).toBe('string');
    expect(token.length).toBeGreaterThan(20);
  });

  it('should verify a valid token from an authorization header', () => {
    const payload = {
      id: '123',
      email: 'test@example.com',
      role: 'student',
      name: 'Test Student'
    };
    const token = signToken(payload);
    
    const mockReq = {
      headers: {
        authorization: `Bearer ${token}`
      }
    } as any;

    const decoded = verifyToken(mockReq);
    expect(decoded).not.toBeNull();
    expect(decoded?.email).toBe('test@example.com');
    expect(decoded?.role).toBe('student');
  });

  it('should return null for missing authorization header', () => {
    const mockReq = { headers: {} } as any;
    const decoded = verifyToken(mockReq);
    expect(decoded).toBeNull();
  });

  it('should return null for malformed token', () => {
    const mockReq = {
      headers: {
        authorization: 'Bearer invalid-token-string'
      }
    } as any;
    const decoded = verifyToken(mockReq);
    expect(decoded).toBeNull();
  });

  it('should allow access if role matches in requireRole', () => {
    const user = { id: '1', email: 'a@a.com', name: 'A', role: 'admin' };
    expect(requireRole(user, ['admin', 'faculty'])).toBe(true);
  });

  it('should deny access if role does not match in requireRole', () => {
    const user = { id: '1', email: 'a@a.com', name: 'A', role: 'student' };
    expect(requireRole(user, ['admin', 'faculty'])).toBe(false);
  });
});
