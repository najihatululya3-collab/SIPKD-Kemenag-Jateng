import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db.ts';
import { normalizeRole, type AuthAdminProfile, type EmployeeRole, type UserRole } from '../../src/types.ts';

export interface AuthenticatedRequest extends Request {
  authUser?: AuthAdminProfile;
  adminUser?: AuthAdminProfile;
  sessionToken?: string;
}

function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function computeInitials(name: string, fallback: string): string {
  const source = (name || fallback || 'AD').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function createSession(employeeId: string, remember: boolean): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const now = new Date();
  const ttlMs = remember ? 30 * 24 * 60 * 60_000 : 12 * 60 * 60_000;
  const expiresAt = new Date(now.getTime() + ttlMs).toISOString();

  // Opportunistically purge expired sessions
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now.toISOString());

  db.prepare(`
    INSERT INTO sessions (token_hash, employee_id, expires_at, created_at)
    VALUES (?, ?, ?, ?)
  `).run(tokenHash, employeeId, expiresAt, now.toISOString());

  return rawToken;
}

export function revokeSession(rawToken: string): void {
  const tokenHash = hashSessionToken(rawToken);
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
}

export function revokeAllSessionsForEmployee(employeeId: string): void {
  db.prepare('DELETE FROM sessions WHERE employee_id = ?').run(employeeId);
}

export function revokeOtherSessionsForEmployee(employeeId: string, keepRawToken: string): void {
  const keepHash = hashSessionToken(keepRawToken);
  db.prepare('DELETE FROM sessions WHERE employee_id = ? AND token_hash != ?').run(
    employeeId,
    keepHash
  );
}

interface SessionLookupRow {
  employee_id: string;
  expires_at: string;
  username: string | null;
  nip: string;
  name: string;
  unit: string;
  role: EmployeeRole;
  active: number;
  account_status: string | null;
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Sesi login diperlukan. Silakan masuk dengan NIP/Username dan Kata Sandi.',
    });
    return;
  }

  const rawToken = authHeader.slice(7).trim();
  if (!rawToken) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Token sesi kosong.' });
    return;
  }

  const tokenHash = hashSessionToken(rawToken);
  const row = db
    .prepare(`
      SELECT s.employee_id, s.expires_at, e.username, e.nip, e.name, e.unit, e.role, e.active, e.account_status
      FROM sessions s
      JOIN employees e ON e.id = s.employee_id
      WHERE s.token_hash = ?
    `)
    .get(tokenHash) as SessionLookupRow | undefined;

  if (!row) {
    res.status(401).json({
      error: 'INVALID_SESSION',
      message: 'Sesi tidak valid atau telah keluar. Silakan masuk kembali.',
    });
    return;
  }

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    res.status(401).json({
      error: 'SESSION_EXPIRED',
      message: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
    });
    return;
  }

  const accStatus = row.account_status || (Number(row.active) === 1 ? 'aktif' : 'nonaktif');
  if (accStatus === 'menunggu_verifikasi') {
    db.prepare('DELETE FROM sessions WHERE employee_id = ?').run(row.employee_id);
    res.status(403).json({
      error: 'ACCOUNT_PENDING_VERIFICATION',
      message: 'Akun Anda sedang menunggu verifikasi Super Admin dan belum dapat digunakan.',
    });
    return;
  }
  if (accStatus === 'ditolak') {
    db.prepare('DELETE FROM sessions WHERE employee_id = ?').run(row.employee_id);
    res.status(403).json({
      error: 'ACCOUNT_REJECTED',
      message: 'Pendaftaran akun Anda ditolak oleh Super Admin.',
    });
    return;
  }
  if (Number(row.active) !== 1 || accStatus !== 'aktif') {
    db.prepare('DELETE FROM sessions WHERE employee_id = ?').run(row.employee_id);
    res.status(403).json({
      error: 'ACCOUNT_DISABLED',
      message: 'Akun Anda telah dinonaktifkan oleh Super Admin. Silakan hubungi bagian Tata Usaha.',
    });
    return;
  }

  const normalizedRole: UserRole = normalizeRole(row.role);
  const profile: AuthAdminProfile = {
    id: row.employee_id,
    username: row.username || row.nip,
    nip: row.nip,
    name: row.name,
    unit: row.unit,
    role: normalizedRole,
    initials: computeInitials(row.name, row.username || row.nip),
  };

  req.sessionToken = rawToken;
  req.authUser = profile;
  if (normalizedRole === 'super_admin' || normalizedRole === 'admin') {
    req.adminUser = profile;
  }

  next();
}

export function requireRole(...allowedRoles: EmployeeRole[]) {
  const normalizedAllowed = new Set<UserRole>(allowedRoles.map((r) => normalizeRole(r)));
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Sesi login diperlukan.',
      });
      return;
    }

    const userRole = normalizeRole(req.authUser.role);
    if (!normalizedAllowed.has(userRole)) {
      res.status(403).json({
        error: 'FORBIDDEN_ROLE',
        message: 'Akun Anda tidak memiliki hak akses untuk fitur ini.',
      });
      return;
    }

    next();
  };
}

/**
 * Allows operational access for Super Admin and Admin (including legacy admin_bmn).
 * Pegawai and Satpam are blocked with 403 FORBIDDEN_ROLE.
 */
export function requireAdminAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  requireAuth(req, res, () => {
    const role = req.authUser ? normalizeRole(req.authUser.role) : null;
    if (role !== 'super_admin' && role !== 'admin') {
      res.status(403).json({
        error: 'FORBIDDEN_ROLE',
        message: 'Akses ini khusus untuk Super Admin atau Admin.',
      });
      return;
    }
    next();
  });
}

/**
 * Strictly allows ONLY Super Admin (used for account management endpoints).
 * Admin, Pegawai, and Satpam are blocked with 403 FORBIDDEN_ROLE.
 */
export function requireSuperAdminAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  requireAuth(req, res, () => {
    const role = req.authUser ? normalizeRole(req.authUser.role) : null;
    if (role !== 'super_admin') {
      res.status(403).json({
        error: 'FORBIDDEN_ROLE',
        message: 'Pengelolaan akun pengguna hanya dapat diakses oleh Super Admin.',
      });
      return;
    }
    next();
  });
}

/**
 * Authenticates physical gate barcode/QR scanner devices via X-Scanner-API-Key header
 * without requiring admin username/password login.
 */
export function requireScannerApiKey(req: Request, res: Response, next: NextFunction): void {
  const configuredKey = (process.env.SCANNER_API_KEY || '').trim();
  if (!configuredKey) {
    res.status(503).json({
      error: 'SCANNER_KEY_UNCONFIGURED',
      message:
        'SCANNER_API_KEY belum dikonfigurasi pada server. Atur variabel lingkungan SCANNER_API_KEY terlebih dahulu.',
    });
    return;
  }

  const provided = String(req.headers['x-scanner-api-key'] || '').trim();
  if (!provided) {
    res.status(401).json({
      error: 'MISSING_SCANNER_KEY',
      message: 'Header X-Scanner-API-Key wajib disertakan.',
    });
    return;
  }

  const expectedBuf = Buffer.from(configuredKey, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    res.status(401).json({
      error: 'INVALID_SCANNER_KEY',
      message: 'Kunci API scanner gerbang tidak valid.',
    });
    return;
  }

  next();
}
