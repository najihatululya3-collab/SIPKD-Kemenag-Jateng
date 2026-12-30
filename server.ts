import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import multer from 'multer';
import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  checkpointAndCloseDatabase,
  db,
  getDatabaseHealth,
  hashPassword,
  initDatabase,
  verifyPassword,
} from './server/db.ts';
import {
  computeInitials,
  createSession,
  requireAdminAuth,
  requireAuth,
  requireRole,
  requireScannerApiKey,
  requireSuperAdminAuth,
  revokeAllSessionsForEmployee,
  revokeOtherSessionsForEmployee,
  revokeSession,
  type AuthenticatedRequest,
} from './server/middleware/auth.ts';
import { accountAuditRepo } from './server/repositories/accountAuditRepo.ts';
import { bastRepo } from './server/repositories/bastRepo.ts';
import { employeesRepo } from './server/repositories/employeesRepo.ts';
import { gateLogsRepo } from './server/repositories/gateLogsRepo.ts';
import { maintenanceRepo } from './server/repositories/maintenanceRepo.ts';
import { requestsRepo } from './server/repositories/requestsRepo.ts';
import { settingsRepo } from './server/repositories/settingsRepo.ts';
import { usageTransactionsRepo } from './server/repositories/usageTransactionsRepo.ts';
import { vehiclesRepo } from './server/repositories/vehiclesRepo.ts';
import { processGateScan, type GateScanMode } from './server/services/gateScannerService.ts';
import {
  buildReportPayload,
  generateReportExcel,
  generateReportPdf,
  parseAndValidateReportFilters,
} from './server/services/reportService.ts';
import {
  normalizeRole,
  type AccountStatus,
  type Employee,
  type EmployeeRole,
  type MaintenanceConflict,
  type MaintenanceStatus,
  type PegawaiLoanRequest,
  type PegawaiPolicy,
  type PegawaiVehicle,
  type RequestStatus,
  type SatpamSummary,
  type UserRole,
  type VehicleCategory,
  type VehicleStatus,
} from './src/types.ts';

const PORT = (() => {
  const parsed = Number(process.env.PORT || 3000);
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 65535 ? parsed : 3000;
})();

function createRateLimiter(options: {
  windowMs: number;
  max: number;
  errorCode: string;
  message: string;
  keyFn?: (req: Request) => string;
}) {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of buckets) {
      if (v.resetAt <= now) buckets.delete(k);
    }
  }, Math.max(60_000, options.windowMs));
  cleanupTimer.unref?.();

  return (req: Request, res: Response, next: NextFunction): void => {
    const key = options.keyFn
      ? options.keyFn(req)
      : req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const current = buckets.get(key);
    if (!current || current.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }
    if (current.count >= options.max) {
      res.setHeader('Retry-After', String(Math.ceil((current.resetAt - now) / 1000)));
      res.status(429).json({
        error: options.errorCode,
        message: options.message,
      });
      return;
    }
    current.count += 1;
    next();
  };
}
const FLEET_IMAGE_BY_CATEGORY: Record<VehicleCategory, string> = {
  mpv: '/src/assets/images/car_innova_zenix_1797907461322.jpg',
  suv: '/src/assets/images/car_innova_zenix_1797907461322.jpg',
  minibus: '/src/assets/images/car_hiace_1797907461814.jpg',
};

const JAKARTA_DATE_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function isStartBeforeMinLeadDays(startIso: string, minLeadDays: number): boolean {
  const lead = Math.max(0, Math.round(minLeadDays));
  const todayStr = JAKARTA_DATE_FMT.format(new Date());
  const minDate = new Date(`${todayStr}T00:00:00.000Z`);
  minDate.setUTCDate(minDate.getUTCDate() + lead);
  const minDateStr = minDate.toISOString().slice(0, 10);
  const startDateStr = JAKARTA_DATE_FMT.format(new Date(startIso));
  return startDateStr < minDateStr;
}

function sanitizeText(val: unknown, maxLen = 250): string {
  return String(val ?? '')
    .trim()
    .slice(0, maxLen);
}

function escapeCsvCell(value: string): string {
  const cleaned = String(value ?? '');
  // Neutralize CSV formula injection for Excel/Calc
  const safe = /^[=+\-@\t\r]/.test(cleaned) ? `'${cleaned}` : cleaned;
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatScheduleLabels(startIso: string, endIso: string): {
  scheduleLabel: string;
  dateLabel: string;
} {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const dateFmt = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  });
  const timeFmt = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  });

  const startDate = dateFmt.format(start);
  const endDate = dateFmt.format(end);
  const startTime = timeFmt.format(start).replace('.', ':');
  const endTime = timeFmt.format(end).replace('.', ':');

  if (startDate === endDate) {
    return {
      dateLabel: startDate,
      scheduleLabel: `${startDate}, ${startTime} – ${endTime} WIB`,
    };
  }
  return {
    dateLabel: startDate,
    scheduleLabel: `${startDate} ${startTime} – ${endDate} ${endTime} WIB`,
  };
}

function parseIsoDate(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function parseMaxLoanDays(raw: string): number {
  const match = String(raw || '').match(/\d+/);
  const parsed = match ? Number(match[0]) : 3;
  if (!Number.isFinite(parsed) || parsed < 1) return 3;
  return Math.min(30, Math.round(parsed));
}

function buildPegawaiPolicy(): PegawaiPolicy {
  const s = settingsRepo.get();
  return {
    serviceHours: s.serviceHours,
    maxLoanDays: s.maxLoanDays,
    maxLoanDaysNumber: parseMaxLoanDays(s.maxLoanDays),
    minLeadDays: s.minLeadDays ?? 7,
  };
}

function buildSatpamSummary(): SatpamSummary {
  const todayStats = gateLogsRepo.getTodayStatsWib();
  const borrowedCount = vehiclesRepo
    .findAll({ includeInactive: false })
    .filter((v) => v.status === 'dipinjam').length;
  const activeTxCount = usageTransactionsRepo.countActive();
  return {
    ...todayStats,
    sedangDiluar: Math.max(borrowedCount, activeTxCount),
  };
}

function findOverlappingApprovedBookingsForMaintenance(
  vehicleId: string,
  startDate: string,
  endDate: string
): MaintenanceConflict[] {
  const startBoundIso = new Date(`${startDate}T00:00:00+07:00`).toISOString();
  const endBoundIso = new Date(`${endDate}T23:59:59+07:00`).toISOString();
  return requestsRepo
    .findAll()
    .filter(
      (r) =>
        r.vehicleId === vehicleId &&
        r.status === 'disetujui' &&
        r.startDatetime <= endBoundIso &&
        r.endDatetime >= startBoundIso
    )
    .map((r) => ({
      id: r.id,
      employeeName: r.employeeName,
      destination: r.destination,
      scheduleLabel: r.scheduleLabel,
      startDatetime: r.startDatetime,
      endDatetime: r.endDatetime,
    }));
}

function buildPegawaiVehicles(): PegawaiVehicle[] {
  const vehicles = vehiclesRepo.findAll({ includeInactive: false });
  const slotsMap = requestsRepo.findUpcomingApprovedSlotsByVehicle();
  const maintSlotsMap = maintenanceRepo.findUpcomingSlotsByVehicle();

  return vehicles.map((v) => ({
    id: v.id,
    vehicleCode: v.vehicleCode,
    name: v.name,
    brand: v.brand,
    plate: v.plate,
    year: v.year,
    transmission: v.transmission,
    seats: v.seats,
    category: v.category,
    status: v.status,
    active: v.active !== false,
    isBookedToday: Boolean(v.isBookedToday),
    image: v.image,
    odometer: v.odometer,
    upcomingBookings: [...(slotsMap[v.id] || []), ...(maintSlotsMap[v.id] || [])],
  }));
}

function buildPegawaiRequests(employeeId: string): PegawaiLoanRequest[] {
  const ownRequests = requestsRepo.findByEmployeeId(employeeId);
  const scanMap = gateLogsRepo.findScanTimesByLoanRequestIds(ownRequests.map((r) => r.id));
  const ownBastDocs = bastRepo.findByEmployeeId(employeeId);

  return ownRequests.map((reqItem) => {
    const scan = scanMap[reqItem.id];
    const matchingBast =
      ownBastDocs.find(
        (doc) =>
          doc.status !== 'dibatalkan' &&
          ((doc.vehicleId && doc.vehicleId === reqItem.vehicleId) || doc.plate === reqItem.plate) &&
          ((reqItem.status === 'selesai' && doc.status === 'lengkap') ||
            (reqItem.status === 'disetujui' && doc.status === 'menunggu_kembali'))
      ) ||
      ownBastDocs.find(
        (doc) =>
          doc.status !== 'dibatalkan' &&
          ((doc.vehicleId && doc.vehicleId === reqItem.vehicleId) || doc.plate === reqItem.plate)
      );

    return {
      ...reqItem,
      hasCheckedOut: Boolean(scan?.hasCheckedOut),
      gateCheckoutTime: scan?.checkoutTime ?? null,
      gateCheckinTime: scan?.checkinTime ?? null,
      bastId: matchingBast?.id ?? null,
      bastNomor: matchingBast?.nomor ?? null,
    };
  });
}

function handleSqliteConstraint(err: unknown, res: Response, fallbackMsg: string) {
  const msg = String((err as { message?: string })?.message || '');
  if (msg.includes('UNIQUE constraint failed')) {
    res.status(409).json({ error: 'DUPLICATE_RECORD', message: fallbackMsg });
    return;
  }
  res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Terjadi kesalahan pada server.' });
}

async function startServer() {
  initDatabase();
  vehiclesRepo.syncTodayBookingStatuses();

  const app = express();

  const vehicleUploadDir = path.resolve(
    process.cwd(),
    'uploads',
    'vehicles'
  );

  // Membuat folder penyimpanan jika belum tersedia
  fs.mkdirSync(vehicleUploadDir, { recursive: true });

  // Lokasi dan nama file foto kendaraan
  const vehicleStorage = multer.diskStorage({
    destination: (_req, _file, callback) => {
      callback(null, vehicleUploadDir);
    },
    filename: (_req, file, callback) => {
      const extensionByMime: Record<string, string> = {
        'image/jpeg': '.jpg',
        'image/png': '.png',
        'image/webp': '.webp',
      };

      const extension = extensionByMime[file.mimetype];

      callback(null, `${crypto.randomUUID()}${extension}`);
    },
  });

  // Validasi foto kendaraan
  const uploadVehicleImage = multer({
    storage: vehicleStorage,
    limits: {
      fileSize: 5 * 1024 * 1024,
    },
    fileFilter: (_req, file, callback) => {
      const allowedTypes = [
        'image/jpeg',
        'image/png',
        'image/webp',
      ];

      if (!allowedTypes.includes(file.mimetype)) {
        callback(new Error('Format foto harus JPG, JPEG, PNG, atau WEBP.'));
        return;
      }

      callback(null, true);
    },
  });

  app.disable('x-powered-by');
  if (process.env.TRUST_PROXY) {
    const tp = process.env.TRUST_PROXY.trim().toLowerCase();
    app.set('trust proxy', tp === 'true' ? 1 : tp === 'false' ? false : Number(tp) || 1);
  }
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
    if (process.env.NODE_ENV === 'production' && (req.secure || req.headers['x-forwarded-proto'] === 'https')) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });
  app.use(express.json({ limit: '2mb' }));

  // Scoped CORS for mobile web preview / configured production origins
  const allowedCorsOrigins = new Set(
    String(process.env.ALLOWED_CORS_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const origin = String(req.headers.origin || '').trim();
    const isLocalDevOrigin =
      process.env.NODE_ENV !== 'production' &&
      /^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)(:\d+)?$/i.test(
        origin
      );
    if (origin && (allowedCorsOrigins.has(origin) || isLocalDevOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-SIPKD-Client, X-Scanner-API-Key'
      );
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // =========================================================================
  // 1. PUBLIC HEALTH & PHYSICAL GATE SCANNER ENDPOINT (NO FIREBASE TOKEN)
  // =========================================================================
  const scanRateLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 60,
    errorCode: 'RATE_LIMITED',
    message: 'Terlalu banyak permintaan scan dalam 1 menit. Silakan tunggu sebentar.',
    keyFn: (req) => `${req.ip || req.socket.remoteAddress || 'unknown'}:${String((req as AuthenticatedRequest).authUser?.id || 'scanner')}`,
  });
  const sensitiveActionLimiter = createRateLimiter({
    windowMs: 15 * 60_000,
    max: 20,
    errorCode: 'RATE_LIMITED',
    message: 'Terlalu banyak permintaan sensitif. Silakan coba beberapa menit lagi.',
    keyFn: (req) => `${req.ip || req.socket.remoteAddress || 'unknown'}:${String((req as AuthenticatedRequest).authUser?.id || 'anon')}`,
  });
  const exportRateLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 20,
    errorCode: 'RATE_LIMITED',
    message: 'Terlalu banyak permintaan ekspor laporan. Tunggu sebentar sebelum mencoba lagi.',
  });
  const registerRateLimiter = createRateLimiter({
    windowMs: 15 * 60_000,
    max: 12,
    errorCode: 'RATE_LIMITED',
    message: 'Terlalu banyak percobaan pendaftaran akun dari perangkat ini. Silakan coba lagi dalam 15 menit.',
  });

  app.get('/api/health', (_req, res) => {
    const dbHealth = getDatabaseHealth();
    res.status(dbHealth.ok ? 200 : 503).json({
      ok: dbHealth.ok,
      service: 'sipkd-kemenag-jateng',
      database: dbHealth.ok ? 'ok' : 'unavailable',
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/gate/scan', requireScannerApiKey, scanRateLimiter, (req: Request, res: Response) => {
    const qrToken = sanitizeText(req.body?.qr_token ?? req.body?.qrToken, 80);
    if (!qrToken) {
      res.status(400).json({
        error: 'MISSING_QR_TOKEN',
        message: 'Field qr_token wajib diisi.',
      });
      return;
    }

    const result = processGateScan({
      qrToken,
      scannerDevice: sanitizeText(req.body?.scanner_device ?? req.body?.scannerDevice, 120),
      officer: sanitizeText(req.body?.officer, 100),
      odometer: req.body?.odometer,
      fuelLevel: sanitizeText(req.body?.fuel_level ?? req.body?.fuelLevel, 40),
      source: 'physical_scanner',
    });

    res.json(result);
  });

  // =========================================================================
  // 2. ADMIN BMN AUTHENTICATION (USERNAME / NIP + PASSWORD + SESSION TOKEN)
  // =========================================================================
  const loginAttempts = new Map<string, { count: number; resetAt: number }>();
  const loginCleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of loginAttempts) {
      if (v.resetAt <= now) loginAttempts.delete(k);
    }
  }, 5 * 60_000);
  loginCleanupTimer.unref?.();

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const rawUserKey = sanitizeText(req.body?.username, 120).toLowerCase();
    const pairKey = `${ip}::${rawUserKey}`;
    const now = Date.now();
    const ipBucket = loginAttempts.get(ip);
    const pairBucket = rawUserKey ? loginAttempts.get(pairKey) : undefined;
    if (
      (ipBucket && ipBucket.resetAt > now && ipBucket.count >= 25) ||
      (pairBucket && pairBucket.resetAt > now && pairBucket.count >= 8)
    ) {
      res.status(429).json({
        error: 'TOO_MANY_ATTEMPTS',
        message: 'Terlalu banyak percobaan login gagal. Coba lagi dalam 15 menit.',
      });
      return;
    }

    const username = sanitizeText(req.body?.username, 120);
    const password = String(req.body?.password ?? '');
    const remember = Boolean(req.body?.remember);

    if (!username || !password) {
      res.status(400).json({
        error: 'MISSING_CREDENTIALS',
        message: 'NIP / Username dan kata sandi wajib diisi.',
      });
      return;
    }

    const bumpBucket = (key: string) => {
      const current = loginAttempts.get(key);
      if (!current || current.resetAt <= now) {
        loginAttempts.set(key, { count: 1, resetAt: now + 15 * 60_000 });
      } else {
        current.count += 1;
      }
    };
    const recordFailure = () => {
      bumpBucket(ip);
      if (rawUserKey) bumpBucket(pairKey);
    };

    const emp = employeesRepo.findForLogin(username);
    if (!emp || !verifyPassword(password, emp.passwordHash)) {
      recordFailure();
      res.status(401).json({
        error: 'INVALID_CREDENTIALS',
        message: 'NIP / Username atau kata sandi salah.',
      });
      return;
    }

    const empStatus = emp.accountStatus || (emp.active === false ? 'nonaktif' : 'aktif');
    if (empStatus === 'menunggu_verifikasi') {
      res.status(403).json({
        error: 'ACCOUNT_PENDING_VERIFICATION',
        message:
          'Akun Anda sedang menunggu verifikasi Super Admin. Anda belum dapat masuk sebelum pendaftaran disetujui.',
        accountStatus: 'menunggu_verifikasi',
      });
      return;
    }

    if (empStatus === 'ditolak') {
      res.status(403).json({
        error: 'ACCOUNT_REJECTED',
        message: emp.rejectionReason
          ? `Pendaftaran akun Anda ditolak oleh Super Admin. Alasan: ${emp.rejectionReason}`
          : 'Pendaftaran akun Anda ditolak oleh Super Admin.',
        accountStatus: 'ditolak',
        rejectionReason: emp.rejectionReason || null,
        verifiedAt: emp.verifiedAt || null,
      });
      return;
    }

    if (emp.active === false || empStatus === 'nonaktif') {
      res.status(403).json({
        error: 'ACCOUNT_DISABLED',
        message: 'Akun Anda telah dinonaktifkan oleh Super Admin. Silakan hubungi bagian Tata Usaha.',
      });
      return;
    }

    const allowedRoles = new Set<EmployeeRole>(['super_admin', 'admin', 'admin_bmn', 'pegawai', 'satpam']);
    if (!allowedRoles.has(emp.role)) {
      res.status(403).json({
        error: 'FORBIDDEN_ROLE',
        message: 'Akun Anda belum memiliki peran aktif di SIPKD. Silakan hubungi Super Admin.',
      });
      return;
    }

    const normalizedRole = normalizeRole(emp.role);
    const isMobileClient =
      String(req.body?.client || '').toLowerCase() === 'mobile' ||
      String(req.headers['x-sipkd-client'] || '').toLowerCase() === 'mobile';
    if (isMobileClient && normalizedRole !== 'pegawai' && normalizedRole !== 'satpam') {
      res.status(403).json({
        error: 'MOBILE_ROLE_FORBIDDEN',
        message:
          'Aplikasi mobile SIPKD hanya diperuntukkan bagi akun Pegawai dan Satpam. Admin dan Super Admin silakan login melalui website.',
      });
      return;
    }

    loginAttempts.delete(pairKey);
    const token = createSession(emp.id, remember);

    res.json({
      token,
      user: {
        id: emp.id,
        username: emp.username || emp.nip,
        nip: emp.nip,
        name: emp.name,
        unit: emp.unit,
        role: normalizedRole,
        initials: computeInitials(emp.name, emp.username || emp.nip),
      },
    });
  });

  // Public self-registration strictly for Pegawai role (requires Super Admin verification)
  const PEGAWAI_UNIT_MAP: Record<string, string> = {
    madrasah: 'Bidang Pendidikan Madrasah',
    urais: 'Bidang Urusan Agama Islam',
    phu: 'Bidang Penyelenggaraan Haji & Umrah',
    umum: 'Subbag Umum & BMN',
  };
  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const PHONE_REGEX = /^[0-9+\-\s()]{6,25}$/;

  app.post('/api/auth/register', registerRateLimiter, (req: Request, res: Response) => {
    // Reject explicit role manipulation attempts via raw API calls
    if (req.body?.role !== undefined && String(req.body.role).trim() !== '' && String(req.body.role).trim().toLowerCase() !== 'pegawai') {
      res.status(403).json({
        error: 'ROLE_MANIPULATION_BLOCKED',
        message: 'Registrasi umum hanya menghasilkan akun Pegawai. Role tidak dapat dipilih atau diubah.',
      });
      return;
    }

    const name = sanitizeText(req.body?.name, 120);
    const nip = sanitizeText(req.body?.nip, 40).replace(/\s+/g, '');
    const email = sanitizeText(req.body?.email, 160).toLowerCase();
    const phone = sanitizeText(req.body?.phone, 40);
    const unitKeyRaw = sanitizeText(req.body?.unitKey, 32).toLowerCase();
    const password = String(req.body?.password ?? '');
    const confirmPassword = String(req.body?.confirmPassword ?? '');

    if (name.length < 3) {
      res.status(400).json({
        error: 'INVALID_NAME',
        message: 'Nama lengkap wajib diisi minimal 3 karakter.',
      });
      return;
    }

    if (!nip || !/^[A-Za-z0-9._-]{5,40}$/.test(nip)) {
      res.status(400).json({
        error: 'INVALID_NIP',
        message: 'NIP wajib diisi (5–40 karakter, hanya huruf, angka, titik, atau tanda hubung).',
      });
      return;
    }

    if (!email || !EMAIL_REGEX.test(email)) {
      res.status(400).json({
        error: 'INVALID_EMAIL',
        message: 'Format alamat email tidak valid.',
      });
      return;
    }

    if (!phone || !PHONE_REGEX.test(phone)) {
      res.status(400).json({
        error: 'INVALID_PHONE',
        message: 'Format nomor HP tidak valid (6–25 digit angka).',
      });
      return;
    }

    if (!Object.prototype.hasOwnProperty.call(PEGAWAI_UNIT_MAP, unitKeyRaw)) {
      res.status(400).json({
        error: 'INVALID_UNIT',
        message: 'Unit kerja wajib dipilih dari daftar yang tersedia.',
      });
      return;
    }

    if (password.length < 6 || password.length > 128) {
      res.status(400).json({
        error: 'WEAK_PASSWORD',
        message: 'Kata sandi wajib terdiri dari 6 hingga 128 karakter.',
      });
      return;
    }

    if (password !== confirmPassword) {
      res.status(400).json({
        error: 'PASSWORD_MISMATCH',
        message: 'Konfirmasi kata sandi tidak cocok.',
      });
      return;
    }

    const unitKey = unitKeyRaw as 'madrasah' | 'urais' | 'phu' | 'umum';
    const unit = PEGAWAI_UNIT_MAP[unitKey];
    const passwordHash = hashPassword(password);

    const registerTx = db.transaction(() => {
      if (employeesRepo.findByNipCompact(nip)) {
        return {
          status: 409,
          payload: {
            error: 'DUPLICATE_NIP',
            message: 'NIP tersebut sudah terdaftar dalam sistem.',
          },
        };
      }
      if (employeesRepo.findByEmailLower(email)) {
        return {
          status: 409,
          payload: {
            error: 'DUPLICATE_EMAIL',
            message: 'Alamat email tersebut sudah terdaftar dalam sistem.',
          },
        };
      }

      // Generate deterministic unique username derived from NIP
      let username = nip.toLowerCase();
      let suffix = 1;
      while (employeesRepo.findByUsernameLower(username)) {
        suffix += 1;
        username = `${nip.toLowerCase()}-${suffix}`;
      }

      const created = employeesRepo.createPendingPegawai({
        name,
        nip,
        username,
        passwordHash,
        email,
        unit,
        unitKey,
        phone,
      });

      accountAuditRepo.record({
        actorId: created.id,
        actorUsername: created.username,
        actorName: created.name,
        targetId: created.id,
        targetUsername: created.username,
        targetName: created.name,
        action: 'register_pegawai',
        summary: `Pendaftaran mandiri akun Pegawai baru (${created.nip} · ${created.email}) dari unit ${created.unit}. Status: Menunggu Verifikasi.`,
      });

      return {
        status: 201,
        payload: {
          ok: true,
          message:
            'Pendaftaran berhasil dikirim dan sedang menunggu verifikasi Super Admin. Anda dapat masuk setelah akun disetujui.',
          registration: {
            id: created.id,
            name: created.name,
            nip: created.nip,
            email: created.email,
            phone: created.phone,
            unit: created.unit,
            unitKey: created.unitKey,
            role: 'pegawai',
            accountStatus: 'menunggu_verifikasi',
            createdAt: created.createdAt,
          },
        },
      };
    });

    try {
      const outcome = registerTx.immediate();
      res.status(outcome.status).json(outcome.payload);
    } catch (err) {
      handleSqliteConstraint(err, res, 'NIP atau alamat email sudah terdaftar.');
    }
  });

  // Password-verified status lookup so applicants can inspect pending/rejection reason safely
  app.post('/api/auth/registration-status', sensitiveActionLimiter, (req: Request, res: Response) => {
    const identifier = sanitizeText(req.body?.identifier ?? req.body?.username, 160);
    const password = String(req.body?.password ?? '');
    if (!identifier || !password) {
      res.status(400).json({
        error: 'MISSING_CREDENTIALS',
        message: 'NIP / Email dan kata sandi wajib diisi untuk memeriksa status pendaftaran.',
      });
      return;
    }

    const emp = employeesRepo.findForLogin(identifier);
    if (!emp || !verifyPassword(password, emp.passwordHash)) {
      res.status(401).json({
        error: 'INVALID_CREDENTIALS',
        message: 'NIP / Email atau kata sandi tidak sesuai.',
      });
      return;
    }

    res.json({
      status: {
        id: emp.id,
        name: emp.name,
        nip: emp.nip,
        email: emp.email,
        unit: emp.unit,
        role: normalizeRole(emp.role),
        accountStatus: emp.accountStatus || (emp.active === false ? 'nonaktif' : 'aktif'),
        rejectionReason: emp.rejectionReason || null,
        createdAt: emp.createdAt || null,
        verifiedAt: emp.verifiedAt || null,
        verifiedByName: emp.verifiedByName || null,
      },
    });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.sessionToken) {
      revokeSession(req.sessionToken);
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: req.authUser });
  });

  app.post('/api/auth/change-password', requireAuth, sensitiveActionLimiter, (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUser!.id;
    const currentPassword = String(req.body?.currentPassword ?? '');
    const newPassword = String(req.body?.newPassword ?? '').trim();

    if (!currentPassword) {
      res.status(400).json({
        error: 'MISSING_CURRENT_PASSWORD',
        message: 'Kata sandi saat ini wajib diisi.',
      });
      return;
    }

    if (newPassword.length < 6) {
      res.status(400).json({
        error: 'WEAK_PASSWORD',
        message: 'Kata sandi baru minimal 6 karakter.',
      });
      return;
    }

    const withSecret = employeesRepo.findForLogin(req.authUser!.username || req.authUser!.nip);
    if (!withSecret || withSecret.id !== userId) {
      res.status(404).json({
        error: 'NOT_FOUND',
        message: 'Akun pengguna tidak ditemukan.',
      });
      return;
    }

    if (!verifyPassword(currentPassword, withSecret.passwordHash)) {
      res.status(401).json({
        error: 'INVALID_CURRENT_PASSWORD',
        message: 'Kata sandi saat ini tidak sesuai.',
      });
      return;
    }

    if (verifyPassword(newPassword, withSecret.passwordHash)) {
      res.status(400).json({
        error: 'SAME_PASSWORD',
        message: 'Kata sandi baru harus berbeda dari kata sandi saat ini.',
      });
      return;
    }

    employeesRepo.updatePasswordHash(userId, hashPassword(newPassword));
    if (req.sessionToken) {
      revokeOtherSessionsForEmployee(userId, req.sessionToken);
    }

    accountAuditRepo.record({
      actorId: req.authUser!.id,
      actorUsername: req.authUser!.username,
      actorName: req.authUser!.name,
      targetId: req.authUser!.id,
      targetUsername: req.authUser!.username,
      targetName: req.authUser!.name,
      action: 'self_change_password',
      summary: 'Pengguna mengganti kata sandi akun sendiri.',
    });

    res.json({ ok: true });
  });

  app.get('/api/bootstrap', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const vehicles = vehiclesRepo.findAll();
    const isSuperAdmin = req.authUser && normalizeRole(req.authUser.role) === 'super_admin';
    res.json({
      user: req.adminUser,
      vehicles,
      requests: requestsRepo.findAll(),
      gateLogs: gateLogsRepo.findAll(),
      usageTransactions: usageTransactionsRepo.findAll(),
      maintenanceRecords: maintenanceRepo.findAll(),
      bastDocs: bastRepo.findAll(),
      // Admin must NOT receive account directory or registrations over the API
      employees: isSuperAdmin ? employeesRepo.findAll() : [],
      pendingRegistrationsCount: isSuperAdmin ? employeesRepo.countPendingRegistrations() : 0,
      settings: settingsRepo.get(),
    });
  });

  // --- VEHICLES ---
  app.get('/api/vehicles', requireAdminAuth, (_req, res) => {
    res.json({ vehicles: vehiclesRepo.findAll() });
  });

  app.get('/api/vehicles/:id/qr', requireAdminAuth, (req: Request, res: Response) => {
    const id = sanitizeText(req.params.id, 64);
    const vehicle = vehiclesRepo.findById(id);
    if (!vehicle) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Unit armada tidak ditemukan.' });
      return;
    }
    res.json({
      qr: {
        id: vehicle.id,
        vehicleCode: vehicle.vehicleCode,
        name: vehicle.name,
        brand: vehicle.brand,
        plate: vehicle.plate,
        qrToken: vehicle.qrToken,
        status: vehicle.status,
        active: vehicle.active !== false,
      },
    });
  });

  app.post('/api/vehicles', requireAdminAuth, (req: Request, res: Response) => {
    const vehicleCode = sanitizeText(req.body?.vehicleCode, 32).toUpperCase() || null;
    const name = sanitizeText(req.body?.name, 120);
    const brand = sanitizeText(req.body?.brand, 60) || null;
    const plate = sanitizeText(req.body?.plate, 32).toUpperCase();
    const year = Number(req.body?.year);
    const transmission = req.body?.transmission === 'Manual' ? 'Manual' : 'Matic';
    const seats = Number(req.body?.seats) || 7;
    const category: VehicleCategory = ['mpv', 'suv', 'minibus'].includes(req.body?.category)
      ? req.body.category
      : 'mpv';
    const rawStatus = String(req.body?.status ?? 'tersedia');
    const status: VehicleStatus =
      rawStatus === 'perawatan' || rawStatus === 'dipinjam' ? rawStatus : 'tersedia';
    const chassisNumber = sanitizeText(req.body?.chassisNumber, 80) || null;
    const engineNumber = sanitizeText(req.body?.engineNumber, 80) || null;
    const odometer = Math.max(0, Math.round(Number(req.body?.odometer) || 0));
    const note = sanitizeText(req.body?.note, 250) || null;

    if (!name || !plate || !Number.isFinite(year) || year < 1990 || year > 2035) {
      res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'Nama kendaraan, nomor polisi, dan tahun valid wajib diisi.',
      });
      return;
    }

    try {
      const created = vehiclesRepo.create({
        vehicleCode,
        name,
        brand,
        plate,
        year,
        transmission,
        seats: Math.min(30, Math.max(2, Math.round(seats))),
        category,
        status,
        active: req.body?.active !== false,
        chassisNumber,
        engineNumber,
        image: FLEET_IMAGE_BY_CATEGORY[category],
        odometer,
        note,
      });
      res.status(201).json({ vehicle: created });
    } catch (err) {
      handleSqliteConstraint(
        err,
        res,
        `Kode kendaraan ${vehicleCode || ''} atau nomor polisi ${plate} sudah terdaftar di armada.`
      );
    }
  });
  // Upload atau mengganti foto kendaraan
app.post(
  '/api/vehicles/:id/image',
  requireAdminAuth,
  (req: Request, res: Response, next: NextFunction) => {
    uploadVehicleImage.single('image')(req, res, (err) => {
      if (err) {
        res.status(400).json({
          error: 'UPLOAD_FAILED',
          message: err.message || 'Gagal mengunggah foto kendaraan.',
        });
        return;
      }

      next();
    });
  },
  (req: Request, res: Response) => {
    const id = sanitizeText(req.params.id, 64);
    const existing = vehiclesRepo.findById(id);

    if (!existing) {
      if (req.file) fs.unlinkSync(req.file.path);

      res.status(404).json({
        error: 'VEHICLE_NOT_FOUND',
        message: 'Kendaraan tidak ditemukan.',
      });
      return;
    }

    if (!req.file) {
      res.status(400).json({
        error: 'IMAGE_REQUIRED',
        message: 'Pilih foto kendaraan terlebih dahulu.',
      });
      return;
    }

    try {
      const imageUrl = `/uploads/vehicles/${req.file.filename}`;

      const updated = vehiclesRepo.update(id, {
        image: imageUrl,
      });

      // Hapus foto lama jika sebelumnya merupakan hasil upload.
      if (existing.image?.startsWith('/uploads/vehicles/')) {
        const oldImagePath = path.resolve(
          process.cwd(),
          existing.image.replace(/^\/+/, '')
        );

        if (fs.existsSync(oldImagePath)) {
          fs.unlinkSync(oldImagePath);
        }
      }

      res.json({ vehicle: updated });
    } catch (err) {
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }

      console.error('Gagal menyimpan foto kendaraan:', err);

      res.status(500).json({
        error: 'IMAGE_SAVE_FAILED',
        message: 'Foto kendaraan gagal disimpan.',
      });
    }
  }
);

  app.put('/api/vehicles/:id', requireAdminAuth, (req: Request, res: Response) => {
    const id = sanitizeText(req.params.id, 64);
    const existing = vehiclesRepo.findById(id);
    if (!existing) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Unit armada tidak ditemukan.' });
      return;
    }

    const patch: Parameters<typeof vehiclesRepo.update>[1] = {};
    if (req.body?.image !== undefined) {
  patch.image = req.body.image === null
    ? null
    : sanitizeText(req.body.image, 500);
}

    if (req.body?.vehicleCode !== undefined) {
      patch.vehicleCode = sanitizeText(req.body.vehicleCode, 32).toUpperCase() || null;
    }
    if (req.body?.name !== undefined) {
      const nextName = sanitizeText(req.body.name, 120);
      if (!nextName) {
        res.status(400).json({ error: 'INVALID_INPUT', message: 'Nama kendaraan wajib diisi.' });
        return;
      }
      patch.name = nextName;
    }
    if (req.body?.brand !== undefined) {
      patch.brand = sanitizeText(req.body.brand, 60) || null;
    }
    if (req.body?.plate !== undefined) {
      const nextPlate = sanitizeText(req.body.plate, 32).toUpperCase();
      if (!nextPlate) {
        res.status(400).json({ error: 'INVALID_INPUT', message: 'Nomor polisi wajib diisi.' });
        return;
      }
      patch.plate = nextPlate;
    }
    if (req.body?.year !== undefined) {
      const y = Number(req.body.year);
      if (Number.isFinite(y) && y >= 1990 && y <= 2035) patch.year = y;
    }
    if (req.body?.transmission === 'Matic' || req.body?.transmission === 'Manual') {
      patch.transmission = req.body.transmission;
    }
    if (req.body?.seats !== undefined) {
      const s = Number(req.body.seats);
      if (Number.isFinite(s) && s >= 2 && s <= 30) patch.seats = Math.round(s);
    }
    if (['mpv', 'suv', 'minibus'].includes(req.body?.category)) {
      patch.category = req.body.category as VehicleCategory;
    }
    if (['tersedia', 'dibooking_hari_ini', 'dipinjam', 'perawatan'].includes(req.body?.status)) {
      const nextStatus = (
        req.body.status === 'dibooking_hari_ini' ? 'tersedia' : req.body.status
      ) as VehicleStatus;
      if (nextStatus === 'perawatan') {
        const activeTx = usageTransactionsRepo.findActiveByVehicleId(id);
        if (activeTx || existing.status === 'dipinjam') {
          res.status(409).json({
            error: 'VEHICLE_ACTIVE_TRANSACTION',
            message: `${existing.name} (${existing.plate}) sedang memiliki transaksi penggunaan aktif dan tidak boleh diubah menjadi Perawatan sebelum dikembalikan.`,
          });
          return;
        }
      }
      patch.status = nextStatus;
    }
    if (typeof req.body?.active === 'boolean') {
      if (!req.body.active && existing.status === 'dipinjam') {
        res.status(409).json({
          error: 'VEHICLE_CURRENTLY_BORROWED',
          message: 'Kendaraan sedang dipinjam dan belum dikembalikan. Selesaikan pengembalian sebelum menonaktifkan.',
        });
        return;
      }
      patch.active = req.body.active;
    }
    if (req.body?.chassisNumber !== undefined) {
      patch.chassisNumber = sanitizeText(req.body.chassisNumber, 80) || null;
    }
    if (req.body?.engineNumber !== undefined) {
      patch.engineNumber = sanitizeText(req.body.engineNumber, 80) || null;
    }
    if (req.body?.odometer !== undefined) {
      const o = Number(req.body.odometer);
      if (Number.isFinite(o) && o >= 0) patch.odometer = Math.round(o);
    }
    if (req.body?.note !== undefined) {
      patch.note = sanitizeText(req.body.note, 250) || null;
    }

    try {
      const updated = vehiclesRepo.update(id, patch);
      res.json({ vehicle: updated });
    } catch (err) {
      handleSqliteConstraint(err, res, 'Kode kendaraan atau nomor polisi tersebut sudah digunakan unit lain.');
    }
  });

  app.patch('/api/vehicles/:id/status', requireAdminAuth, (req: Request, res: Response) => {
    const id = sanitizeText(req.params.id, 64);
    if (typeof req.body?.active !== 'boolean') {
      res.status(400).json({
        error: 'INVALID_STATUS',
        message: 'Field active (true/false) wajib diisi.',
      });
      return;
    }

    const existing = vehiclesRepo.findById(id);
    if (!existing) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Unit armada tidak ditemukan.' });
      return;
    }

    if (!req.body.active) {
      if (existing.status === 'dipinjam') {
        res.status(409).json({
          error: 'VEHICLE_CURRENTLY_BORROWED',
          message: `${existing.name} (${existing.plate}) sedang dipinjam dan belum dikembalikan.`,
        });
        return;
      }
      const counts = vehiclesRepo.getUsageCounts(id);
      if (counts.activeBookings > 0) {
        res.status(409).json({
          error: 'VEHICLE_HAS_ACTIVE_BOOKING',
          message: `${existing.name} (${existing.plate}) masih memiliki ${counts.activeBookings} pengajuan aktif (menunggu/disetujui). Batalkan atau selesaikan pengajuan terlebih dahulu.`,
        });
        return;
      }
    }

    const updated = vehiclesRepo.setActive(id, req.body.active);
    res.json({ vehicle: updated });
  });

  app.delete('/api/vehicles/:id', requireAdminAuth, (req: Request, res: Response) => {
    const id = sanitizeText(req.params.id, 64);
    const existing = vehiclesRepo.findById(id);
    if (!existing) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Unit armada tidak ditemukan.' });
      return;
    }

    if (existing.status === 'dipinjam') {
      res.status(409).json({
        error: 'VEHICLE_HAS_HISTORY',
        canDeactivate: false,
        message: `${existing.name} (${existing.plate}) sedang dipinjam sehingga tidak dapat dihapus.`,
      });
      return;
    }

    const counts = vehiclesRepo.getUsageCounts(id);
    if (
      counts.activeBookings > 0 ||
      counts.totalRequests > 0 ||
      counts.gateLogs > 0 ||
      counts.bastDocs > 0 ||
      Number(counts.maintenanceRecords || 0) > 0
    ) {
      const reasons: string[] = [];
      if (counts.activeBookings > 0) reasons.push(`${counts.activeBookings} pengajuan aktif`);
      else if (counts.totalRequests > 0) reasons.push(`${counts.totalRequests} riwayat pengajuan`);
      if (counts.gateLogs > 0) reasons.push(`${counts.gateLogs} log scan gerbang`);
      if (counts.bastDocs > 0) reasons.push(`${counts.bastDocs} dokumen BAST`);
      if (Number(counts.maintenanceRecords || 0) > 0) {
        reasons.push(`${counts.maintenanceRecords} riwayat perawatan`);
      }

      res.status(409).json({
        error: 'VEHICLE_HAS_HISTORY',
        canDeactivate: counts.activeBookings === 0,
        usageCounts: counts,
        message: `Kendaraan tidak dapat dihapus karena masih terhubung dengan ${reasons.join(', ')}. Nonaktifkan kendaraan agar riwayat dan jejak audit tetap aman.`,
      });
      return;
    }

    const deleted = vehiclesRepo.hardDelete(id);
    if (!deleted) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Unit armada tidak ditemukan.' });
      return;
    }

    res.json({ ok: true, vehicles: vehiclesRepo.findAll() });
  });

  app.post('/api/vehicles/:id/reset-qr', requireAdminAuth, (req: Request, res: Response) => {
    const updated = vehiclesRepo.resetQrToken(sanitizeText(req.params.id, 64));
    if (!updated) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Unit armada tidak ditemukan.' });
      return;
    }
    res.json({ vehicle: updated });
  });

  // --- LOAN REQUESTS (NO DELETE — SOFT CANCEL ONLY) ---
  app.get('/api/requests', requireAdminAuth, (_req, res) => {
    res.json({ requests: requestsRepo.findAll() });
  });

  app.post('/api/requests', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const employeeName = sanitizeText(req.body?.employeeName, 120);
    const nip = sanitizeText(req.body?.nip, 40) || '198801012015031001';
    const bidang = sanitizeText(req.body?.bidang, 120) || 'Subbag Umum & BMN';
    const vehicleId = sanitizeText(req.body?.vehicleId, 64);
    const destination = sanitizeText(req.body?.destination, 200);
    const keperluan = sanitizeText(req.body?.keperluan, 500) || destination;
    const startDatetime = parseIsoDate(req.body?.startDatetime);
    const endDatetime = parseIsoDate(req.body?.endDatetime);
    const autoApprove = req.body?.autoApprove === true || req.body?.autoApprove === 'true';
    const needsDriver = req.body?.needsDriver === true || req.body?.needsDriver === 'true';
    const driverName = sanitizeText(req.body?.driverName, 120) || null;

    if (!employeeName || !vehicleId || !destination || !startDatetime || !endDatetime) {
      res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'Nama pemohon, kendaraan, tujuan, serta jadwal mulai dan selesai wajib diisi.',
      });
      return;
    }

    if (keperluan.length < 5) {
      res.status(400).json({
        error: 'INVALID_PURPOSE',
        message: 'Keperluan peminjaman wajib diisi minimal 5 karakter.',
      });
      return;
    }

    if (new Date(endDatetime).getTime() <= new Date(startDatetime).getTime()) {
      res.status(400).json({
        error: 'INVALID_SCHEDULE',
        message: 'Tanggal & waktu selesai peminjaman harus setelah tanggal & waktu mulai.',
      });
      return;
    }

    const createTx = db.transaction(() => {
      const vehicle = vehiclesRepo.findById(vehicleId);
      if (!vehicle) {
        return {
          status: 404,
          payload: { error: 'VEHICLE_NOT_FOUND', message: 'Kendaraan tidak ditemukan.' },
        };
      }
      if (vehicle.active === false) {
        return {
          status: 409,
          payload: {
            error: 'VEHICLE_INACTIVE',
            message: `${vehicle.name} (${vehicle.plate}) sudah dinonaktifkan dan tidak dapat dipinjam.`,
          },
        };
      }
      if (vehicle.status === 'perawatan') {
        return {
          status: 409,
          payload: {
            error: 'VEHICLE_IN_MAINTENANCE',
            message: `${vehicle.name} (${vehicle.plate}) sedang dalam status Perawatan/Servis dan tidak dapat dipilih.`,
          },
        };
      }
      const maintConflict = maintenanceRepo.findOverlappingForLoan(vehicle.id, startDatetime, endDatetime);
      if (maintConflict) {
        return {
          status: 409,
          payload: {
            error: 'MAINTENANCE_CONFLICT',
            message: `${vehicle.name} (${vehicle.plate}) memiliki jadwal perawatan "${maintConflict.jenis}" pada ${maintConflict.startDate} s.d. ${maintConflict.endDate}.`,
          },
        };
      }
      const conflict = requestsRepo.findOverlapping({
        vehicleId: vehicle.id,
        startDatetime,
        endDatetime,
        statuses: autoApprove ? ['disetujui'] : ['disetujui', 'menunggu'],
      });
      if (conflict) {
        return {
          status: 409,
          payload: {
            error: 'SCHEDULE_CONFLICT',
            message: `Jadwal bentrok dengan pengajuan #${conflict.id} (${conflict.employeeName}, ${conflict.scheduleLabel}).`,
            conflict,
          },
        };
      }

      const { scheduleLabel, dateLabel } = formatScheduleLabels(startDatetime, endDatetime);
      const created = requestsRepo.create({
        employeeName,
        nip,
        bidang,
        vehicleId: vehicle.id,
        vehicleName: vehicle.name,
        plate: vehicle.plate,
        destination,
        keperluan,
        startDatetime,
        endDatetime,
        scheduleLabel,
        dateLabel,
        needsDriver: needsDriver || Boolean(driverName),
        driverName,
        status: autoApprove ? 'disetujui' : 'menunggu',
        adminNote: autoApprove
          ? `Disetujui langsung oleh ${req.adminUser?.name || 'Admin'}.`
          : null,
      });
      vehiclesRepo.syncTodayBookingStatuses();
      return {
        status: 201,
        payload: {
          request: created,
          vehicles: vehiclesRepo.findAll(),
        },
      };
    });

    const outcome = createTx.immediate();
    res.status(outcome.status).json(outcome.payload);
  });

  app.patch('/api/requests/:id/status', requireAdminAuth, (req: Request, res: Response) => {
    const id = sanitizeText(req.params.id, 64);
    const nextStatus = req.body?.status as RequestStatus;
    const rawNote = sanitizeText(req.body?.adminNote, 300);
    const rawRejectionReason = sanitizeText(req.body?.rejectionReason, 300);
    const hasDriverName = req.body?.driverName !== undefined;
    const rawDriverName = hasDriverName ? sanitizeText(req.body?.driverName, 120) || null : undefined;

    if (!['disetujui', 'ditolak', 'selesai'].includes(nextStatus)) {
      res.status(400).json({
        error: 'INVALID_STATUS',
        message: 'Status pengajuan harus disetujui, ditolak, atau selesai.',
      });
      return;
    }

    const transitionTx = db.transaction(() => {
      const existing = requestsRepo.findById(id);
      if (!existing) {
        return {
          status: 404,
          payload: { error: 'NOT_FOUND', message: 'Pengajuan tidak ditemukan.' },
        };
      }

      if (existing.status === 'dibatalkan') {
        return {
          status: 409,
          payload: {
            error: 'ALREADY_CANCELLED',
            message: 'Pengajuan yang sudah dibatalkan tidak dapat diubah statusnya.',
          },
        };
      }

      if (existing.status === 'selesai') {
        return {
          status: 409,
          payload: {
            error: 'ALREADY_COMPLETED',
            message: 'Pengajuan yang sudah selesai tidak dapat diubah statusnya kembali.',
          },
        };
      }

      if (nextStatus === 'selesai' && existing.status !== 'disetujui') {
        return {
          status: 409,
          payload: {
            error: 'INVALID_TRANSITION',
            message: 'Hanya pengajuan berstatus disetujui yang dapat ditandai selesai.',
          },
        };
      }

      if (nextStatus === 'ditolak') {
        const reason = rawRejectionReason || rawNote;
        if (!reason || reason.length < 3) {
          return {
            status: 400,
            payload: {
              error: 'REJECTION_REASON_REQUIRED',
              message: 'Alasan penolakan wajib diisi minimal 3 karakter.',
            },
          };
        }
        const updated = requestsRepo.updateStatus(id, 'ditolak', reason, reason);
        vehiclesRepo.syncTodayBookingStatuses();
        return {
          status: 200,
          payload: {
            request: updated,
            vehicles: vehiclesRepo.findAll(),
          },
        };
      }

      if (nextStatus === 'disetujui') {
        const vehicle = vehiclesRepo.findById(existing.vehicleId);
        if (!vehicle) {
          return {
            status: 404,
            payload: {
              error: 'VEHICLE_NOT_FOUND',
              message: 'Kendaraan terkait tidak ditemukan pada database armada.',
            },
          };
        }
        if (vehicle.active === false) {
          return {
            status: 409,
            payload: {
              error: 'VEHICLE_INACTIVE',
              message: `Tidak dapat menyetujui karena ${vehicle.name} (${vehicle.plate}) sudah dinonaktifkan.`,
            },
          };
        }
        if (vehicle.status === 'perawatan') {
          return {
            status: 409,
            payload: {
              error: 'VEHICLE_IN_MAINTENANCE',
              message: `Tidak dapat menyetujui karena ${vehicle.name} (${vehicle.plate}) sedang dalam perawatan.`,
            },
          };
        }

        const maintConflict = maintenanceRepo.findOverlappingForLoan(
          existing.vehicleId,
          existing.startDatetime,
          existing.endDatetime
        );
        if (maintConflict) {
          return {
            status: 409,
            payload: {
              error: 'MAINTENANCE_CONFLICT',
              message: `Tidak dapat menyetujui karena jadwal bertabrakan dengan perawatan "${maintConflict.jenis}" (${maintConflict.startDate} s.d. ${maintConflict.endDate}).`,
            },
          };
        }

        const conflict = requestsRepo.findOverlapping({
          vehicleId: existing.vehicleId,
          startDatetime: existing.startDatetime,
          endDatetime: existing.endDatetime,
          excludeRequestId: existing.id,
          statuses: ['disetujui'],
        });
        if (conflict) {
          return {
            status: 409,
            payload: {
              error: 'SCHEDULE_CONFLICT',
              message: `Tidak dapat menyetujui karena jadwal bentrok dengan #${conflict.id} (${conflict.employeeName}, ${conflict.scheduleLabel}).`,
              conflict,
            },
          };
        }
      }

      const updated = requestsRepo.updateStatus(
        id,
        nextStatus,
        rawNote || null,
        null,
        nextStatus === 'disetujui' ? rawDriverName : undefined
      );
      vehiclesRepo.syncTodayBookingStatuses();
      return {
        status: 200,
        payload: {
          request: updated,
          vehicles: vehiclesRepo.findAll(),
        },
      };
    });

    const outcome = transitionTx.immediate();
    res.status(outcome.status).json(outcome.payload);
  });

  // Soft cancellation for BMN audit compliance (replaces hard DELETE)
  app.patch('/api/requests/:id/cancel', requireAdminAuth, (req: Request, res: Response) => {
    const id = sanitizeText(req.params.id, 64);
    const reason = sanitizeText(req.body?.reason, 300);
    if (!reason || reason.length < 3) {
      res.status(400).json({
        error: 'REASON_REQUIRED',
        message: 'Alasan pembatalan wajib diisi minimal 3 karakter untuk jejak audit BMN.',
      });
      return;
    }

    const existing = requestsRepo.findById(id);
    if (!existing) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Pengajuan tidak ditemukan.' });
      return;
    }
    if (existing.status === 'dibatalkan') {
      res.status(409).json({ error: 'ALREADY_CANCELLED', message: 'Pengajuan sudah berstatus dibatalkan.' });
      return;
    }

    const updated = requestsRepo.cancel(id, reason);
    vehiclesRepo.syncTodayBookingStatuses();

    res.json({
      request: updated,
      vehicles: vehiclesRepo.findAll(),
    });
  });

  // --- GATE LOGS (APPEND-ONLY — STRICTLY NO DELETE) & LOCALHOST SIMULATOR ---
  app.get('/api/gate-logs', requireAdminAuth, (_req, res) => {
    res.json({ gateLogs: gateLogsRepo.findAll() });
  });

  app.post(
    '/api/gate/simulate-scan',
    requireAuth,
    requireRole('super_admin', 'admin', 'satpam'),
    (req: AuthenticatedRequest, res: Response) => {
      const qrToken = sanitizeText(req.body?.qrToken ?? req.body?.qr_token, 80);
      if (!qrToken) {
        res.status(400).json({
          error: 'MISSING_QR_TOKEN',
          message: 'Token QR wajib diisi.',
        });
        return;
      }

      const rawMode = String(req.body?.mode ?? 'auto');
      const mode: GateScanMode =
        rawMode === 'keluar' || rawMode === 'kembali' ? rawMode : 'auto';

      const actor = req.authUser!;
      const actorRole = normalizeRole(actor.role);
      const result = processGateScan({
        qrToken,
        mode,
        scannerDevice:
          sanitizeText(req.body?.scannerDevice, 120) ||
          (actorRole === 'satpam' ? 'Kamera QR Mobile/Web Satpam' : 'Simulasi Scanner USB'),
        officerId: actor.id,
        officerUsername: actor.username,
        officer: actorRole === 'satpam' ? actor.name : `${actor.name} (Simulasi)`,
        odometer: req.body?.odometer,
        fuelLevel: sanitizeText(req.body?.fuelLevel, 40) || '3/4 Tangki',
        source: actorRole === 'satpam' ? 'satpam_camera' : 'localhost_simulator',
      });

      const visibleLogs =
        actorRole === 'satpam'
          ? gateLogsRepo.findByOfficer(actor.id, actor.name)
          : gateLogsRepo.findAll();

      res.json({
        result,
        vehicles: vehiclesRepo.findAll(),
        requests:
          actorRole === 'satpam'
            ? requestsRepo.findAll().filter((r) => r.status === 'disetujui')
            : requestsRepo.findAll(),
        gateLogs: visibleLogs,
        usageTransactions:
          actorRole === 'satpam'
            ? usageTransactionsRepo.findActive()
            : usageTransactionsRepo.findAll(),
        satpamSummary: buildSatpamSummary(),
      });
    }
  );

  // --- MAINTENANCE RECORDS (ADMIN & SUPER ADMIN ONLY — NO DELETE FOR AUDIT HISTORY) ---
  app.get('/api/maintenance', requireAdminAuth, (_req: Request, res: Response) => {
    res.json({
      maintenanceRecords: maintenanceRepo.findAll(),
      vehicles: vehiclesRepo.findAll(),
    });
  });

  app.get('/api/maintenance/:id', requireAdminAuth, (req: Request, res: Response) => {
    const record = maintenanceRepo.findById(sanitizeText(req.params.id, 64));
    if (!record) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Catatan perawatan tidak ditemukan.' });
      return;
    }
    res.json({ maintenanceRecord: record });
  });

  app.post('/api/maintenance', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const actor = req.authUser!;
    const vehicleId = sanitizeText(req.body?.vehicleId, 64);
    const jenis = sanitizeText(req.body?.jenis, 160);
    const bengkel = sanitizeText(req.body?.bengkel, 160) || '-';
    const startDate = sanitizeText(req.body?.startDate, 20);
    const endDate = sanitizeText(req.body?.endDate, 20);
    const biayaEstimasi = sanitizeText(req.body?.biayaEstimasi, 80) || null;
    const note = sanitizeText(req.body?.note, 500) || null;
    const rawStatus = String(req.body?.status ?? 'berlangsung');
    const status: MaintenanceStatus =
      rawStatus === 'terjadwal' || rawStatus === 'selesai' ? rawStatus : 'berlangsung';
    const forceProceed = req.body?.forceProceed === true;

    if (!vehicleId || !jenis || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'Kendaraan, jenis perawatan, tanggal mulai, dan perkiraan tanggal selesai wajib diisi dengan benar.',
      });
      return;
    }

    if (endDate < startDate) {
      res.status(400).json({
        error: 'INVALID_DATE_RANGE',
        message: 'Perkiraan tanggal selesai harus sama dengan atau setelah tanggal mulai perawatan.',
      });
      return;
    }

    const vehicle = vehiclesRepo.findById(vehicleId);
    if (!vehicle) {
      res.status(404).json({ error: 'VEHICLE_NOT_FOUND', message: 'Kendaraan tidak ditemukan.' });
      return;
    }

    // Rule: Vehicle with active usage transaction cannot be immediately set to 'perawatan'
    if (status === 'berlangsung') {
      const activeTx = usageTransactionsRepo.findActiveByVehicleId(vehicle.id);
      if (activeTx || vehicle.status === 'dipinjam') {
        res.status(409).json({
          error: 'VEHICLE_ACTIVE_TRANSACTION',
          message: `${vehicle.name} (${vehicle.plate}) sedang memiliki transaksi penggunaan aktif${
            activeTx ? ` atas nama ${activeTx.borrower}` : ''
          }. Lakukan scan kembali terlebih dahulu sebelum mengubah status menjadi Perawatan.`,
        });
        return;
      }
    }

    // Rule: Warn Admin before recording maintenance overlapping approved future bookings
    if (status !== 'selesai' && !forceProceed) {
      const conflicts = findOverlappingApprovedBookingsForMaintenance(vehicle.id, startDate, endDate);
      if (conflicts.length > 0) {
        res.status(409).json({
          error: 'MAINTENANCE_BOOKING_CONFLICT',
          requiresConfirmation: true,
          conflicts,
          message: `Peringatan: Terdapat ${conflicts.length} jadwal peminjaman disetujui yang bertabrakan dengan rentang perawatan ini (${startDate} s.d. ${endDate}). Konfirmasi jika tetap ingin mencatat perawatan.`,
        });
        return;
      }
    }

    const created = maintenanceRepo.create({
      vehicleId: vehicle.id,
      vehicleName: vehicle.name,
      plate: vehicle.plate,
      jenis,
      bengkel,
      startDate,
      endDate,
      biayaEstimasi,
      status,
      note,
      createdById: actor.id,
      createdByName: actor.name,
      createdByUsername: actor.username,
    });

    maintenanceRepo.recomputeVehicleStatus(vehicle.id);

    res.status(201).json({
      maintenanceRecord: created,
      maintenanceRecords: maintenanceRepo.findAll(),
      vehicles: vehiclesRepo.findAll(),
    });
  });

  app.put('/api/maintenance/:id', requireAdminAuth, (req: Request, res: Response) => {
    const id = sanitizeText(req.params.id, 64);
    const existing = maintenanceRepo.findById(id);
    if (!existing) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Catatan perawatan tidak ditemukan.' });
      return;
    }

    const nextJenis = req.body?.jenis !== undefined ? sanitizeText(req.body.jenis, 160) : existing.jenis;
    const nextBengkel = req.body?.bengkel !== undefined ? sanitizeText(req.body.bengkel, 160) || '-' : existing.bengkel;
    const nextStartDate = req.body?.startDate !== undefined ? sanitizeText(req.body.startDate, 20) : existing.startDate;
    const nextEndDate = req.body?.endDate !== undefined ? sanitizeText(req.body.endDate, 20) : existing.endDate;
    const nextBiaya =
      req.body?.biayaEstimasi !== undefined
        ? sanitizeText(req.body.biayaEstimasi, 80) || null
        : existing.biayaEstimasi ?? null;
    const nextNote =
      req.body?.note !== undefined ? sanitizeText(req.body.note, 500) || null : existing.note ?? null;
    const rawStatus = req.body?.status !== undefined ? String(req.body.status) : existing.status;
    const nextStatus: MaintenanceStatus =
      rawStatus === 'terjadwal' || rawStatus === 'berlangsung' || rawStatus === 'selesai'
        ? rawStatus
        : existing.status;
    const forceProceed = req.body?.forceProceed === true;

    if (!nextJenis || !/^\d{4}-\d{2}-\d{2}$/.test(nextStartDate) || !/^\d{4}-\d{2}-\d{2}$/.test(nextEndDate)) {
      res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'Jenis perawatan dan rentang tanggal valid wajib diisi.',
      });
      return;
    }

    if (nextEndDate < nextStartDate) {
      res.status(400).json({
        error: 'INVALID_DATE_RANGE',
        message: 'Perkiraan tanggal selesai harus sama dengan atau setelah tanggal mulai.',
      });
      return;
    }

    if (nextStatus === 'berlangsung' && existing.status !== 'berlangsung') {
      const activeTx = usageTransactionsRepo.findActiveByVehicleId(existing.vehicleId);
      const vehicle = vehiclesRepo.findById(existing.vehicleId);
      if (activeTx || vehicle?.status === 'dipinjam') {
        res.status(409).json({
          error: 'VEHICLE_ACTIVE_TRANSACTION',
          message: `${existing.vehicleName} (${existing.plate}) sedang digunakan dan tidak boleh diubah menjadi Perawatan sebelum dikembalikan.`,
        });
        return;
      }
    }

    if (nextStatus !== 'selesai' && !forceProceed) {
      const conflicts = findOverlappingApprovedBookingsForMaintenance(
        existing.vehicleId,
        nextStartDate,
        nextEndDate
      );
      if (conflicts.length > 0 && (nextStartDate !== existing.startDate || nextEndDate !== existing.endDate || nextStatus !== existing.status)) {
        res.status(409).json({
          error: 'MAINTENANCE_BOOKING_CONFLICT',
          requiresConfirmation: true,
          conflicts,
          message: `Peringatan: Terdapat ${conflicts.length} jadwal peminjaman disetujui yang bertabrakan dengan rentang perawatan ini.`,
        });
        return;
      }
    }

    const updated = maintenanceRepo.update(id, {
      jenis: nextJenis,
      bengkel: nextBengkel,
      startDate: nextStartDate,
      endDate: nextEndDate,
      biayaEstimasi: nextBiaya,
      status: nextStatus,
      note: nextNote,
    });

    maintenanceRepo.recomputeVehicleStatus(existing.vehicleId);

    res.json({
      maintenanceRecord: updated,
      maintenanceRecords: maintenanceRepo.findAll(),
      vehicles: vehiclesRepo.findAll(),
    });
  });

  app.patch('/api/maintenance/:id/status', requireAdminAuth, (req: Request, res: Response) => {
    const id = sanitizeText(req.params.id, 64);
    const existing = maintenanceRepo.findById(id);
    if (!existing) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Catatan perawatan tidak ditemukan.' });
      return;
    }

    const nextStatus = String(req.body?.status ?? '') as MaintenanceStatus;
    if (!['terjadwal', 'berlangsung', 'selesai'].includes(nextStatus)) {
      res.status(400).json({
        error: 'INVALID_STATUS',
        message: 'Status perawatan harus terjadwal, berlangsung, atau selesai.',
      });
      return;
    }

    if (nextStatus === 'berlangsung' && existing.status !== 'berlangsung') {
      const activeTx = usageTransactionsRepo.findActiveByVehicleId(existing.vehicleId);
      const vehicle = vehiclesRepo.findById(existing.vehicleId);
      if (activeTx || vehicle?.status === 'dipinjam') {
        res.status(409).json({
          error: 'VEHICLE_ACTIVE_TRANSACTION',
          message: `${existing.vehicleName} (${existing.plate}) sedang memiliki transaksi penggunaan aktif. Selesaikan pengembalian sebelum memulai perawatan.`,
        });
        return;
      }
    }

    const updated = maintenanceRepo.update(id, { status: nextStatus });
    maintenanceRepo.recomputeVehicleStatus(existing.vehicleId);

    res.json({
      maintenanceRecord: updated,
      maintenanceRecords: maintenanceRepo.findAll(),
      vehicles: vehiclesRepo.findAll(),
    });
  });

  // --- USAGE TRANSACTIONS HISTORY (ADMIN & SUPER ADMIN ONLY — READ-ONLY AUDIT TRAIL) ---
  app.get('/api/usage-transactions', requireAdminAuth, (req: Request, res: Response) => {
    const rawStatus = String(req.query.status ?? '');
    const status =
      rawStatus === 'berlangsung' || rawStatus === 'selesai' ? rawStatus : undefined;
    const startDate = sanitizeText(req.query.startDate, 20);
    const endDate = sanitizeText(req.query.endDate, 20);

    const transactions = usageTransactionsRepo.findFiltered({
      search: sanitizeText(req.query.search, 120) || undefined,
      vehicleId: sanitizeText(req.query.vehicleId, 64) || undefined,
      borrower: sanitizeText(req.query.borrower, 120) || undefined,
      status,
      startDate: /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate : undefined,
      endDate: /^\d{4}-\d{2}-\d{2}$/.test(endDate) ? endDate : undefined,
    });

    res.json({ usageTransactions: transactions });
  });

  app.get('/api/usage-transactions/:id', requireAdminAuth, (req: Request, res: Response) => {
    const tx = usageTransactionsRepo.findById(sanitizeText(req.params.id, 64));
    if (!tx) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Riwayat transaksi penggunaan tidak ditemukan.' });
      return;
    }
    res.json({ usageTransaction: tx });
  });

  // --- LAPORAN & REKAPITULASI DATA (ADMIN & SUPER ADMIN ONLY) ---
  app.get('/api/reports', requireAdminAuth, (req: Request, res: Response) => {
    const parsed = parseAndValidateReportFilters(req.query as Record<string, unknown>);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error, message: parsed.message });
      return;
    }
    const payload = buildReportPayload(parsed.filters);
    res.json(payload);
  });

  app.get('/api/reports/export.pdf', requireAdminAuth, exportRateLimiter, async (req: Request, res: Response) => {
    try {
      const parsed = parseAndValidateReportFilters(req.query as Record<string, unknown>);
      if (!parsed.ok) {
        res.status(400).json({ error: parsed.error, message: parsed.message });
        return;
      }
      const payload = buildReportPayload(parsed.filters);
      const pdfBytes = await generateReportPdf(payload);
      const dateTag = new Date().toISOString().slice(0, 10);
      const filename = `SIPKD-Laporan-${payload.type}-${dateTag}.pdf`;

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(Buffer.from(pdfBytes));
    } catch (err) {
      console.error('PDF export error:', err);
      res.status(500).json({
        error: 'PDF_EXPORT_FAILED',
        message: 'Gagal membuat dokumen PDF laporan.',
      });
    }
  });

  app.get('/api/reports/export.xlsx', requireAdminAuth, exportRateLimiter, async (req: Request, res: Response) => {
    try {
      const parsed = parseAndValidateReportFilters(req.query as Record<string, unknown>);
      if (!parsed.ok) {
        res.status(400).json({ error: parsed.error, message: parsed.message });
        return;
      }
      const payload = buildReportPayload(parsed.filters);
      const buffer = await generateReportExcel(payload);
      const dateTag = new Date().toISOString().slice(0, 10);
      const filename = `SIPKD-Laporan-${payload.type}-${dateTag}.xlsx`;

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(buffer);
    } catch (err) {
      console.error('Excel export error:', err);
      res.status(500).json({
        error: 'EXCEL_EXPORT_FAILED',
        message: 'Gagal membuat berkas Excel laporan.',
      });
    }
  });

  // --- BAST & SERVER-SIDE CSV EXPORT (NO DELETE — SOFT CANCEL ONLY) ---
  app.get('/api/bast', requireAdminAuth, (req: Request, res: Response) => {
    const period = req.query.period === 'des' || req.query.period === 'nov' ? req.query.period : undefined;
    res.json({ bastDocs: bastRepo.findAll(period) });
  });

  app.post('/api/bast', requireAdminAuth, (req: Request, res: Response) => {
    const borrower = sanitizeText(req.body?.borrower, 120);
    const nip = sanitizeText(req.body?.nip, 40);
    const vehicleId = sanitizeText(req.body?.vehicleId, 64);
    const periodKey = req.body?.periodKey === 'nov' ? 'nov' : 'des';
    const odometer = sanitizeText(req.body?.odometer, 40);
    const status = req.body?.status === 'lengkap' ? 'lengkap' : 'menunggu_kembali';

    const vehicle = vehicleId ? vehiclesRepo.findById(vehicleId) : null;
    const vehicleName = vehicle?.name || sanitizeText(req.body?.vehicleName, 120);
    const plate = vehicle?.plate || sanitizeText(req.body?.plate, 32).toUpperCase();

    if (!borrower || !nip || !vehicleName || !plate) {
      res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'Nama peminjam, NIP, dan kendaraan wajib diisi untuk menerbitkan BAST.',
      });
      return;
    }

    const tanggal =
      sanitizeText(req.body?.tanggal, 60) ||
      new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        timeZone: 'Asia/Jakarta',
      }).format(new Date());

    const created = bastRepo.create({
      tanggal,
      periodKey,
      borrower,
      nip,
      vehicleId: vehicle?.id ?? null,
      vehicleName,
      plate,
      odometer: odometer || (vehicle ? `${vehicle.odometer.toLocaleString('id-ID')} km` : '0 km'),
      status,
    });

    res.status(201).json({ bast: created });
  });

  app.patch('/api/bast/:id/status', requireAdminAuth, (req: Request, res: Response) => {
    const id = sanitizeText(req.params.id, 64);
    const status = req.body?.status === 'lengkap' ? 'lengkap' : 'menunggu_kembali';
    const updated = bastRepo.updateStatus(id, status);
    if (!updated) {
      res.status(404).json({
        error: 'NOT_FOUND_OR_CANCELLED',
        message: 'Dokumen BAST tidak ditemukan atau sudah dibatalkan.',
      });
      return;
    }
    res.json({ bast: updated });
  });

  app.patch('/api/bast/:id/cancel', requireAdminAuth, (req: Request, res: Response) => {
    const id = sanitizeText(req.params.id, 64);
    const reason = sanitizeText(req.body?.reason, 300);
    if (!reason || reason.length < 3) {
      res.status(400).json({
        error: 'REASON_REQUIRED',
        message: 'Alasan pembatalan BAST wajib diisi minimal 3 karakter.',
      });
      return;
    }

    const updated = bastRepo.cancel(id, reason);
    if (!updated) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Dokumen BAST tidak ditemukan.' });
      return;
    }
    res.json({ bast: updated });
  });

  app.get('/api/bast/export.csv', requireAdminAuth, exportRateLimiter, (req: Request, res: Response) => {
    const period = req.query.period === 'des' || req.query.period === 'nov' ? req.query.period : undefined;
    const docs = bastRepo.findAll(period);

    const headers = [
      'Nomor BAST',
      'Tanggal',
      'Periode',
      'Peminjam',
      'NIP',
      'Kendaraan',
      'Nomor Polisi',
      'Odometer',
      'Status',
      'Alasan Pembatalan',
    ];
    const rows = docs.map((d) =>
      [
        d.nomor,
        d.tanggal,
        d.periodKey === 'des' ? 'Desember 2026' : 'November 2026',
        d.borrower,
        d.nip,
        d.vehicleName,
        d.plate,
        d.odometer,
        d.status === 'lengkap'
          ? 'Lengkap'
          : d.status === 'menunggu_kembali'
          ? 'Menunggu Kembali'
          : 'Dibatalkan',
        d.cancellationReason || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );

    const csv = `\uFEFF${[headers.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
    const filename = `SIPKD_Laporan_BAST_${period ? period.toUpperCase() : 'ALL'}_2026.csv`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  });

  // --- USER ACCOUNT MANAGEMENT (STRICTLY SUPER ADMIN ONLY) ---
  const VALID_USER_ROLES = new Set<UserRole>(['super_admin', 'admin', 'pegawai', 'satpam']);
  const VALID_UNIT_KEYS = new Set<Employee['unitKey']>([
    'madrasah',
    'urais',
    'phu',
    'umum',
    'keamanan',
  ]);
  const UNIT_LABELS: Record<Employee['unitKey'], string> = {
    madrasah: 'Bidang Pendidikan Madrasah',
    urais: 'Bidang Urusan Agama Islam',
    phu: 'Bidang Penyelenggaraan Haji & Umrah',
    umum: 'Subbag Umum & BMN',
    keamanan: 'Pos Gerbang Keamanan',
  };

  app.get('/api/employees/audit-logs', requireSuperAdminAuth, (_req, res) => {
    res.json({ auditLogs: accountAuditRepo.findRecent(150) });
  });

  // Helper for secure additional Super Admin provisioning checks
  function verifySuperAdminProvisioningAuth(
    req: AuthenticatedRequest,
    res: Response
  ): boolean {
    if (String(process.env.ALLOW_SUPER_ADMIN_CREATION || 'false').trim().toLowerCase() !== 'true') {
      res.status(403).json({
        error: 'SUPER_ADMIN_CREATION_DISABLED',
        message: 'Pembuatan Super Admin tambahan dinonaktifkan secara default melalui konfigurasi server (ALLOW_SUPER_ADMIN_CREATION=false).',
      });
      return false;
    }

    const configuredSetupCode = (process.env.SUPER_ADMIN_SETUP_CODE || '').trim();
    if (configuredSetupCode.length < 8) {
      res.status(403).json({
        error: 'SUPER_ADMIN_SETUP_CODE_NOT_CONFIGURED',
        message:
          'Pembuatan Super Admin tambahan memerlukan SUPER_ADMIN_SETUP_CODE (minimal 8 karakter) pada konfigurasi server.',
      });
      return false;
    }

    const currentPassword = String(req.body?.currentPassword ?? '');
    if (!currentPassword) {
      res.status(403).json({
        error: 'SUPER_ADMIN_PROVISIONING_REQUIRED',
        message:
          'Pembuatan atau promosi akun Super Admin memerlukan konfirmasi ulang kata sandi Super Admin Anda melalui mekanisme khusus.',
      });
      return false;
    }

    const actorSecret = employeesRepo.findForLogin(req.authUser!.username || req.authUser!.nip);
    if (!actorSecret || actorSecret.id !== req.authUser!.id || !verifyPassword(currentPassword, actorSecret.passwordHash)) {
      res.status(401).json({
        error: 'INVALID_CURRENT_PASSWORD',
        message: 'Konfirmasi kata sandi Super Admin tidak sesuai.',
      });
      return false;
    }

    const providedCode = String(req.body?.setupCode ?? '').trim();
    const expectedBuf = Buffer.from(configuredSetupCode, 'utf8');
    const providedBuf = Buffer.from(providedCode, 'utf8');
    if (
      !providedCode ||
      expectedBuf.length !== providedBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, providedBuf)
    ) {
      res.status(403).json({
        error: 'INVALID_SETUP_CODE',
        message: 'Kode otorisasi pembuatan Super Admin tidak valid.',
      });
      return false;
    }

    return true;
  }

  // --- PEGAWAI SELF-REGISTRATION VERIFICATION (STRICTLY SUPER ADMIN ONLY) ---
  app.get('/api/employees/registrations', requireSuperAdminAuth, (req: Request, res: Response) => {
    const rawStatus = String(req.query.status ?? 'all').trim().toLowerCase();
    const view: 'pending' | 'history' | 'all' =
      rawStatus === 'pending' || rawStatus === 'menunggu_verifikasi'
        ? 'pending'
        : rawStatus === 'history' || rawStatus === 'riwayat'
        ? 'history'
        : 'all';
    res.json({
      registrations: employeesRepo.findRegistrations(view),
      pendingCount: employeesRepo.countPendingRegistrations(),
    });
  });

  app.get('/api/employees/registrations/:id', requireSuperAdminAuth, (req: Request, res: Response) => {
    const id = sanitizeText(req.params.id, 64);
    const emp = employeesRepo.findById(id);
    if (!emp) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Data pendaftar tidak ditemukan.' });
      return;
    }
    res.json({ registration: emp });
  });

  app.post(
    '/api/employees/registrations/:id/approve',
    requireSuperAdminAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const id = sanitizeText(req.params.id, 64);
      const approveTx = db.transaction(() => {
        const existing = employeesRepo.findById(id);
        if (!existing) {
          return {
            status: 404,
            payload: { error: 'NOT_FOUND', message: 'Data pendaftar tidak ditemukan.' },
          };
        }
        if (existing.accountStatus !== 'menunggu_verifikasi') {
          return {
            status: 409,
            payload: {
              error: 'INVALID_REGISTRATION_STATUS',
              message: 'Hanya pendaftaran berstatus Menunggu Verifikasi yang dapat disetujui.',
            },
          };
        }
        const approved = employeesRepo.approveRegistration(id, {
          id: req.authUser!.id,
          name: req.authUser!.name,
          username: req.authUser!.username,
        });
        if (!approved) {
          return {
            status: 409,
            payload: {
              error: 'APPROVE_CONFLICT',
              message: 'Pendaftaran sudah diproses sebelumnya.',
            },
          };
        }

        accountAuditRepo.record({
          actorId: req.authUser?.id,
          actorUsername: req.authUser?.username,
          actorName: req.authUser?.name,
          targetId: approved.id,
          targetUsername: approved.username,
          targetName: approved.name,
          action: 'approve_registration',
          summary: `Menyetujui pendaftaran akun Pegawai ${approved.name} (${approved.nip} · ${approved.email || '-'}). Status akun menjadi Aktif.`,
        });

        return {
          status: 200,
          payload: {
            employee: approved,
            pendingCount: employeesRepo.countPendingRegistrations(),
          },
        };
      });

      const outcome = approveTx.immediate();
      res.status(outcome.status).json(outcome.payload);
    }
  );

  app.post(
    '/api/employees/registrations/:id/reject',
    requireSuperAdminAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const id = sanitizeText(req.params.id, 64);
      const reason = sanitizeText(req.body?.reason, 300);
      if (reason.length < 3) {
        res.status(400).json({
          error: 'REASON_REQUIRED',
          message: 'Alasan penolakan wajib diisi minimal 3 karakter.',
        });
        return;
      }

      const rejectTx = db.transaction(() => {
        const existing = employeesRepo.findById(id);
        if (!existing) {
          return {
            status: 404,
            payload: { error: 'NOT_FOUND', message: 'Data pendaftar tidak ditemukan.' },
          };
        }
        if (existing.accountStatus !== 'menunggu_verifikasi') {
          return {
            status: 409,
            payload: {
              error: 'INVALID_REGISTRATION_STATUS',
              message: 'Hanya pendaftaran berstatus Menunggu Verifikasi yang dapat ditolak.',
            },
          };
        }
        const rejected = employeesRepo.rejectRegistration(id, reason, {
          id: req.authUser!.id,
          name: req.authUser!.name,
          username: req.authUser!.username,
        });
        if (!rejected) {
          return {
            status: 409,
            payload: {
              error: 'REJECT_CONFLICT',
              message: 'Pendaftaran sudah diproses sebelumnya.',
            },
          };
        }

        revokeAllSessionsForEmployee(id);
        accountAuditRepo.record({
          actorId: req.authUser?.id,
          actorUsername: req.authUser?.username,
          actorName: req.authUser?.name,
          targetId: rejected.id,
          targetUsername: rejected.username,
          targetName: rejected.name,
          action: 'reject_registration',
          summary: `Menolak pendaftaran akun Pegawai ${rejected.name} (${rejected.nip}). Alasan: ${reason}`,
        });

        return {
          status: 200,
          payload: {
            employee: rejected,
            pendingCount: employeesRepo.countPendingRegistrations(),
          },
        };
      });

      const outcome = rejectTx.immediate();
      res.status(outcome.status).json(outcome.payload);
    }
  );

  // Dedicated secure endpoint for creating an additional Super Admin account
  app.post(
    '/api/employees/super-admin',
    requireSuperAdminAuth,
    sensitiveActionLimiter,
    (req: AuthenticatedRequest, res: Response) => {
      if (!verifySuperAdminProvisioningAuth(req, res)) {
        return;
      }

      const name = sanitizeText(req.body?.name, 120);
      const nip = sanitizeText(req.body?.nip, 40).replace(/\s+/g, '');
      const username = sanitizeText(req.body?.username, 80).toLowerCase() || nip.toLowerCase();
      const email = sanitizeText(req.body?.email, 160).toLowerCase();
      const phone = sanitizeText(req.body?.phone, 40) || '-';
      const jabatan = sanitizeText(req.body?.jabatan, 120) || 'Super Admin SIPKD';
      const rawPassword = String(req.body?.password ?? '');
      const confirmPassword =
        req.body?.confirmPassword !== undefined ? String(req.body.confirmPassword) : rawPassword;

      if (name.length < 3 || !nip || !email || !EMAIL_REGEX.test(email)) {
        res.status(400).json({
          error: 'INVALID_INPUT',
          message: 'Nama lengkap, NIP, dan email valid wajib diisi.',
        });
        return;
      }
      if (rawPassword.length < 8) {
        res.status(400).json({
          error: 'WEAK_PASSWORD',
          message: 'Kata sandi Super Admin minimal 8 karakter.',
        });
        return;
      }
      if (rawPassword !== confirmPassword) {
        res.status(400).json({
          error: 'PASSWORD_MISMATCH',
          message: 'Konfirmasi kata sandi tidak cocok.',
        });
        return;
      }

      try {
        const created = employeesRepo.create({
          name,
          nip,
          username,
          passwordHash: hashPassword(rawPassword),
          email,
          unit: 'Bagian Tata Usaha',
          unitKey: 'umum',
          jabatan,
          phone,
          role: 'super_admin',
          active: true,
          registrationSource: 'admin_created',
        });

        accountAuditRepo.record({
          actorId: req.authUser?.id,
          actorUsername: req.authUser?.username,
          actorName: req.authUser?.name,
          targetId: created.id,
          targetUsername: created.username,
          targetName: created.name,
          action: 'create_super_admin',
          summary: `Menambahkan akun Super Admin baru melalui mekanisme khusus untuk ${created.name} (@${created.username || created.nip}).`,
        });

        res.status(201).json({ employee: created });
      } catch (err) {
        handleSqliteConstraint(err, res, 'NIP, username, atau email Super Admin sudah terdaftar.');
      }
    }
  );

  app.get('/api/employees', requireSuperAdminAuth, (req: Request, res: Response) => {
    const search = sanitizeText(req.query.search, 120) || undefined;
    const rawRole = sanitizeText(req.query.role, 32);
    const role: UserRole | undefined =
      rawRole && rawRole !== 'all' && VALID_USER_ROLES.has(normalizeRole(rawRole))
        ? normalizeRole(rawRole)
        : undefined;
    const rawActive = String(req.query.active ?? '').trim().toLowerCase();
    const active: boolean | undefined =
      rawActive === 'true' || rawActive === '1'
        ? true
        : rawActive === 'false' || rawActive === '0'
        ? false
        : undefined;
    const rawAccountStatus = String(req.query.accountStatus ?? '').trim().toLowerCase();
    const accountStatus: AccountStatus | undefined =
      rawAccountStatus === 'menunggu_verifikasi' ||
      rawAccountStatus === 'aktif' ||
      rawAccountStatus === 'ditolak' ||
      rawAccountStatus === 'nonaktif'
        ? rawAccountStatus
        : undefined;

    if (!search && !role && active === undefined && !accountStatus) {
      res.json({ employees: employeesRepo.findAll() });
      return;
    }
    res.json({ employees: employeesRepo.findFiltered({ search, role, active, accountStatus }) });
  });

  app.post('/api/employees', requireSuperAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const name = sanitizeText(req.body?.name, 120);
    const nip = sanitizeText(req.body?.nip, 40).replace(/\s+/g, '');
    const username = sanitizeText(req.body?.username, 80).toLowerCase() || nip.toLowerCase();
    const rawPassword = String(req.body?.password ?? '');
    const email = sanitizeText(req.body?.email, 160).toLowerCase() || null;

    const rawRole = String(req.body?.role ?? 'pegawai').trim().toLowerCase();
    if (rawRole === 'super_admin') {
      res.status(403).json({
        error: 'SUPER_ADMIN_PROVISIONING_REQUIRED',
        message:
          'Pembuatan akun Super Admin tambahan wajib melalui mekanisme khusus yang aman dengan konfirmasi ulang kata sandi Super Admin.',
      });
      return;
    }

    const normalizedInputRole = normalizeRole(rawRole);
    if (!VALID_USER_ROLES.has(normalizedInputRole) || normalizedInputRole === 'super_admin') {
      res.status(400).json({
        error: 'INVALID_ROLE',
        message: 'Peran pengguna harus admin, pegawai, atau satpam.',
      });
      return;
    }
    const role: UserRole = normalizedInputRole;

    const requestedUnitKey = String(req.body?.unitKey ?? '');
    const unitKey: Employee['unitKey'] =
      role === 'satpam'
        ? 'keamanan'
        : VALID_UNIT_KEYS.has(requestedUnitKey as Employee['unitKey'])
        ? (requestedUnitKey as Employee['unitKey'])
        : 'umum';
    const unit = sanitizeText(req.body?.unit, 120) || UNIT_LABELS[unitKey];
    const jabatan =
      sanitizeText(req.body?.jabatan, 120) ||
      (role === 'satpam' ? 'Petugas Keamanan' : role === 'admin' ? 'Pengelola Operasional (Admin)' : 'Pegawai');
    const phone = sanitizeText(req.body?.phone, 40);

    if (!name || !nip || !jabatan) {
      res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'Nama lengkap, NIP/ID, dan jabatan wajib diisi.',
      });
      return;
    }

    if (email && !EMAIL_REGEX.test(email)) {
      res.status(400).json({
        error: 'INVALID_EMAIL',
        message: 'Format alamat email tidak valid.',
      });
      return;
    }

    if (rawPassword.length < 6) {
      res.status(400).json({
        error: rawPassword ? 'WEAK_PASSWORD' : 'PASSWORD_REQUIRED',
        message: 'Kata sandi awal minimal 6 karakter wajib diisi.',
      });
      return;
    }

    const passwordHash = hashPassword(rawPassword);

    try {
      const created = employeesRepo.create({
        name,
        nip,
        username,
        passwordHash,
        email,
        unit,
        unitKey,
        jabatan,
        phone: phone || '-',
        role,
        active:
          req.body?.active === undefined
            ? true
            : req.body.active === true || req.body.active === 1 || req.body.active === 'true',
        registrationSource: 'admin_created',
      });

      accountAuditRepo.record({
        actorId: req.authUser?.id,
        actorUsername: req.authUser?.username,
        actorName: req.authUser?.name,
        targetId: created.id,
        targetUsername: created.username,
        targetName: created.name,
        action: 'create_account',
        summary: `Membuat akun baru (${role}) untuk ${created.name} (@${created.username || created.nip}).`,
      });

      res.status(201).json({ employee: created });
    } catch (err) {
      handleSqliteConstraint(err, res, 'NIP, username, atau email pengguna sudah terdaftar.');
    }
  });

  app.put('/api/employees/:id', requireSuperAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const id = sanitizeText(req.params.id, 64);
    const existing = employeesRepo.findById(id);
    if (!existing) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Data akun pengguna tidak ditemukan.' });
      return;
    }

    const existingRole = normalizeRole(existing.role);
    const patch: Parameters<typeof employeesRepo.update>[1] = {};
    if (req.body?.name !== undefined) patch.name = sanitizeText(req.body.name, 120);
    if (req.body?.nip !== undefined) patch.nip = sanitizeText(req.body.nip, 40).replace(/\s+/g, '');
    if (req.body?.username !== undefined) {
      patch.username = sanitizeText(req.body.username, 80).toLowerCase() || null;
    }
    if (req.body?.email !== undefined) {
      const cleanedEmail = sanitizeText(req.body.email, 160).toLowerCase();
      if (cleanedEmail && !EMAIL_REGEX.test(cleanedEmail)) {
        res.status(400).json({ error: 'INVALID_EMAIL', message: 'Format alamat email tidak valid.' });
        return;
      }
      patch.email = cleanedEmail || null;
    }
    if (VALID_UNIT_KEYS.has(req.body?.unitKey)) {
      patch.unitKey = req.body.unitKey as Employee['unitKey'];
    }
    if (req.body?.unit !== undefined) patch.unit = sanitizeText(req.body.unit, 120);
    if (req.body?.jabatan !== undefined) patch.jabatan = sanitizeText(req.body.jabatan, 120);
    if (req.body?.phone !== undefined) patch.phone = sanitizeText(req.body.phone, 40);

    let roleChanged = false;
    let promotedToSuperAdmin = false;
    if (req.body?.role !== undefined) {
      const nextRole = normalizeRole(String(req.body.role));
      if (!VALID_USER_ROLES.has(nextRole)) {
        res.status(400).json({ error: 'INVALID_ROLE', message: 'Peran pengguna tidak valid.' });
        return;
      }
      if (existingRole !== 'super_admin' && nextRole === 'super_admin') {
        if (!verifySuperAdminProvisioningAuth(req, res)) {
          return;
        }
        promotedToSuperAdmin = true;
      }
      if (id === req.authUser?.id && nextRole !== 'super_admin') {
        res.status(409).json({
          error: 'SELF_DEMOTE_BLOCKED',
          message: 'Super Admin tidak dapat menurunkan peran akun sendiri yang sedang aktif.',
        });
        return;
      }
      if (
        existingRole === 'super_admin' &&
        existing.active !== false &&
        nextRole !== 'super_admin' &&
        employeesRepo.countActiveSuperAdmins() <= 1
      ) {
        res.status(409).json({
          error: 'LAST_SUPER_ADMIN_BLOCKED',
          message: 'Tidak dapat menurunkan peran Super Admin terakhir yang masih aktif.',
        });
        return;
      }
      roleChanged = nextRole !== existingRole;
      patch.role = nextRole;
    }

    if (typeof req.body?.active === 'boolean') {
      if (
        req.body.active === true &&
        (existing.accountStatus === 'menunggu_verifikasi' || existing.accountStatus === 'ditolak')
      ) {
        res.status(409).json({
          error: 'USE_VERIFICATION_FLOW',
          message:
            'Akun yang menunggu verifikasi atau ditolak harus diproses melalui menu Verifikasi Pendaftaran Pegawai.',
        });
        return;
      }
      if (id === req.authUser?.id && req.body.active === false) {
        res.status(409).json({
          error: 'SELF_DEACTIVATE_BLOCKED',
          message: 'Super Admin tidak dapat menonaktifkan akun sendiri yang sedang aktif.',
        });
        return;
      }
      if (
        existingRole === 'super_admin' &&
        existing.active !== false &&
        req.body.active === false &&
        employeesRepo.countActiveSuperAdmins() <= 1
      ) {
        res.status(409).json({
          error: 'LAST_SUPER_ADMIN_BLOCKED',
          message: 'Tidak dapat menonaktifkan Super Admin terakhir yang masih aktif.',
        });
        return;
      }
      patch.active = req.body.active;
      patch.accountStatus = req.body.active ? 'aktif' : 'nonaktif';
    }

    try {
      const updated = employeesRepo.update(id, patch);
      if (!updated) {
        res.status(404).json({ error: 'NOT_FOUND', message: 'Data akun pengguna tidak ditemukan.' });
        return;
      }
      if (patch.active === false || (roleChanged && id !== req.authUser?.id)) {
        revokeAllSessionsForEmployee(id);
      }

      const changes: string[] = [];
      if (patch.name !== undefined && patch.name !== existing.name) changes.push(`nama -> ${patch.name}`);
      if (patch.nip !== undefined && patch.nip !== existing.nip) changes.push(`NIP -> ${patch.nip}`);
      if (patch.username !== undefined && patch.username !== existing.username) {
        changes.push(`username -> @${patch.username || '-'}`);
      }
      if (patch.email !== undefined && patch.email !== existing.email) {
        changes.push(`email -> ${patch.email || '-'}`);
      }
      if (roleChanged) changes.push(`role: ${existingRole} -> ${patch.role}`);
      if (patch.active !== undefined && patch.active !== (existing.active !== false)) {
        changes.push(patch.active ? 'status: aktif' : 'status: nonaktif');
      }

      accountAuditRepo.record({
        actorId: req.authUser?.id,
        actorUsername: req.authUser?.username,
        actorName: req.authUser?.name,
        targetId: updated.id,
        targetUsername: updated.username,
        targetName: updated.name,
        action: promotedToSuperAdmin
          ? 'promote_super_admin'
          : roleChanged
          ? 'role_change'
          : 'update_account',
        summary:
          changes.length > 0
            ? `Memperbarui akun: ${changes.join(', ')}.`
            : `Memperbarui profil akun ${updated.name}.`,
      });

      res.json({ employee: updated });
    } catch (err) {
      handleSqliteConstraint(err, res, 'NIP, username, atau email sudah digunakan pengguna lain.');
    }
  });

  app.patch('/api/employees/:id/status', requireSuperAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const id = sanitizeText(req.params.id, 64);
    if (typeof req.body?.active !== 'boolean') {
      res.status(400).json({
        error: 'INVALID_STATUS',
        message: 'Field active (true/false) wajib diisi.',
      });
      return;
    }

    const existing = employeesRepo.findById(id);
    if (!existing) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Data akun pengguna tidak ditemukan.' });
      return;
    }

    if (
      req.body.active === true &&
      (existing.accountStatus === 'menunggu_verifikasi' || existing.accountStatus === 'ditolak')
    ) {
      res.status(409).json({
        error: 'USE_VERIFICATION_FLOW',
        message:
          'Akun yang menunggu verifikasi atau ditolak harus diproses melalui menu Verifikasi Pendaftaran Pegawai.',
      });
      return;
    }

    if (id === req.authUser?.id && req.body.active === false) {
      res.status(409).json({
        error: 'SELF_DEACTIVATE_BLOCKED',
        message: 'Super Admin tidak dapat menonaktifkan akun sendiri yang sedang aktif.',
      });
      return;
    }

    if (
      normalizeRole(existing.role) === 'super_admin' &&
      existing.active !== false &&
      req.body.active === false &&
      employeesRepo.countActiveSuperAdmins() <= 1
    ) {
      res.status(409).json({
        error: 'LAST_SUPER_ADMIN_BLOCKED',
        message: 'Tidak dapat menonaktifkan Super Admin terakhir yang masih aktif.',
      });
      return;
    }

    const updated = employeesRepo.setActive(id, req.body.active);
    if (!updated) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Data akun pengguna tidak ditemukan.' });
      return;
    }
    if (!req.body.active) {
      revokeAllSessionsForEmployee(id);
    }

    accountAuditRepo.record({
      actorId: req.authUser?.id,
      actorUsername: req.authUser?.username,
      actorName: req.authUser?.name,
      targetId: updated.id,
      targetUsername: updated.username,
      targetName: updated.name,
      action: req.body.active ? 'activate_account' : 'deactivate_account',
      summary: req.body.active
        ? `Mengaktifkan kembali akun ${updated.name} (@${updated.username || updated.nip}).`
        : `Menonaktifkan akun ${updated.name} (@${updated.username || updated.nip}). Seluruh sesi aktif diakhiri.`,
    });

    res.json({ employee: updated });
  });

  app.post('/api/employees/:id/reset-password', requireSuperAdminAuth, sensitiveActionLimiter, (req: AuthenticatedRequest, res: Response) => {
    const id = sanitizeText(req.params.id, 64);
    const newPassword = String(req.body?.newPassword ?? '').trim();
    if (newPassword.length < 6) {
      res.status(400).json({
        error: 'WEAK_PASSWORD',
        message: 'Kata sandi baru minimal 6 karakter.',
      });
      return;
    }
    const existing = employeesRepo.findById(id);
    if (!existing) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Data akun pengguna tidak ditemukan.' });
      return;
    }
    const ok = employeesRepo.updatePasswordHash(id, hashPassword(newPassword));
    if (!ok) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Data akun pengguna tidak ditemukan.' });
      return;
    }
    revokeAllSessionsForEmployee(id);

    accountAuditRepo.record({
      actorId: req.authUser?.id,
      actorUsername: req.authUser?.username,
      actorName: req.authUser?.name,
      targetId: existing.id,
      targetUsername: existing.username,
      targetName: existing.name,
      action: 'reset_password',
      summary: `Mereset kata sandi akun ${existing.name} (@${existing.username || existing.nip}) dan mengakhiri semua sesi aktif.`,
    });

    res.json({ ok: true });
  });

  // --- SETTINGS ---
  app.get('/api/settings', requireAdminAuth, (_req, res) => {
    res.json({ settings: settingsRepo.get() });
  });

  app.put('/api/settings', requireAdminAuth, (req: Request, res: Response) => {
    const current = settingsRepo.get();
    const updated = settingsRepo.update({
      serviceHours: sanitizeText(req.body?.serviceHours, 80) || current.serviceHours,
      maxLoanDays: sanitizeText(req.body?.maxLoanDays, 40) || current.maxLoanDays,
      minLeadDays:
        req.body?.minLeadDays !== undefined
          ? Number(req.body.minLeadDays)
          : current.minLeadDays ?? 7,
      scanCooldownMinutes:
        req.body?.scanCooldownMinutes !== undefined
          ? Number(req.body.scanCooldownMinutes)
          : current.scanCooldownMinutes,
      autoSyncScanner:
        typeof req.body?.autoSyncScanner === 'boolean'
          ? req.body.autoSyncScanner
          : current.autoSyncScanner,
      waNotification:
        typeof req.body?.waNotification === 'boolean'
          ? req.body.waNotification
          : current.waNotification,
    });
    res.json({ settings: updated });
  });

  // =========================================================================
  // 2B. PORTAL PEGAWAI & SATPAM REST API (RBAC + ANTI-IDOR OWNERSHIP CHECKS)
  // =========================================================================
  const enforceMobileRole =
    (requiredMobileRole: 'pegawai' | 'satpam') =>
    (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
      const isMobile = String(req.headers['x-sipkd-client'] || '').toLowerCase() === 'mobile';
      if (isMobile && req.authUser && normalizeRole(req.authUser.role) !== requiredMobileRole) {
        res.status(403).json({
          error: 'MOBILE_ROLE_FORBIDDEN',
          message:
            requiredMobileRole === 'pegawai'
              ? 'Fitur mobile Pegawai hanya dapat diakses oleh akun Pegawai.'
              : 'Fitur mobile Satpam hanya dapat diakses oleh akun Satpam.',
        });
        return;
      }
      next();
    };

  const requirePegawaiAccess = [
    requireAuth,
    requireRole('pegawai', 'super_admin', 'admin'),
    enforceMobileRole('pegawai'),
  ];
  const requireSatpamAccess = [
    requireAuth,
    requireRole('satpam', 'super_admin', 'admin'),
    enforceMobileRole('satpam'),
  ];

  app.get('/api/satpam/bootstrap', ...requireSatpamAccess, (req: AuthenticatedRequest, res: Response) => {
    const actor = req.authUser!;
    const actorRole = normalizeRole(actor.role);
    const visibleLogs =
      actorRole === 'satpam'
        ? gateLogsRepo.findByOfficer(actor.id, actor.name)
        : gateLogsRepo.findAll();

    res.json({
      user: actor,
      vehicles: vehiclesRepo.findAll({ includeInactive: false }),
      requests: requestsRepo.findAll().filter((r) => r.status === 'disetujui'),
      gateLogs: visibleLogs,
      usageTransactions: usageTransactionsRepo.findActive(),
      satpamSummary: buildSatpamSummary(),
    });
  });

  app.get('/api/satpam/dashboard', ...requireSatpamAccess, (req: AuthenticatedRequest, res: Response) => {
    const actor = req.authUser!;
    const actorRole = normalizeRole(actor.role);
    const visibleLogs =
      actorRole === 'satpam'
        ? gateLogsRepo.findByOfficer(actor.id, actor.name, 20)
        : gateLogsRepo.findAll(20);
    const activeTransactions = usageTransactionsRepo.findActive();
    const borrowedVehicles = vehiclesRepo
      .findAll({ includeInactive: false })
      .filter((v) => v.status === 'dipinjam');

    res.json({
      summary: buildSatpamSummary(),
      recentLogs: visibleLogs,
      borrowedVehicles,
      activeTransactions,
    });
  });

  app.get('/api/satpam/logs', ...requireSatpamAccess, (req: AuthenticatedRequest, res: Response) => {
    const actor = req.authUser!;
    const actorRole = normalizeRole(actor.role);
    const rawLimit = Number(req.query.limit);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(500, Math.round(rawLimit)) : 200;
    const logs =
      actorRole === 'satpam'
        ? gateLogsRepo.findByOfficer(actor.id, actor.name, limit)
        : gateLogsRepo.findAll(limit);

    res.json({ gateLogs: logs });
  });

  app.get('/api/satpam/borrowed', ...requireSatpamAccess, (_req: AuthenticatedRequest, res: Response) => {
    const borrowedVehicles = vehiclesRepo
      .findAll({ includeInactive: false })
      .filter((v) => v.status === 'dipinjam');
    const activeTransactions = usageTransactionsRepo.findActive();
    res.json({
      vehicles: borrowedVehicles,
      usageTransactions: activeTransactions,
    });
  });

  app.post('/api/satpam/scan', ...requireSatpamAccess, scanRateLimiter, (req: AuthenticatedRequest, res: Response) => {
    const qrToken = sanitizeText(req.body?.qrToken ?? req.body?.qr_token, 80);
    if (!qrToken) {
      res.status(400).json({
        error: 'MISSING_QR_TOKEN',
        message: 'Kode QR kendaraan wajib diisi atau dipindai.',
      });
      return;
    }

    const rawMode = String(req.body?.mode ?? 'auto');
    if (rawMode !== 'auto' && rawMode !== 'keluar' && rawMode !== 'kembali') {
      res.status(400).json({
        error: 'INVALID_SCAN_MODE',
        message: 'Mode scan harus keluar, kembali, atau auto.',
      });
      return;
    }

    // Strictly derive Satpam officer identity from authenticated session (never trust client input)
    const actor = req.authUser!;
    const actorRole = normalizeRole(actor.role);
    const result = processGateScan({
      qrToken,
      mode: rawMode as GateScanMode,
      scannerDevice:
        sanitizeText(req.body?.scannerDevice, 120) || 'Kamera QR Mobile/Web Satpam',
      officerId: actor.id,
      officerUsername: actor.username,
      officer: actor.name,
      odometer: req.body?.odometer,
      fuelLevel: sanitizeText(req.body?.fuelLevel, 40) || '3/4 Tangki',
      source: 'satpam_camera',
    });

    const visibleLogs =
      actorRole === 'satpam'
        ? gateLogsRepo.findByOfficer(actor.id, actor.name)
        : gateLogsRepo.findAll();

    res.json({
      result,
      vehicles: vehiclesRepo.findAll({ includeInactive: false }),
      requests: requestsRepo.findAll().filter((r) => r.status === 'disetujui'),
      gateLogs: visibleLogs,
      usageTransactions: usageTransactionsRepo.findActive(),
      satpamSummary: buildSatpamSummary(),
    });
  });

  app.get('/api/pegawai/bootstrap', ...requirePegawaiAccess, (req: AuthenticatedRequest, res: Response) => {
    const authUser = req.authUser!;
    const profile = employeesRepo.findById(authUser.id);
    if (!profile) {
      res.status(404).json({ error: 'PROFILE_NOT_FOUND', message: 'Data profil pegawai tidak ditemukan.' });
      return;
    }

    res.json({
      user: authUser,
      profile,
      vehicles: buildPegawaiVehicles(),
      requests: buildPegawaiRequests(authUser.id),
      bastDocs: bastRepo.findByEmployeeId(authUser.id),
      policy: buildPegawaiPolicy(),
    });
  });

  app.get('/api/pegawai/vehicles', ...requirePegawaiAccess, (_req: AuthenticatedRequest, res: Response) => {
    res.json({ vehicles: buildPegawaiVehicles() });
  });

  app.get(
    '/api/pegawai/vehicles/check-availability',
    ...requirePegawaiAccess,
    (req: AuthenticatedRequest, res: Response) => {
      const startDatetime = parseIsoDate(req.query.startDatetime);
      const endDatetime = parseIsoDate(req.query.endDatetime);
      const vehicleId = sanitizeText(req.query.vehicleId, 64);

      if (!startDatetime || !endDatetime) {
        res.status(400).json({
          error: 'INVALID_SCHEDULE',
          message: 'Tanggal dan jam mulai serta selesai wajib diisi.',
        });
        return;
      }

      if (new Date(endDatetime).getTime() <= new Date(startDatetime).getTime()) {
        res.status(400).json({
          error: 'INVALID_SCHEDULE',
          message: 'Waktu selesai harus lebih lambat daripada waktu mulai.',
        });
        return;
      }

      const policy = buildPegawaiPolicy();
      const minLeadDays = policy.minLeadDays ?? 7;
      const beforeLeadTime = isStartBeforeMinLeadDays(startDatetime, minLeadDays);
      const durationMs = new Date(endDatetime).getTime() - new Date(startDatetime).getTime();
      const maxDurationMs = policy.maxLoanDaysNumber * 24 * 60 * 60_000;
      const exceedsMaxDays = durationMs > maxDurationMs;

      if (vehicleId) {
        const vehicle = vehiclesRepo.findById(vehicleId);
        if (!vehicle) {
          res.status(404).json({ error: 'VEHICLE_NOT_FOUND', message: 'Kendaraan tidak ditemukan.' });
          return;
        }
        if (vehicle.active === false) {
          res.json({
            available: false,
            exceedsMaxDays,
            minLeadDays,
            reason: `${vehicle.name} sudah dinonaktifkan dan tidak dapat dipinjam.`,
          });
          return;
        }
        if (vehicle.status === 'perawatan') {
          res.json({
            available: false,
            exceedsMaxDays,
            minLeadDays,
            reason: `${vehicle.name} sedang dalam perawatan berkala dan tidak dapat dipilih.`,
          });
          return;
        }
        if (beforeLeadTime) {
          res.json({
            available: false,
            exceedsMaxDays,
            minLeadDays,
            reason: `Pengajuan wajib dilakukan minimal ${minLeadDays} hari kalender sebelum tanggal mulai peminjaman.`,
          });
          return;
        }
        const maintConflict = maintenanceRepo.findOverlappingForLoan(
          vehicle.id,
          startDatetime,
          endDatetime
        );
        if (maintConflict) {
          res.json({
            available: false,
            exceedsMaxDays,
            minLeadDays,
            reason: `Kendaraan dijadwalkan perawatan (${maintConflict.startDate} s.d. ${maintConflict.endDate}) dan tidak dapat dipilih.`,
          });
          return;
        }
        const conflict = requestsRepo.findOverlapping({
          vehicleId: vehicle.id,
          startDatetime,
          endDatetime,
          statuses: ['disetujui', 'menunggu'],
        });
        if (conflict) {
          res.json({
            available: false,
            exceedsMaxDays,
            minLeadDays,
            reason: `Jadwal bentrok dengan peminjaman lain (${conflict.scheduleLabel}).`,
            conflictScheduleLabel: conflict.scheduleLabel,
          });
          return;
        }
        res.json({
          available: !exceedsMaxDays,
          exceedsMaxDays,
          minLeadDays,
          reason: exceedsMaxDays
            ? `Durasi melebihi batas maksimal peminjaman (${policy.maxLoanDays}).`
            : 'Unit tersedia untuk jadwal yang dipilih.',
        });
        return;
      }

      const vehicles = vehiclesRepo.findAll({ includeInactive: false });
      const availability: Record<string, { available: boolean; reason?: string }> = {};
      for (const v of vehicles) {
        if (v.status === 'perawatan') {
          availability[v.id] = { available: false, reason: 'Sedang perawatan' };
          continue;
        }
        if (beforeLeadTime) {
          availability[v.id] = {
            available: false,
            reason: `Minimal ${minLeadDays} hari sebelum mulai`,
          };
          continue;
        }
        const maintConflict = maintenanceRepo.findOverlappingForLoan(
          v.id,
          startDatetime,
          endDatetime
        );
        if (maintConflict) {
          availability[v.id] = {
            available: false,
            reason: `Perawatan (${maintConflict.startDate} – ${maintConflict.endDate})`,
          };
          continue;
        }
        const conflict = requestsRepo.findOverlapping({
          vehicleId: v.id,
          startDatetime,
          endDatetime,
          statuses: ['disetujui', 'menunggu'],
        });
        if (conflict) {
          availability[v.id] = {
            available: false,
            reason: `Terjadwal (${conflict.scheduleLabel})`,
          };
        } else {
          availability[v.id] = { available: true };
        }
      }

      res.json({ availability, exceedsMaxDays, minLeadDays });
    }
  );

  app.get('/api/pegawai/requests', ...requirePegawaiAccess, (req: AuthenticatedRequest, res: Response) => {
    res.json({ requests: buildPegawaiRequests(req.authUser!.id) });
  });

  app.post('/api/pegawai/requests', ...requirePegawaiAccess, (req: AuthenticatedRequest, res: Response) => {
    // Strictly derive ownership from authenticated server session (Anti-IDOR)
    const employee = employeesRepo.findById(req.authUser!.id);
    if (!employee) {
      res.status(404).json({ error: 'EMPLOYEE_NOT_FOUND', message: 'Data akun pegawai tidak ditemukan.' });
      return;
    }

    const policy = buildPegawaiPolicy();
    const minLeadDays = policy.minLeadDays ?? 7;
    const vehicleId = sanitizeText(req.body?.vehicleId, 64);
    const startDatetime = parseIsoDate(req.body?.startDatetime);
    const endDatetime = parseIsoDate(req.body?.endDatetime);
    const destination = sanitizeText(req.body?.destination, 200);
    const keperluan = sanitizeText(req.body?.keperluan, 500);
    const needsDriver = req.body?.needsDriver === true || req.body?.needsDriver === 'true';

    if (!vehicleId || !startDatetime || !endDatetime) {
      res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'Kendaraan serta tanggal & waktu mulai dan selesai wajib diisi.',
      });
      return;
    }

    if (destination.length < 3) {
      res.status(400).json({
        error: 'INVALID_DESTINATION',
        message: 'Tujuan peminjaman wajib diisi minimal 3 karakter.',
      });
      return;
    }

    if (keperluan.length < 5) {
      res.status(400).json({
        error: 'INVALID_PURPOSE',
        message: 'Keperluan peminjaman wajib diisi minimal 5 karakter.',
      });
      return;
    }

    const startMs = new Date(startDatetime).getTime();
    const endMs = new Date(endDatetime).getTime();
    if (endMs <= startMs) {
      res.status(400).json({
        error: 'INVALID_SCHEDULE',
        message: 'Tanggal & waktu pengembalian harus setelah tanggal & waktu mulai peminjaman.',
      });
      return;
    }

    if (isStartBeforeMinLeadDays(startDatetime, minLeadDays)) {
      res.status(400).json({
        error: 'MIN_LEAD_DAYS_NOT_MET',
        message: `Pengajuan wajib dilakukan minimal ${minLeadDays} hari kalender sebelum tanggal mulai peminjaman.`,
      });
      return;
    }

    const maxDurationMs = policy.maxLoanDaysNumber * 24 * 60 * 60_000;
    if (endMs - startMs > maxDurationMs) {
      res.status(400).json({
        error: 'MAX_LOAN_DAYS_EXCEEDED',
        message: `Durasi peminjaman melebihi kebijakan maksimal (${policy.maxLoanDays}).`,
      });
      return;
    }

    const submitTx = db.transaction(() => {
      const vehicle = vehiclesRepo.findById(vehicleId);
      if (!vehicle) {
        return {
          status: 404,
          payload: { error: 'VEHICLE_NOT_FOUND', message: 'Kendaraan tidak ditemukan.' },
        };
      }
      if (vehicle.active === false) {
        return {
          status: 409,
          payload: {
            error: 'VEHICLE_INACTIVE',
            message: `${vehicle.name} (${vehicle.plate}) sudah dinonaktifkan dan tidak dapat dipilih untuk peminjaman.`,
          },
        };
      }
      if (vehicle.status === 'perawatan') {
        return {
          status: 409,
          payload: {
            error: 'VEHICLE_IN_MAINTENANCE',
            message: `${vehicle.name} (${vehicle.plate}) sedang dalam perawatan dan tidak dapat dipilih.`,
          },
        };
      }
      const maintConflict = maintenanceRepo.findOverlappingForLoan(
        vehicle.id,
        startDatetime,
        endDatetime
      );
      if (maintConflict) {
        return {
          status: 409,
          payload: {
            error: 'MAINTENANCE_CONFLICT',
            message: `${vehicle.name} (${vehicle.plate}) sedang dijadwalkan perawatan pada ${maintConflict.startDate} s.d. ${maintConflict.endDate} sehingga tidak dapat dipilih.`,
          },
        };
      }
      const conflict = requestsRepo.findOverlapping({
        vehicleId: vehicle.id,
        startDatetime,
        endDatetime,
        statuses: ['disetujui', 'menunggu'],
      });
      if (conflict) {
        return {
          status: 409,
          payload: {
            error: 'SCHEDULE_CONFLICT',
            message: `Unit ${vehicle.name} sudah terjadwal pada rentang ${conflict.scheduleLabel}. Silakan pilih jadwal atau kendaraan lain.`,
          },
        };
      }

      const { scheduleLabel, dateLabel } = formatScheduleLabels(startDatetime, endDatetime);
      const created = requestsRepo.create({
        employeeId: employee.id,
        employeeName: employee.name,
        nip: employee.nip,
        bidang: employee.unit,
        employeeEmail: employee.email || null,
        employeePhone: employee.phone || null,
        vehicleId: vehicle.id,
        vehicleName: vehicle.name,
        plate: vehicle.plate,
        destination,
        keperluan,
        startDatetime,
        endDatetime,
        scheduleLabel,
        dateLabel,
        needsDriver,
        driverName: null,
        status: 'menunggu',
        adminNote: null,
      });

      vehiclesRepo.syncTodayBookingStatuses();
      return {
        status: 201,
        payload: {
          request: created,
          requests: buildPegawaiRequests(employee.id),
          vehicles: buildPegawaiVehicles(),
        },
      };
    });

    const outcome = submitTx.immediate();
    res.status(outcome.status).json(outcome.payload);
  });

  app.patch(
    '/api/pegawai/requests/:id/cancel',
    ...requirePegawaiAccess,
    (req: AuthenticatedRequest, res: Response) => {
      const id = sanitizeText(req.params.id, 64);
      const reason = sanitizeText(req.body?.reason, 300);

      if (!reason || reason.length < 3) {
        res.status(400).json({
          error: 'REASON_REQUIRED',
          message: 'Alasan pembatalan wajib diisi minimal 3 karakter untuk jejak audit BMN.',
        });
        return;
      }

      const existing = requestsRepo.findById(id);
      if (!existing) {
        res.status(404).json({ error: 'NOT_FOUND', message: 'Pengajuan tidak ditemukan.' });
        return;
      }

      // Strict Anti-IDOR ownership check
      if (existing.employeeId !== req.authUser!.id) {
        res.status(403).json({
          error: 'FORBIDDEN_IDOR',
          message: 'Anda tidak berwenang membatalkan pengajuan milik pegawai lain.',
        });
        return;
      }

      if (existing.status !== 'menunggu' && existing.status !== 'disetujui') {
        res.status(409).json({
          error: 'CANNOT_CANCEL_STATUS',
          message: 'Hanya pengajuan berstatus Menunggu atau Disetujui yang dapat dibatalkan.',
        });
        return;
      }

      const scanMap = gateLogsRepo.findScanTimesByLoanRequestIds([id]);
      if (scanMap[id]?.hasCheckedOut) {
        res.status(409).json({
          error: 'ALREADY_CHECKED_OUT',
          message:
            'Kendaraan sudah tercatat keluar gerbang. Pembatalan tidak diizinkan; silakan selesaikan pengembalian melalui gerbang.',
        });
        return;
      }

      const updated = requestsRepo.cancel(id, reason);
      vehiclesRepo.syncTodayBookingStatuses();

      res.json({
        request: updated,
        requests: buildPegawaiRequests(req.authUser!.id),
        vehicles: buildPegawaiVehicles(),
      });
    }
  );

  app.get('/api/pegawai/bast', ...requirePegawaiAccess, (req: AuthenticatedRequest, res: Response) => {
    res.json({ bastDocs: bastRepo.findByEmployeeId(req.authUser!.id) });
  });

  app.get('/api/pegawai/bast/:id', ...requirePegawaiAccess, (req: AuthenticatedRequest, res: Response) => {
    const id = sanitizeText(req.params.id, 64);
    const doc = bastRepo.findById(id);
    if (!doc) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Dokumen BAST tidak ditemukan.' });
      return;
    }

    // Strict Anti-IDOR ownership check
    if (doc.employeeId !== req.authUser!.id) {
      res.status(403).json({
        error: 'FORBIDDEN_IDOR',
        message: 'Anda tidak berwenang mengakses dokumen BAST milik pegawai lain.',
      });
      return;
    }

    res.json({ bast: doc });
  });

  app.put('/api/pegawai/profile', ...requirePegawaiAccess, (req: AuthenticatedRequest, res: Response) => {
    if (
      req.body?.role !== undefined ||
      req.body?.active !== undefined ||
      req.body?.accountStatus !== undefined ||
      req.body?.account_status !== undefined
    ) {
      res.status(403).json({
        error: 'ROLE_MANIPULATION_BLOCKED',
        message: 'Pegawai tidak dapat mengubah role atau status akun melalui profil.',
      });
      return;
    }

    const phone = sanitizeText(req.body?.phone, 40);
    if (!phone || !/^[0-9+\-\s()]{6,25}$/.test(phone)) {
      res.status(400).json({
        error: 'INVALID_PHONE',
        message: 'Format nomor HP / WhatsApp tidak valid (gunakan 6–25 digit angka).',
      });
      return;
    }

    const updated = employeesRepo.updatePhone(req.authUser!.id, phone);
    if (!updated) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Profil pegawai tidak ditemukan.' });
      return;
    }

    res.json({ profile: updated });
  });

  // Return JSON 404 for unknown or removed API routes (prevent SPA index.html fallback)
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({
      error: 'NOT_FOUND',
      message: 'Endpoint API tidak ditemukan.',
    });
  });

  // API error handler (malformed JSON, bad requests; sanitize 5xx messages in production)
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status =
      typeof (err as { status?: unknown })?.status === 'number'
        ? (err as { status: number }).status
        : 500;
    if (status >= 400 && status < 500) {
      res.status(status).json({
        error: 'BAD_REQUEST',
        message: 'Format permintaan tidak valid.',
      });
      return;
    }
    console.error('[SIPKD] Error API:', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'Terjadi kesalahan pada server.',
    });
  });

  // =========================================================================
  // 3. VITE MIDDLEWARE (DEV) OR STATIC DIST (PROD)
  // =========================================================================
  // Menyajikan file foto kendaraan yang diunggah
const uploadsDir = path.resolve(process.cwd(), 'uploads');
app.use('/uploads', express.static(uploadsDir));

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: { server: httpServer },
        ws: { server: httpServer },
        allowedHosts: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[SIPKD] Server aktif pada port ${PORT} (${process.env.NODE_ENV || 'development'})`);
  });

  const gracefulShutdown = (signal: string) => {
    console.log(`[SIPKD] Menerima sinyal ${signal}, menutup server dan checkpoint database...`);
    httpServer.close(() => {
      checkpointAndCloseDatabase();
      process.exit(0);
    });
    setTimeout(() => {
      checkpointAndCloseDatabase();
      process.exit(1);
    }, 8000).unref();
  };
  process.once('SIGINT', () => gracefulShutdown('SIGINT'));
  process.once('SIGTERM', () => gracefulShutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('[SIPKD] Gagal memulai server:', err);
  process.exit(1);
});
