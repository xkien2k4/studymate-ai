import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { db } from './db.ts';

const JWT_SECRET = process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length > 0
  ? process.env.JWT_SECRET.trim()
  : crypto.randomBytes(32).toString('hex');

export interface AuthUser {
  id: number;
  full_name: string;
  email: string;
  student_id: string;
  major: string;
  university: string;
  avatar_url: string;
  preferred_language: string;
  theme_preference: string;
  created_at: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password: string, hash: string): boolean {
  return bcrypt.compareSync(password, hash);
}

export function signToken(userId: number, email: string): string {
  return jwt.sign({ userId, email }, JWT_SECRET, { expiresIn: '7d' });
}

export function sanitizeUser(row: Record<string, unknown>): AuthUser {
  return {
    id: Number(row.id),
    full_name: String(row.full_name ?? ''),
    email: String(row.email ?? ''),
    student_id: String(row.student_id ?? ''),
    major: String(row.major ?? 'Công nghệ thông tin'),
    university: String(row.university ?? ''),
    avatar_url: String(row.avatar_url ?? ''),
    preferred_language: String(row.preferred_language ?? 'vi'),
    theme_preference: String(row.theme_preference ?? 'light'),
    created_at: String(row.created_at ?? ''),
  };
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Bạn cần đăng nhập để thực hiện thao tác này.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ.' });
    return;
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET) as { userId: number; email: string };
    const row = db
      .prepare(
        `SELECT id, full_name, email, student_id, major, university, avatar_url, preferred_language, theme_preference, created_at
         FROM users WHERE id = ?`
      )
      .get(payload.userId) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(401).json({ error: 'Tài khoản không còn tồn tại.' });
      return;
    }

    req.user = sanitizeUser(row);
    next();
  } catch {
    res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ.' });
  }
}
