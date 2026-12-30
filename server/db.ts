import crypto from 'crypto';
import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const DEFAULT_DATA_DIR = path.resolve(process.cwd(), 'data');
const configuredDbPath = (process.env.DATABASE_PATH || '').trim();
export const DB_PATH = configuredDbPath
  ? path.resolve(configuredDbPath)
  : path.join(DEFAULT_DATA_DIR, 'sipkd.db');
const DATA_DIR = path.dirname(DB_PATH);
export const BACKUP_DIR = (process.env.BACKUP_DIR || '').trim()
  ? path.resolve((process.env.BACKUP_DIR || '').trim())
  : path.join(DATA_DIR, 'backups');

fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new Database(DB_PATH);

// Mandatory SQLite best practices
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');
db.pragma('busy_timeout = 5000');

export function getDatabaseHealth(): { ok: boolean; journalMode: string; foreignKeys: number } {
  try {
    db.prepare('SELECT 1').get();
    const jm = db.pragma('journal_mode', { simple: true }) as string;
    const fk = Number(db.pragma('foreign_keys', { simple: true }) || 0);
    return { ok: true, journalMode: String(jm || 'unknown'), foreignKeys: fk };
  } catch {
    return { ok: false, journalMode: 'error', foreignKeys: 0 };
  }
}

export function checkpointAndCloseDatabase(): void {
  try {
    db.pragma('wal_checkpoint(TRUNCATE)');
  } catch {
    // Ignore checkpoint failures during shutdown
  }
  try {
    db.close();
  } catch {
    // Already closed
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(password, salt, expected.length);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      nip TEXT NOT NULL UNIQUE,
      username TEXT UNIQUE,
      password_hash TEXT,
      email TEXT UNIQUE,
      unit TEXT NOT NULL,
      unit_key TEXT NOT NULL CHECK(unit_key IN ('madrasah', 'urais', 'phu', 'umum', 'keamanan')),
      jabatan TEXT NOT NULL,
      phone TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'pegawai' CHECK(role IN ('super_admin', 'admin', 'admin_bmn', 'pegawai', 'satpam')),
      active INTEGER NOT NULL DEFAULT 1,
      account_status TEXT NOT NULL DEFAULT 'aktif' CHECK(account_status IN ('menunggu_verifikasi', 'aktif', 'ditolak', 'nonaktif')),
      registration_source TEXT NOT NULL DEFAULT 'admin_created' CHECK(registration_source IN ('self_register', 'admin_created', 'system_seed')),
      rejection_reason TEXT,
      verified_by_id TEXT,
      verified_by_name TEXT,
      verified_by_username TEXT,
      verified_at TEXT,
      total_loans INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vehicles (
      id TEXT PRIMARY KEY,
      vehicle_code TEXT UNIQUE,
      name TEXT NOT NULL,
      brand TEXT,
      plate TEXT NOT NULL UNIQUE,
      year INTEGER NOT NULL,
      transmission TEXT NOT NULL CHECK(transmission IN ('Matic', 'Manual')),
      seats INTEGER NOT NULL DEFAULT 7,
      category TEXT NOT NULL CHECK(category IN ('mpv', 'suv', 'minibus')),
      status TEXT NOT NULL DEFAULT 'tersedia' CHECK(status IN ('tersedia', 'dibooking_hari_ini', 'dipinjam', 'perawatan')),
      active INTEGER NOT NULL DEFAULT 1,
      chassis_number TEXT,
      engine_number TEXT,
      qr_token TEXT NOT NULL UNIQUE,
      last_scan TEXT NOT NULL,
      last_scan_at TEXT,
      image TEXT NOT NULL,
      odometer INTEGER NOT NULL DEFAULT 0,
      note TEXT
    );

    CREATE TABLE IF NOT EXISTS loan_requests (
      id TEXT PRIMARY KEY,
      employee_id TEXT REFERENCES employees(id) ON DELETE SET NULL,
      employee_name TEXT NOT NULL,
      nip TEXT NOT NULL,
      bidang TEXT NOT NULL,
      employee_email TEXT,
      employee_phone TEXT,
      vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE RESTRICT,
      vehicle_name TEXT NOT NULL,
      plate TEXT NOT NULL,
      destination TEXT NOT NULL,
      keperluan TEXT,
      start_datetime TEXT NOT NULL,
      end_datetime TEXT NOT NULL,
      schedule_label TEXT NOT NULL,
      date_label TEXT NOT NULL,
      submission_mode TEXT NOT NULL DEFAULT 'form_online',
      surat_nomor TEXT NOT NULL DEFAULT '-',
      surat_file TEXT NOT NULL DEFAULT '-',
      surat_stored_name TEXT,
      surat_mime_type TEXT,
      signature_data TEXT,
      needs_driver INTEGER NOT NULL DEFAULT 0,
      driver_name TEXT,
      status TEXT NOT NULL DEFAULT 'menunggu' CHECK(status IN ('menunggu', 'disetujui', 'ditolak', 'dibatalkan', 'selesai')),
      admin_note TEXT,
      rejection_reason TEXT,
      cancellation_reason TEXT,
      cancelled_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gate_logs (
      id TEXT PRIMARY KEY,
      vehicle_id TEXT REFERENCES vehicles(id) ON DELETE SET NULL,
      loan_request_id TEXT REFERENCES loan_requests(id) ON DELETE SET NULL,
      scanned_at TEXT NOT NULL,
      time_short TEXT NOT NULL,
      time_full TEXT NOT NULL,
      vehicle_name TEXT NOT NULL,
      plate TEXT NOT NULL,
      borrower TEXT NOT NULL,
      officer_id TEXT,
      officer_username TEXT,
      officer TEXT NOT NULL,
      scanner_device TEXT NOT NULL,
      direction TEXT NOT NULL CHECK(direction IN ('keluar', 'masuk', 'anomali')),
      outcome TEXT NOT NULL CHECK(outcome IN ('VALID_KELUAR', 'VALID_KEMBALI', 'REJECTED')),
      odometer TEXT NOT NULL,
      fuel_level TEXT NOT NULL,
      qr_token TEXT NOT NULL,
      note TEXT
    );

    CREATE TABLE IF NOT EXISTS usage_transactions (
      id TEXT PRIMARY KEY,
      vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE RESTRICT,
      vehicle_name TEXT NOT NULL,
      plate TEXT NOT NULL,
      loan_request_id TEXT REFERENCES loan_requests(id) ON DELETE SET NULL,
      borrower TEXT NOT NULL,
      checkout_at TEXT NOT NULL,
      checkout_officer_id TEXT NOT NULL,
      checkout_officer_name TEXT NOT NULL,
      checkin_at TEXT,
      checkin_officer_id TEXT,
      checkin_officer_name TEXT,
      status TEXT NOT NULL DEFAULT 'berlangsung' CHECK(status IN ('berlangsung', 'selesai'))
    );

    CREATE TABLE IF NOT EXISTS maintenance_records (
      id TEXT PRIMARY KEY,
      vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE RESTRICT,
      vehicle_name TEXT NOT NULL,
      plate TEXT NOT NULL,
      jenis TEXT NOT NULL,
      bengkel TEXT NOT NULL DEFAULT '-',
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      biaya_estimasi TEXT,
      status TEXT NOT NULL DEFAULT 'berlangsung' CHECK(status IN ('terjadwal', 'berlangsung', 'selesai')),
      note TEXT,
      created_by_id TEXT,
      created_by_name TEXT,
      created_by_username TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS bast_docs (
      id TEXT PRIMARY KEY,
      employee_id TEXT REFERENCES employees(id) ON DELETE SET NULL,
      nomor TEXT NOT NULL UNIQUE,
      tanggal TEXT NOT NULL,
      period_key TEXT NOT NULL CHECK(period_key IN ('des', 'nov')),
      borrower TEXT NOT NULL,
      nip TEXT NOT NULL,
      vehicle_id TEXT REFERENCES vehicles(id) ON DELETE SET NULL,
      vehicle_name TEXT NOT NULL,
      plate TEXT NOT NULL,
      odometer TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'lengkap' CHECK(status IN ('lengkap', 'menunggu_kembali', 'dibatalkan')),
      cancellation_reason TEXT,
      cancelled_at TEXT
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      service_hours TEXT NOT NULL,
      max_loan_days TEXT NOT NULL,
      min_lead_days INTEGER NOT NULL DEFAULT 7,
      scan_cooldown_minutes INTEGER NOT NULL DEFAULT 3,
      require_surat_tugas INTEGER NOT NULL DEFAULT 0,
      auto_sync_scanner INTEGER NOT NULL DEFAULT 1,
      wa_notification INTEGER NOT NULL DEFAULT 1
    );

    CREATE INDEX IF NOT EXISTS idx_loan_requests_vehicle_time
      ON loan_requests (vehicle_id, status, start_datetime, end_datetime);
    CREATE INDEX IF NOT EXISTS idx_gate_logs_scanned_at
      ON gate_logs (scanned_at DESC);
    CREATE INDEX IF NOT EXISTS idx_vehicles_qr_token
      ON vehicles (qr_token);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires_at
      ON sessions (expires_at);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_usage_tx_one_active
      ON usage_transactions (vehicle_id) WHERE status = 'berlangsung';
    CREATE INDEX IF NOT EXISTS idx_usage_tx_status
      ON usage_transactions (status, checkout_at DESC);
    CREATE INDEX IF NOT EXISTS idx_maintenance_vehicle_status
      ON maintenance_records (vehicle_id, status, start_date, end_date);

    CREATE TABLE IF NOT EXISTS account_audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT,
      actor_username TEXT,
      actor_name TEXT,
      target_id TEXT,
      target_username TEXT,
      target_name TEXT,
      action TEXT NOT NULL,
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_account_audit_created
      ON account_audit_logs (created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_loan_requests_status_created
      ON loan_requests (status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_gate_logs_vehicle_scanned
      ON gate_logs (vehicle_id, scanned_at DESC);
    CREATE INDEX IF NOT EXISTS idx_gate_logs_outcome_scanned
      ON gate_logs (outcome, scanned_at DESC);
    CREATE INDEX IF NOT EXISTS idx_vehicles_status_active
      ON vehicles (status, active);
    CREATE INDEX IF NOT EXISTS idx_employees_role_active
      ON employees (role, active);
  `);

  migrateEmployeeAuthColumns();
  migrateEmployeeRoleSchema();
  migrateAccountVerificationColumns();
  migrateEmployeeOwnershipColumns();
  migrateLoanRequestSignatureColumns();
  migrateTahap2Columns();
  migrateTahap3VehicleColumns();
  migrateTahap4ScannerSchema();
  migrateTahap11DriverColumns();
  seedInitialData();
  ensureDefaultAdminAccount();
  ensureDefaultRoleAccounts();
  backfillEmployeeOwnership();
  backfillActiveUsageTransactions();
  backfillActiveMaintenanceRecords();
}

/**
 * Safely migrates existing SQLite databases created prior to username/password auth.
 */
function migrateEmployeeAuthColumns() {
  const cols = db.prepare('PRAGMA table_info(employees)').all() as { name: string }[];
  const names = new Set(cols.map((c) => c.name));
  if (!names.has('username')) {
    db.exec('ALTER TABLE employees ADD COLUMN username TEXT');
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_employees_username ON employees(username)');
  }
  if (!names.has('password_hash')) {
    db.exec('ALTER TABLE employees ADD COLUMN password_hash TEXT');
  }
  if (!names.has('active')) {
    db.exec('ALTER TABLE employees ADD COLUMN active INTEGER NOT NULL DEFAULT 1');
  }
}

/**
 * Safely rebuilds the employees table on older SQLite databases whose CHECK constraints
 * only allowed ('admin_bmn', 'pegawai') and unit_key without 'keamanan'.
 * Preserves all existing rows, IDs, passwords, and foreign key references.
 */
function migrateEmployeeRoleSchema() {
  const tableRow = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'employees'")
    .get() as { sql: string } | undefined;
  const sql = tableRow?.sql || '';

  const hasNewRoles =
    sql.includes("'super_admin'") &&
    sql.includes("'satpam'") &&
    sql.includes("'admin'");
  const hasKeamananUnit = sql.includes("'keamanan'");
  const hasActiveCol = /\bactive\b/.test(sql);

  if (!hasNewRoles || !hasKeamananUnit || !hasActiveCol) {
    db.pragma('foreign_keys = OFF');
    try {
      const migrateTx = db.transaction(() => {
        db.exec(`
          CREATE TABLE employees_new (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            nip TEXT NOT NULL UNIQUE,
            username TEXT UNIQUE,
            password_hash TEXT,
            email TEXT UNIQUE,
            unit TEXT NOT NULL,
            unit_key TEXT NOT NULL CHECK(unit_key IN ('madrasah', 'urais', 'phu', 'umum', 'keamanan')),
            jabatan TEXT NOT NULL,
            phone TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'pegawai' CHECK(role IN ('super_admin', 'admin', 'admin_bmn', 'pegawai', 'satpam')),
            active INTEGER NOT NULL DEFAULT 1,
            total_loans INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
          );

          INSERT INTO employees_new (
            id, name, nip, username, password_hash, email,
            unit, unit_key, jabatan, phone, role, active, total_loans, created_at
          )
          SELECT
            id,
            name,
            nip,
            username,
            password_hash,
            email,
            unit,
            CASE WHEN unit_key IN ('madrasah', 'urais', 'phu', 'umum', 'keamanan') THEN unit_key ELSE 'umum' END,
            jabatan,
            phone,
            CASE
              WHEN role = 'admin_bmn' THEN 'admin'
              WHEN role IN ('super_admin', 'admin', 'pegawai', 'satpam') THEN role
              ELSE 'pegawai'
            END,
            COALESCE(active, 1),
            total_loans,
            created_at
          FROM employees;

          DROP TABLE employees;
          ALTER TABLE employees_new RENAME TO employees;
          CREATE UNIQUE INDEX IF NOT EXISTS idx_employees_username ON employees(username);
        `);
      });
      migrateTx();
    } finally {
      db.pragma('foreign_keys = ON');
    }
  } else {
    // Normalize any lingering legacy admin_bmn rows to admin while keeping credentials untouched
    db.prepare("UPDATE employees SET role = 'admin' WHERE role = 'admin_bmn'").run();
  }
}

/**
 * Safely adds employee self-registration and Super Admin verification columns
 * to existing SQLite databases without touching existing credentials or accounts.
 */
function migrateAccountVerificationColumns() {
  const cols = db.prepare('PRAGMA table_info(employees)').all() as { name: string }[];
  const names = new Set(cols.map((c) => c.name));

  if (!names.has('account_status')) {
    db.exec("ALTER TABLE employees ADD COLUMN account_status TEXT NOT NULL DEFAULT 'aktif'");
  }
  if (!names.has('registration_source')) {
    db.exec("ALTER TABLE employees ADD COLUMN registration_source TEXT NOT NULL DEFAULT 'admin_created'");
  }
  if (!names.has('rejection_reason')) {
    db.exec('ALTER TABLE employees ADD COLUMN rejection_reason TEXT');
  }
  if (!names.has('verified_by_id')) {
    db.exec('ALTER TABLE employees ADD COLUMN verified_by_id TEXT');
  }
  if (!names.has('verified_by_name')) {
    db.exec('ALTER TABLE employees ADD COLUMN verified_by_name TEXT');
  }
  if (!names.has('verified_by_username')) {
    db.exec('ALTER TABLE employees ADD COLUMN verified_by_username TEXT');
  }
  if (!names.has('verified_at')) {
    db.exec('ALTER TABLE employees ADD COLUMN verified_at TEXT');
  }

  // Ensure existing rows have consistent account_status aligned with active flag
  db.exec(`
    UPDATE employees
    SET account_status = CASE WHEN COALESCE(active, 1) = 1 THEN 'aktif' ELSE 'nonaktif' END
    WHERE account_status IS NULL
       OR trim(account_status) = ''
       OR (account_status = 'aktif' AND COALESCE(active, 1) = 0);
  `);
  db.exec(`
    UPDATE employees
    SET registration_source = 'admin_created'
    WHERE registration_source IS NULL OR trim(registration_source) = '';
  `);
  db.exec(
    'CREATE INDEX IF NOT EXISTS idx_employees_account_status ON employees (account_status, created_at DESC)'
  );
  db.exec(
    'CREATE INDEX IF NOT EXISTS idx_employees_reg_source ON employees (registration_source, created_at DESC)'
  );
}

/**
 * Safely adds employee_id ownership foreign keys to loan_requests and bast_docs on existing DBs.
 */
function migrateEmployeeOwnershipColumns() {
  const reqCols = db.prepare('PRAGMA table_info(loan_requests)').all() as { name: string }[];
  if (!reqCols.some((c) => c.name === 'employee_id')) {
    db.exec('ALTER TABLE loan_requests ADD COLUMN employee_id TEXT REFERENCES employees(id) ON DELETE SET NULL');
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_loan_requests_employee_id ON loan_requests(employee_id)');

  const bastCols = db.prepare('PRAGMA table_info(bast_docs)').all() as { name: string }[];
  if (!bastCols.some((c) => c.name === 'employee_id')) {
    db.exec('ALTER TABLE bast_docs ADD COLUMN employee_id TEXT REFERENCES employees(id) ON DELETE SET NULL');
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_bast_docs_employee_id ON bast_docs(employee_id)');
}

/**
 * Legacy compatibility columns kept nullable/defaulted so older SQLite databases
 * open safely without dropping historical rows. Online submissions no longer
 * store uploaded letters or digital signatures.
 */
function migrateLoanRequestSignatureColumns() {
  const cols = db.prepare('PRAGMA table_info(loan_requests)').all() as { name: string }[];
  const names = new Set(cols.map((c) => c.name));
  if (!names.has('submission_mode')) {
    db.exec("ALTER TABLE loan_requests ADD COLUMN submission_mode TEXT NOT NULL DEFAULT 'form_online'");
  }
  if (!names.has('employee_email')) {
    db.exec('ALTER TABLE loan_requests ADD COLUMN employee_email TEXT');
  }
  if (!names.has('employee_phone')) {
    db.exec('ALTER TABLE loan_requests ADD COLUMN employee_phone TEXT');
  }
  if (!names.has('signature_data')) {
    db.exec('ALTER TABLE loan_requests ADD COLUMN signature_data TEXT');
  }
}

/**
 * Safely adds optional driver fields (needs_driver, driver_name) to loan_requests
 * so website, mobile, backend, database, and reports stay consistent.
 */
function migrateTahap11DriverColumns() {
  const cols = db.prepare('PRAGMA table_info(loan_requests)').all() as { name: string }[];
  const names = new Set(cols.map((c) => c.name));
  if (!names.has('needs_driver')) {
    db.exec('ALTER TABLE loan_requests ADD COLUMN needs_driver INTEGER NOT NULL DEFAULT 0');
  }
  if (!names.has('driver_name')) {
    db.exec('ALTER TABLE loan_requests ADD COLUMN driver_name TEXT');
  }
}

/**
 * Safely migrates existing SQLite databases for Stage 2 online loan requests:
 * adds keperluan and rejection_reason to loan_requests, and min_lead_days (default 7) to app_settings.
 */
function migrateTahap2Columns() {
  const reqCols = db.prepare('PRAGMA table_info(loan_requests)').all() as { name: string }[];
  const reqNames = new Set(reqCols.map((c) => c.name));
  if (!reqNames.has('keperluan')) {
    db.exec('ALTER TABLE loan_requests ADD COLUMN keperluan TEXT');
  }
  if (!reqNames.has('rejection_reason')) {
    db.exec('ALTER TABLE loan_requests ADD COLUMN rejection_reason TEXT');
  }

  db.prepare(
    "UPDATE loan_requests SET keperluan = destination WHERE keperluan IS NULL OR trim(keperluan) = ''"
  ).run();
  db.prepare(
    "UPDATE loan_requests SET rejection_reason = admin_note WHERE status = 'ditolak' AND rejection_reason IS NULL AND admin_note IS NOT NULL"
  ).run();

  const settingsCols = db.prepare('PRAGMA table_info(app_settings)').all() as { name: string }[];
  const settingsNames = new Set(settingsCols.map((c) => c.name));
  if (!settingsNames.has('min_lead_days')) {
    db.exec('ALTER TABLE app_settings ADD COLUMN min_lead_days INTEGER NOT NULL DEFAULT 7');
  }
}

/**
 * Safely migrates existing SQLite databases for Stage 3 vehicle management:
 * adds vehicle_code, brand, chassis_number, engine_number, and active flag,
 * backfills codes/brands on existing rows, and normalizes legacy `dibooking_hari_ini`
 * back to `tersedia` so `Di Booking` is derived dynamically from approved schedules.
 */
function migrateTahap3VehicleColumns() {
  const cols = db.prepare('PRAGMA table_info(vehicles)').all() as { name: string }[];
  const names = new Set(cols.map((c) => c.name));

  if (!names.has('vehicle_code')) {
    db.exec('ALTER TABLE vehicles ADD COLUMN vehicle_code TEXT');
  }
  if (!names.has('brand')) {
    db.exec('ALTER TABLE vehicles ADD COLUMN brand TEXT');
  }
  if (!names.has('chassis_number')) {
    db.exec('ALTER TABLE vehicles ADD COLUMN chassis_number TEXT');
  }
  if (!names.has('engine_number')) {
    db.exec('ALTER TABLE vehicles ADD COLUMN engine_number TEXT');
  }
  if (!names.has('active')) {
    db.exec('ALTER TABLE vehicles ADD COLUMN active INTEGER NOT NULL DEFAULT 1');
  }

  db.exec(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_vehicles_code ON vehicles(vehicle_code) WHERE vehicle_code IS NOT NULL'
  );

  // Backfill vehicle_code and brand for existing rows missing them
  const existing = db
    .prepare('SELECT id, rowid, name, vehicle_code, brand FROM vehicles ORDER BY rowid ASC')
    .all() as {
    id: string;
    rowid: number;
    name: string;
    vehicle_code: string | null;
    brand: string | null;
  }[];

  const usedCodes = new Set(
    existing.map((r) => (r.vehicle_code || '').toUpperCase()).filter(Boolean)
  );
  const updateVeh = db.prepare('UPDATE vehicles SET vehicle_code = ?, brand = ?, active = COALESCE(active, 1) WHERE id = ?');

  let seq = 1;
  const tx = db.transaction(() => {
    for (const row of existing) {
      let code = row.vehicle_code ? row.vehicle_code.trim().toUpperCase() : '';
      if (!code) {
        while (usedCodes.has(`KND-${String(seq).padStart(3, '0')}`)) {
          seq += 1;
        }
        code = `KND-${String(seq).padStart(3, '0')}`;
        usedCodes.add(code);
        seq += 1;
      }
      const brand = row.brand && row.brand.trim() ? row.brand.trim() : row.name.trim().split(/\s+/)[0] || '-';
      updateVeh.run(code, brand, row.id);
    }

    // Normalize legacy static `dibooking_hari_ini` back to `tersedia`
    db.prepare("UPDATE vehicles SET status = 'tersedia' WHERE status = 'dibooking_hari_ini'").run();
  });
  tx();
}

/**
 * Safely migrates existing SQLite databases for Stage 4 scanner hardening:
 * adds officer_id and officer_username columns to gate_logs, and indexes them.
 */
function migrateTahap4ScannerSchema() {
  const cols = db.prepare('PRAGMA table_info(gate_logs)').all() as { name: string }[];
  const names = new Set(cols.map((c) => c.name));
  if (!names.has('officer_id')) {
    db.exec('ALTER TABLE gate_logs ADD COLUMN officer_id TEXT');
  }
  if (!names.has('officer_username')) {
    db.exec('ALTER TABLE gate_logs ADD COLUMN officer_username TEXT');
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_gate_logs_officer_id ON gate_logs(officer_id)');

  // Backfill officer_id/officer_username for legacy logs matching an existing employee name
  const satpamRows = db
    .prepare("SELECT id, name, username FROM employees WHERE role = 'satpam'")
    .all() as { id: string; name: string; username: string | null }[];
  const updateOfficer = db.prepare(
    'UPDATE gate_logs SET officer_id = ?, officer_username = ? WHERE id = ? AND officer_id IS NULL'
  );
  const legacyLogs = db
    .prepare('SELECT id, officer FROM gate_logs WHERE officer_id IS NULL')
    .all() as { id: string; officer: string }[];

  for (const log of legacyLogs) {
    const matched = satpamRows.find(
      (s) =>
        s.name.toLowerCase() === log.officer.toLowerCase() ||
        log.officer.toLowerCase().includes(s.name.split(' ')[0].toLowerCase())
    );
    if (matched) {
      updateOfficer.run(matched.id, matched.username, log.id);
    }
  }
}

/**
 * Ensures every vehicle currently marked `dipinjam` has an active usage_transactions row
 * so check-in scanning works seamlessly against seeded or migrated data.
 */
function backfillActiveUsageTransactions() {
  const borrowedVehicles = db
    .prepare(`
      SELECT v.id, v.name, v.plate, v.note, v.last_scan_at
      FROM vehicles v
      WHERE v.status = 'dipinjam'
        AND NOT EXISTS (
          SELECT 1 FROM usage_transactions ut
          WHERE ut.vehicle_id = v.id AND ut.status = 'berlangsung'
        )
    `)
    .all() as {
    id: string;
    name: string;
    plate: string;
    note: string | null;
    last_scan_at: string | null;
  }[];

  if (borrowedVehicles.length === 0) return;

  const findLoan = db.prepare(`
    SELECT id, employee_name
    FROM loan_requests
    WHERE vehicle_id = ? AND status = 'disetujui'
    ORDER BY start_datetime DESC
    LIMIT 1
  `);
  const findCheckoutLog = db.prepare(`
    SELECT loan_request_id, borrower, scanned_at, officer_id, officer
    FROM gate_logs
    WHERE vehicle_id = ? AND outcome = 'VALID_KELUAR'
    ORDER BY scanned_at DESC
    LIMIT 1
  `);
  const insertTx = db.prepare(`
    INSERT INTO usage_transactions (
      id, vehicle_id, vehicle_name, plate, loan_request_id, borrower,
      checkout_at, checkout_officer_id, checkout_officer_name,
      checkin_at, checkin_officer_id, checkin_officer_name, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, 'berlangsung')
  `);

  const tx = db.transaction(() => {
    for (const v of borrowedVehicles) {
      const loan = findLoan.get(v.id) as { id: string; employee_name: string } | undefined;
      const log = findCheckoutLog.get(v.id) as
        | {
            loan_request_id: string | null;
            borrower: string;
            scanned_at: string;
            officer_id: string | null;
            officer: string;
          }
        | undefined;

      const txId = `TRX-SEED-${v.id.toUpperCase()}`;
      const borrower =
        loan?.employee_name ||
        log?.borrower ||
        (v.note ? v.note.split('·')[0].trim() : 'Pengguna Dinas');
      const checkoutAt = log?.scanned_at || v.last_scan_at || new Date().toISOString();
      const officerId = log?.officer_id || 'emp-satpam-1';
      const officerName = log?.officer || 'Petugas Keamanan';

      insertTx.run(
        txId,
        v.id,
        v.name,
        v.plate,
        loan?.id ?? log?.loan_request_id ?? null,
        borrower,
        checkoutAt,
        officerId,
        officerName
      );
    }
  });
  tx();
}

/**
 * Ensures any vehicle currently in `status = 'perawatan'` has an active maintenance_records row
 * so Perawatan Kendaraan reflects actual database state immediately without mock data.
 */
function backfillActiveMaintenanceRecords() {
  const maintVehicles = db
    .prepare(`
      SELECT v.id, v.name, v.plate, v.note
      FROM vehicles v
      WHERE v.status = 'perawatan'
        AND NOT EXISTS (
          SELECT 1 FROM maintenance_records m
          WHERE m.vehicle_id = v.id AND m.status = 'berlangsung'
        )
    `)
    .all() as { id: string; name: string; plate: string; note: string | null }[];

  if (maintVehicles.length === 0) return;

  const adminRow = db
    .prepare("SELECT id, name, username FROM employees WHERE role IN ('super_admin', 'admin') ORDER BY role DESC LIMIT 1")
    .get() as { id: string; name: string; username: string | null } | undefined;

  const now = new Date();
  const nowIso = now.toISOString();
  const todayFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const startDate = todayFmt.format(now);
  const endObj = new Date(now.getTime() + 3 * 24 * 60 * 60_000);
  const endDate = todayFmt.format(endObj);

  const insertMaint = db.prepare(`
    INSERT INTO maintenance_records (
      id, vehicle_id, vehicle_name, plate, jenis, bengkel,
      start_date, end_date, biaya_estimasi, status, note,
      created_by_id, created_by_name, created_by_username,
      created_at, updated_at, completed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 'berlangsung', ?, ?, ?, ?, ?, ?, NULL)
  `);

  const tx = db.transaction(() => {
    for (const v of maintVehicles) {
      const mId = `MNT-SEED-${v.id.toUpperCase()}`;
      const exists = db.prepare('SELECT id FROM maintenance_records WHERE id = ?').get(mId);
      if (exists) continue;
      insertMaint.run(
        mId,
        v.id,
        v.name,
        v.plate,
        v.note || 'Perawatan / Servis Berkala',
        'Bengkel Rekanan Kanwil',
        startDate,
        endDate,
        v.note || 'Sedang menjalani perawatan kendaraan dinas.',
        adminRow?.id ?? 'emp-admin-root',
        adminRow?.name ?? 'Admin Bagian Umum',
        adminRow?.username ?? 'admin',
        nowIso,
        nowIso
      );
    }
  });
  tx();
}

/**
 * Backfills employee_id on existing loan_requests and bast_docs using normalized NIP matching.
 */
function backfillEmployeeOwnership() {
  const employees = db.prepare('SELECT id, nip FROM employees').all() as { id: string; nip: string }[];
  const byNormalizedNip = new Map<string, string>();
  for (const e of employees) {
    byNormalizedNip.set(e.nip.replace(/\s+/g, ''), e.id);
  }

  const missingReqs = db
    .prepare('SELECT id, nip FROM loan_requests WHERE employee_id IS NULL')
    .all() as { id: string; nip: string }[];
  const updateReq = db.prepare('UPDATE loan_requests SET employee_id = ? WHERE id = ?');

  const missingBasts = db
    .prepare('SELECT id, nip FROM bast_docs WHERE employee_id IS NULL')
    .all() as { id: string; nip: string }[];
  const updateBast = db.prepare('UPDATE bast_docs SET employee_id = ? WHERE id = ?');

  const tx = db.transaction(() => {
    for (const r of missingReqs) {
      const empId = byNormalizedNip.get(r.nip.replace(/\s+/g, ''));
      if (empId) updateReq.run(empId, r.id);
    }
    for (const b of missingBasts) {
      const empId = byNormalizedNip.get(b.nip.replace(/\s+/g, ''));
      if (empId) updateBast.run(empId, b.id);
    }
  });
  tx();
}

function isoOffset(minutesOffset: number): string {
  return new Date(Date.now() + minutesOffset * 60_000).toISOString();
}

function seedInitialData() {
  const settingsCount = db.prepare('SELECT COUNT(*) as cnt FROM app_settings').get() as { cnt: number };
  if (settingsCount.cnt === 0) {
    db.prepare(`
      INSERT INTO app_settings (
        id, service_hours, max_loan_days, min_lead_days, scan_cooldown_minutes,
        require_surat_tugas, auto_sync_scanner, wa_notification
      ) VALUES (1, ?, ?, 7, ?, 0, 1, 1)
    `).run('07:00 – 17:00 WIB', '3 Hari Kerja', 3);
  }

  // Jangan mengisi ulang data contoh setelah database di-reset, kecuali diaktifkan eksplisit lewat SEED_DEMO_DATA=true
  if (process.env.SEED_DEMO_DATA !== 'true') {
    return;
  }

  const empCount = db.prepare('SELECT COUNT(*) as cnt FROM employees').get() as { cnt: number };
  if (empCount.cnt === 0 && process.env.NODE_ENV !== 'production') {
    const insertEmp = db.prepare(`
      INSERT INTO employees (
        id, name, nip, username, password_hash, email,
        unit, unit_key, jabatan, phone, role, total_loans, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const nowIso = new Date().toISOString();
    const defaultAdminPass = hashPassword(
      (process.env.ADMIN_DEFAULT_PASSWORD || '').trim() || 'kemenag2026'
    );
    const defaultPegawaiPass = hashPassword(
      (process.env.PEGAWAI_DEFAULT_PASSWORD || '').trim() || 'pegawai2026'
    );

    const seedEmployees = [
      ['emp-1', 'Budi Santoso, S.Pd.I', '199004122015031002', 'budi.santoso', defaultPegawaiPass, 'budi.santoso@kemenag-jateng.go.id', 'Bidang Pendidikan Madrasah', 'madrasah', 'Analis Data Pendidikan', '0812-2841-9032', 'pegawai', 12],
      ['emp-2', 'Dra. Siti Aminah, M.Ag', '197806142005012004', 'siti.aminah', defaultPegawaiPass, 'siti.aminah@kemenag-jateng.go.id', 'Bidang Urusan Agama Islam', 'urais', 'Kepala Seksi Kepenghuluan', '0813-9011-4421', 'pegawai', 9],
      ['emp-3', 'H. Ahmad Fauzi, S.H.I', '198411032009121003', 'ahmad.fauzi', defaultPegawaiPass, 'ahmad.fauzi@kemenag-jateng.go.id', 'Bidang Penyelenggaraan Haji & Umrah', 'phu', 'Penelaah Dokumen Haji', '0815-7730-1129', 'pegawai', 7],
      ['emp-4', 'Rina Kartika, S.Kom', '199208172019032011', 'rina.kartika', defaultAdminPass, 'rina.kartika@kemenag-jateng.go.id', 'Subbag Umum & BMN', 'umum', 'Pranata Komputer Ahli Pertama', '0857-4022-8810', 'admin', 5],
      ['emp-5', 'Drs. Hendra Wijaya', '197503192000031001', 'hendra.wijaya', defaultPegawaiPass, 'hendra.wijaya@kemenag-jateng.go.id', 'Subbag Umum & BMN', 'umum', 'Analis Tata Usaha', '0812-2590-7712', 'pegawai', 8],
    ] as const;

    const tx = db.transaction(() => {
      for (const row of seedEmployees) {
        insertEmp.run(...row, nowIso);
      }
    });
    tx();
  }

  const vehCount = db.prepare('SELECT COUNT(*) as cnt FROM vehicles').get() as { cnt: number };
  if (vehCount.cnt === 0) {
    const imgInnova = '/src/assets/images/car_innova_zenix_1797907461322.jpg';
    const imgXpander = '/src/assets/images/car_xpander_1797907462301.jpg';
    const imgHiace = '/src/assets/images/car_hiace_1797907461814.jpg';

    const insertVeh = db.prepare(`
      INSERT INTO vehicles (
        id, vehicle_code, name, brand, plate, year, transmission, seats, category, status, active,
        qr_token, last_scan, last_scan_at, image, odometer, note
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)
    `);

    const pastScan20m = isoOffset(-20);
    const pastScan45m = isoOffset(-45);
    const pastScanDay = isoOffset(-1440);

    const seedVehicles = [
      ['veh-1', 'KND-001', 'Toyota Innova Reborn', 'Toyota', 'H 1045 XA', 2023, 'Matic', 7, 'mpv', 'dipinjam', 'KMG-9F4A2C81', 'Hari ini, 08:15 WIB', pastScan20m, imgInnova, 42180, 'Sedang dinas luar kota'],
      ['veh-2', 'KND-002', 'Toyota Innova Reborn', 'Toyota', 'H 1046 XA', 2023, 'Matic', 7, 'mpv', 'tersedia', 'KMG-3B7E1D04', 'Kemarin, 16:40 WIB', pastScanDay, imgInnova, 38940, null],
      ['veh-3', 'KND-003', 'Toyota Innova Zenix', 'Toyota', 'H 1024 XA', 2024, 'Matic', 7, 'mpv', 'tersedia', 'KMG-6E2A9B17', '20 Des, 15:20 WIB', pastScanDay, imgInnova, 14250, 'Unit operasional pimpinan'],
      ['veh-4', 'KND-004', 'Mitsubishi Xpander', 'Mitsubishi', 'H 1102 XB', 2024, 'Matic', 7, 'mpv', 'tersedia', 'KMG-7C2F5A90', '19 Des, 14:20 WIB', pastScanDay, imgXpander, 19420, null],
      ['veh-5', 'KND-005', 'Mitsubishi Xpander', 'Mitsubishi', 'H 1458 XB', 2023, 'Manual', 7, 'mpv', 'tersedia', 'KMG-8A1C4D65', 'Hari ini, 06:45 WIB', pastScan45m, imgXpander, 27890, null],
      ['veh-6', 'KND-006', 'Toyota HiAce Commuter', 'Toyota', 'H 7012 XC', 2022, 'Manual', 14, 'minibus', 'dipinjam', 'KMG-4F8B2E31', 'Hari ini, 07:30 WIB', pastScan45m, imgHiace, 53410, 'Dinas Luar Kota · Asrama Haji'],
      ['veh-7', 'KND-007', 'Toyota HiAce Commuter', 'Toyota', 'H 1208 XC', 2022, 'Manual', 14, 'minibus', 'perawatan', 'KMG-5D1B8E22', '15 Des, 09:05 WIB', pastScanDay, imgHiace, 64810, 'Servis berkala 65.000 km'],
      ['veh-8', 'KND-008', 'Toyota Fortuner VRZ', 'Toyota', 'H 1009 XA', 2024, 'Matic', 7, 'suv', 'tersedia', 'KMG-2C9E7F44', '18 Des, 17:00 WIB', pastScanDay, imgInnova, 11320, null],
      ['veh-9', 'KND-009', 'Toyota Avanza Veloz', 'Toyota', 'H 1189 XD', 2023, 'Matic', 7, 'mpv', 'tersedia', 'KMG-1D4A6C98', 'Hari ini, 07:52 WIB', pastScan45m, imgXpander, 31020, null],
      ['veh-10', 'KND-010', 'Toyota Innova Reborn', 'Toyota', 'H 1234 XX', 2023, 'Matic', 7, 'mpv', 'tersedia', 'KMG-9B3F1E72', '20 Des, 16:05 WIB', pastScanDay, imgInnova, 29400, null],
    ] as const;

    const tx = db.transaction(() => {
      for (const v of seedVehicles) {
        insertVeh.run(...v);
      }
    });
    tx();
  }

  const reqCount = db.prepare('SELECT COUNT(*) as cnt FROM loan_requests').get() as { cnt: number };
  if (reqCount.cnt === 0) {
    const insertReq = db.prepare(`
      INSERT INTO loan_requests (
        id, employee_name, nip, bidang, vehicle_id, vehicle_name, plate, destination, keperluan,
        start_datetime, end_datetime, schedule_label, date_label,
        submission_mode, surat_nomor, surat_file, surat_stored_name, surat_mime_type,
        status, admin_note, rejection_reason, cancellation_reason, cancelled_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'form_online', '-', '-', NULL, NULL, ?, ?, ?, NULL, NULL, ?)
    `);

    const nowIso = new Date().toISOString();
    const seedRequests = [
      ['REQ-2026-084', 'Budi Santoso, S.Pd.I', '199004122015031002', 'Bidang Pendidikan Madrasah', 'veh-2', 'Toyota Innova Reborn', 'H 1046 XA', 'Kankemenag Kab. Magelang', 'Monitoring pelaksanaan ANBK dan evaluasi sarana digital madrasah.', isoOffset(1440 * 8), isoOffset(1440 * 8 + 540), 'H+8, 07:30 – 16:30 WIB', '8 hari lagi', 'menunggu', null, null],
      ['REQ-2026-083', 'Dra. Siti Aminah, M.Ag', '197806142005012004', 'Bidang Urusan Agama Islam', 'veh-4', 'Mitsubishi Xpander', 'H 1102 XB', 'Kankemenag Kota Surakarta', 'Rapat koordinasi layanan kepenghuluan dan KUA.', isoOffset(1440 * 9), isoOffset(1440 * 9 + 540), 'H+9, 08:00 – 17:00 WIB', '9 hari lagi', 'menunggu', null, null],
      ['REQ-2026-082', 'H. Ahmad Fauzi, S.H.I', '198411032009121003', 'Bidang Penyelenggaraan Haji & Umrah', 'veh-6', 'Toyota HiAce Commuter', 'H 7012 XC', 'Asrama Haji Donohudan Boyolali', 'Rapat persiapan teknis keberangkatan kloter haji.', isoOffset(1440 * 10), isoOffset(1440 * 11), 'H+10 – H+11 (2 Hari)', '10 hari lagi', 'menunggu', null, null],
      ['REQ-2026-080', 'Drs. Hendra Wijaya', '197503192000031001', 'Subbag Umum & BMN', 'veh-5', 'Mitsubishi Xpander', 'H 1458 XB', 'Kankemenag Kota Semarang', 'Koordinasi penataan administrasi umum dan aset BMN.', isoOffset(1440 * 12), isoOffset(1440 * 12 + 300), 'H+12, 09:00 – 14:00 WIB', '12 hari lagi', 'menunggu', null, null],
      ['REQ-2026-081', 'Rina Kartika, S.Kom', '199208172019032011', 'Subbag Umum & BMN', 'veh-3', 'Toyota Innova Zenix', 'H 1024 XA', 'Diskominfo Prov. Jateng', 'Rapat koordinasi evaluasi SPBE.', isoOffset(-15), isoOffset(300), 'Hari ini, Aktif s.d. +5 Jam', '21 Des 2026', 'disetujui', 'Booking aktif hari ini — siap di-scan KELUAR (KMG-6E2A9B17).', null],
      ['REQ-2026-079', 'Budi Santoso, S.Pd.I', '199004122015031002', 'Bidang Pendidikan Madrasah', 'veh-1', 'Toyota Innova Reborn', 'H 1045 XA', 'MAN 1 Kota Semarang', 'Koordinasi kurikulum dan pendampingan asesmen.', isoOffset(-90), isoOffset(240), 'Hari ini, Sedang Berlangsung', '21 Des 2026', 'disetujui', 'Unit sedang keluar — siap di-scan KEMBALI (KMG-9F4A2C81).', null],
      ['REQ-2026-078', 'Nur Hidayati, S.E', '198902112014032005', 'Subbag Keuangan & BMN', 'veh-7', 'Toyota HiAce Commuter', 'H 1208 XC', 'Kankemenag Kab. Kendal', 'Kunjungan kerja monitoring keuangan daerah.', isoOffset(-2880), isoOffset(-2400), '18 Des 2026, 08:00 – 15:00 WIB', '18 Des 2026', 'ditolak', 'Unit sedang dalam jadwal servis berkala 65.000 km.', 'Unit sedang dalam jadwal servis berkala 65.000 km.'],
    ] as const;

    const tx = db.transaction(() => {
      for (const r of seedRequests) {
        insertReq.run(...r, nowIso);
      }
    });
    tx();
  }

  const logCount = db.prepare('SELECT COUNT(*) as cnt FROM gate_logs').get() as { cnt: number };
  if (logCount.cnt === 0) {
    const insertLog = db.prepare(`
      INSERT INTO gate_logs (
        id, vehicle_id, loan_request_id, scanned_at, time_short, time_full,
        vehicle_name, plate, borrower, officer, scanner_device,
        direction, outcome, odometer, fuel_level, qr_token, note
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seedLogs = [
      ['log-1', 'veh-1', 'REQ-2026-079', isoOffset(-20), '08:14 WIB', '21 Des 2026, 08:15 WIB', 'Toyota Innova Reborn', 'H 1045 XA', 'Budi Santoso, S.Pd.I', 'Satpam: Ahmad (Pos Utama)', 'Pos Gerbang Utama (Scanner #01)', 'keluar', 'VALID_KELUAR', '42.180 km', 'Penuh (4/4)', 'KMG-9F4A2C81', 'Check-out tervalidasi sesuai #REQ-2026-079'],
      ['log-2', 'veh-9', null, isoOffset(-45), '07:52 WIB', '21 Des 2026, 07:52 WIB', 'Toyota Avanza Veloz', 'H 1189 XD', 'Rina Kartika, S.Kom', 'Satpam: Ahmad (Pos Utama)', 'Pos Gerbang Utama (Scanner #01)', 'masuk', 'VALID_KEMBALI', '31.020 km', '3/4 Tangki', 'KMG-1D4A6C98', 'Unit kembali dalam kondisi baik'],
      ['log-3', 'veh-6', null, isoOffset(-65), '07:30 WIB', '21 Des 2026, 07:30 WIB', 'Toyota HiAce Commuter', 'H 7012 XC', 'H. Ahmad Fauzi, S.H.I', 'Satpam: Slamet (Pos Timur)', 'Pos Gerbang Timur (Scanner #02)', 'keluar', 'VALID_KELUAR', '53.410 km', 'Penuh (4/4)', 'KMG-4F8B2E31', 'Dinas luar kota Asrama Haji'],
      ['log-4', 'veh-5', null, isoOffset(-95), '06:45 WIB', '21 Des 2026, 06:45 WIB', 'Mitsubishi Xpander', 'H 1458 XB', 'Drs. Hendra Wijaya', 'Satpam: Slamet (Pos Timur)', 'Pos Gerbang Timur (Scanner #02)', 'masuk', 'VALID_KEMBALI', '27.890 km', '3/4 Tangki', 'KMG-8A1C4D65', 'Pengembalian pagi'],
      ['log-5', 'veh-2', null, isoOffset(-1440), 'Kemarin, 16:40', '20 Des 2026, 16:40 WIB', 'Toyota Innova Reborn', 'H 1046 XA', 'Rina Kartika, S.Kom', 'Satpam: Ahmad (Pos Utama)', 'Pos Gerbang Utama (Scanner #01)', 'masuk', 'VALID_KEMBALI', '38.940 km', '3/4 Tangki', 'KMG-3B7E1D04', 'Kembali tepat waktu'],
    ] as const;

    const tx = db.transaction(() => {
      for (const l of seedLogs) {
        insertLog.run(...l);
      }
    });
    tx();
  }

  const bastCount = db.prepare('SELECT COUNT(*) as cnt FROM bast_docs').get() as { cnt: number };
  if (bastCount.cnt === 0) {
    const insertBast = db.prepare(`
      INSERT INTO bast_docs (
        id, nomor, tanggal, period_key, borrower, nip,
        vehicle_id, vehicle_name, plate, odometer, status, cancellation_reason, cancelled_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)
    `);
    const seedBast = [
      ['bast-1', 'BAST/BMN/XII/2026/041', '21 Desember 2026', 'des', 'Budi Santoso, S.Pd.I', '19900412 201503 1 002', 'veh-1', 'Toyota Innova Reborn', 'H 1045 XA', '42.180 km', 'lengkap'],
      ['bast-2', 'BAST/BMN/XII/2026/040', '20 Desember 2026', 'des', 'Rina Kartika, S.Kom', '19920817 201903 2 011', 'veh-2', 'Toyota Innova Reborn', 'H 1046 XA', '38.940 km', 'lengkap'],
      ['bast-3', 'BAST/BMN/XII/2026/039', '19 Desember 2026', 'des', 'Dra. Siti Aminah, M.Ag', '19780614 200501 2 004', 'veh-4', 'Mitsubishi Xpander', 'H 1102 XB', '19.420 km', 'menunggu_kembali'],
      ['bast-4', 'BAST/BMN/XII/2026/038', '15 Desember 2026', 'des', 'H. Ahmad Fauzi, S.H.I', '19841103 200912 1 003', 'veh-7', 'Toyota HiAce Commuter', 'H 1208 XC', '64.810 km', 'lengkap'],
      ['bast-5', 'BAST/BMN/XI/2026/032', '27 November 2026', 'nov', 'Drs. Hendra Wijaya', '19750319 200003 1 001', 'veh-5', 'Mitsubishi Xpander', 'H 1458 XB', '27.420 km', 'lengkap'],
      ['bast-6', 'BAST/BMN/XI/2026/031', '19 November 2026', 'nov', 'Budi Santoso, S.Pd.I', '19900412 201503 1 002', 'veh-3', 'Toyota Innova Zenix', 'H 1024 XA', '13.890 km', 'lengkap'],
    ] as const;

    const tx = db.transaction(() => {
      for (const b of seedBast) {
        insertBast.run(...b);
      }
    });
    tx();
  }
}

/**
 * Ensures the primary Admin account exists when ADMIN_DEFAULT_PASSWORD is provided
 * via environment variables, and backfills missing usernames/password hashes on
 * existing rows after migration.
 */
function ensureDefaultAdminAccount() {
  const configuredAdminPwd = (process.env.ADMIN_DEFAULT_PASSWORD || '').trim();
  const configuredPegawaiPwd = (process.env.PEGAWAI_DEFAULT_PASSWORD || '').trim();

  const existingAdminRole = db
    .prepare("SELECT id FROM employees WHERE role IN ('admin', 'admin_bmn') LIMIT 1")
    .get() as { id: string } | undefined;

  if (existingAdminRole && !configuredAdminPwd) {
    // Akun admin baru sudah ada — jangan membuat akun default lama
    return;
  }

  const defaultAdminHash = configuredAdminPwd ? hashPassword(configuredAdminPwd) : null;
  const defaultPegawaiHash = configuredPegawaiPwd ? hashPassword(configuredPegawaiPwd) : null;

  const existingAdmin = db
    .prepare("SELECT id, password_hash FROM employees WHERE lower(username) = 'admin'")
    .get() as { id: string; password_hash: string | null } | undefined;

  if (!existingAdmin && !existingAdminRole) {
    if (!defaultAdminHash) {
      console.warn(
        '[SIPKD] MODE PRODUKSI: Akun admin awal belum dibuat karena ADMIN_DEFAULT_PASSWORD belum diatur.'
      );
    } else {
      const findByIdOrNip = db.prepare('SELECT id FROM employees WHERE id = ? OR nip = ?');
      let id = 'emp-admin-root';
      let nip = '198501012010011001';
      let idx = 1;
      while (findByIdOrNip.get(id, nip)) {
        idx += 1;
        id = `emp-admin-root-${idx}`;
        nip = `1985010120100110${String(idx).padStart(2, '0')}`;
      }

      db.prepare(`
        INSERT INTO employees (
          id, name, nip, username, password_hash, email,
          unit, unit_key, jabatan, phone, role, active, total_loans, created_at
        ) VALUES (?, ?, ?, 'admin', ?, 'admin.bmn@kemenag-jateng.go.id', 'Subbag Umum & BMN', 'umum', 'Pengelola Operasional (Admin)', '0811-2700-1945', 'admin', 1, 0, ?)
      `).run(id, 'Admin Bagian Umum', nip, defaultAdminHash, new Date().toISOString());
    }
  } else if (existingAdmin && !existingAdmin.password_hash && defaultAdminHash) {
    db.prepare('UPDATE employees SET password_hash = ? WHERE id = ?').run(
      defaultAdminHash,
      existingAdmin.id
    );
  }

  // Backfill username & password_hash for any migrated rows
  const missingCreds = db
    .prepare('SELECT id, nip, email, role, username, password_hash FROM employees WHERE username IS NULL OR password_hash IS NULL')
    .all() as {
    id: string;
    nip: string;
    email: string | null;
    role: string;
    username: string | null;
    password_hash: string | null;
  }[];

  const checkUsername = db.prepare('SELECT id FROM employees WHERE lower(username) = lower(?) AND id != ?');
  const updateCreds = db.prepare('UPDATE employees SET username = ?, password_hash = ? WHERE id = ?');

  for (const row of missingCreds) {
    let uname = row.username;
    if (!uname) {
      const base = (row.email ? row.email.split('@')[0] : row.nip)
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, '');
      uname = base || row.nip;
      let suffix = 1;
      while (checkUsername.get(uname, row.id)) {
        suffix += 1;
        uname = `${base}${suffix}`;
      }
    }
    const pwdHash =
      row.password_hash ||
      (row.role === 'admin' || row.role === 'admin_bmn' || row.role === 'super_admin'
        ? defaultAdminHash
        : defaultPegawaiHash);
    if (pwdHash || !row.username) {
      updateCreds.run(uname, pwdHash, row.id);
    }
  }
}

/**
 * Ensures initial Super Admin and individual Satpam accounts exist on upgraded databases.
 * Never overwrites existing user passwords or deactivated accounts.
 */
function ensureDefaultRoleAccounts() {
  const nowIso = new Date().toISOString();
  const findByIdOrNipOrUser = db.prepare(
    'SELECT id FROM employees WHERE id = ? OR nip = ? OR lower(username) = lower(?)'
  );
  const insertAccount = db.prepare(`
    INSERT INTO employees (
      id, name, nip, username, password_hash, email,
      unit, unit_key, jabatan, phone, role, active, total_loans, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?)
  `);

  const superAdminExists = db
    .prepare("SELECT id FROM employees WHERE role = 'super_admin' LIMIT 1")
    .get() as { id: string } | undefined;

  if (!superAdminExists) {
    const superAdminPassword = (process.env.SUPER_ADMIN_DEFAULT_PASSWORD || '').trim();
    if (!superAdminPassword) {
      console.warn(
        '[SIPKD] Tidak ada akun super_admin di database dan SUPER_ADMIN_DEFAULT_PASSWORD belum diatur. Atur SUPER_ADMIN_DEFAULT_PASSWORD di environment untuk inisialisasi awal.'
      );
    } else {
      const superHash = hashPassword(superAdminPassword);
      let id = 'emp-super-admin';
      let nip = '197805122005011002';
      let uname = 'superadmin';
      let idx = 1;
      while (findByIdOrNipOrUser.get(id, nip, uname)) {
        idx += 1;
        id = `emp-super-admin-${idx}`;
        nip = `1978051220050110${String(idx).padStart(2, '0')}`;
        uname = `superadmin${idx}`;
      }
      insertAccount.run(
        id,
        'Drs. H. Ahmad Fauzi, M.Si.',
        nip,
        uname,
        superHash,
        `${uname}@kemenag-jateng.go.id`,
        'Bagian Tata Usaha',
        'umum',
        'Super Admin SIPKD',
        '0811-2700-1001',
        'super_admin',
        nowIso
      );
    }
  }

  const satpamExists = db
    .prepare("SELECT id FROM employees WHERE role = 'satpam' LIMIT 1")
    .get() as { id: string } | undefined;

  if (!satpamExists) {
    const configuredSatpamPwd = (process.env.SATPAM_DEFAULT_PASSWORD || '').trim();
    if (!configuredSatpamPwd) {
      return;
    }
    const satpamHash = hashPassword(configuredSatpamPwd);
    const defaults = [
      {
        id: 'emp-satpam-1',
        name: 'Agus Setiawan',
        nip: 'SEC-2024-001',
        username: 'agus.satpam',
        email: 'agus.satpam@kemenag-jateng.go.id',
        unit: 'Pos Gerbang Utama',
        jabatan: 'Petugas Keamanan',
        phone: '0812-3300-4401',
      },
      {
        id: 'emp-satpam-2',
        name: 'Slamet Riyadi',
        nip: 'SEC-2024-002',
        username: 'slamet.satpam',
        email: 'slamet.satpam@kemenag-jateng.go.id',
        unit: 'Pos Gerbang Timur',
        jabatan: 'Petugas Keamanan',
        phone: '0812-3300-4402',
      },
    ];
    for (const s of defaults) {
      if (!findByIdOrNipOrUser.get(s.id, s.nip, s.username)) {
        insertAccount.run(
          s.id,
          s.name,
          s.nip,
          s.username,
          satpamHash,
          s.email,
          s.unit,
          'keamanan',
          s.jabatan,
          s.phone,
          'satpam',
          nowIso
        );
      }
    }
  }
}
