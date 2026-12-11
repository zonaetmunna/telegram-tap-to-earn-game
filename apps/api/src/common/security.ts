import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export interface JwtPayload {
  sub: string;
  tg?: number;
  role?: string;
  kind?: 'admin';
}

export function signUserToken(userId: string, telegramId: number): string {
  return jwt.sign({ sub: userId, tg: telegramId }, env.JWT_SECRET, {
    expiresIn: '30d',
  });
}

export function signAdminToken(adminId: string, role: string): string {
  return jwt.sign({ sub: adminId, role, kind: 'admin' }, env.JWT_SECRET, {
    expiresIn: '7d',
  });
}

export function verifyToken(token: string): JwtPayload | null {
  try {
    return jwt.verify(token, env.JWT_SECRET) as JwtPayload;
  } catch {
    return null;
  }
}

// Passwords use scrypt from node:crypto.
export function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(pw: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(pw, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(test));
}
