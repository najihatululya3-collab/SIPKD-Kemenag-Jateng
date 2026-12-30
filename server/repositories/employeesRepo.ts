import crypto from 'crypto';
import { db } from '../db.ts';
import {
  normalizeRole,
  type AccountStatus,
  type Employee,
  type EmployeeRole,
  type RegistrationSource,
} from '../../src/types.ts';

export interface EmployeeWithSecret extends Employee {
  passwordHash: string | null;
}

type EmployeeUnitKey = Employee['unitKey'];

interface EmployeeRow {
  id: string;
  name: string;
  nip: string;
  username: string | null;
  password_hash: string | null;
  email: string | null;
  unit: string;
  unit_key: EmployeeUnitKey;
  jabatan: string;
  phone: string;
  role: EmployeeRole;
  active: number;
  account_status?: string | null;
  registration_source?: string | null;
  rejection_reason?: string | null;
  verified_by_id?: string | null;
  verified_by_name?: string | null;
  verified_by_username?: string | null;
  verified_at?: string | null;
  total_loans: number;
  created_at?: string | null;
}

function normalizeAccountStatus(raw: string | null | undefined, activeVal: number): AccountStatus {
  if (raw === 'menunggu_verifikasi' || raw === 'aktif' || raw === 'ditolak' || raw === 'nonaktif') {
    return raw;
  }
  return activeVal === 1 ? 'aktif' : 'nonaktif';
}

function normalizeRegSource(raw: string | null | undefined): RegistrationSource {
  if (raw === 'self_register' || raw === 'admin_created' || raw === 'system_seed') {
    return raw;
  }
  return 'admin_created';
}

function mapEmployee(row: EmployeeRow): Employee {
  const activeNum = Number(row.active ?? 1);
  return {
    id: row.id,
    name: row.name,
    nip: row.nip,
    username: row.username,
    email: row.email,
    unit: row.unit,
    unitKey: row.unit_key,
    jabatan: row.jabatan,
    phone: row.phone,
    role: normalizeRole(row.role),
    active: activeNum === 1,
    accountStatus: normalizeAccountStatus(row.account_status, activeNum),
    registrationSource: normalizeRegSource(row.registration_source),
    rejectionReason: row.rejection_reason ?? null,
    verifiedById: row.verified_by_id ?? null,
    verifiedByName: row.verified_by_name ?? null,
    verifiedByUsername: row.verified_by_username ?? null,
    verifiedAt: row.verified_at ?? null,
    totalLoans: row.total_loans,
    createdAt: row.created_at ?? null,
  };
}

function mapEmployeeWithSecret(row: EmployeeRow): EmployeeWithSecret {
  return {
    ...mapEmployee(row),
    passwordHash: row.password_hash,
  };
}

export const employeesRepo = {
  findAll(): Employee[] {
    const rows = db.prepare('SELECT * FROM employees ORDER BY rowid DESC').all() as EmployeeRow[];
    return rows.map(mapEmployee);
  },

  findFiltered(filters: {
    search?: string;
    role?: EmployeeRole;
    active?: boolean;
    accountStatus?: AccountStatus;
  }): Employee[] {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filters.role) {
      const norm = normalizeRole(filters.role);
      if (norm === 'admin') {
        conditions.push("role IN ('admin', 'admin_bmn')");
      } else {
        conditions.push('role = ?');
        params.push(norm);
      }
    }

    if (typeof filters.active === 'boolean') {
      conditions.push('active = ?');
      params.push(filters.active ? 1 : 0);
    }

    if (filters.accountStatus) {
      conditions.push('account_status = ?');
      params.push(filters.accountStatus);
    }

    if (filters.search && filters.search.trim()) {
      const q = `%${filters.search.trim()}%`;
      conditions.push(
        '(lower(name) LIKE lower(?) OR lower(nip) LIKE lower(?) OR lower(COALESCE(username, \'\')) LIKE lower(?) OR lower(COALESCE(email, \'\')) LIKE lower(?) OR lower(id) LIKE lower(?))'
      );
      params.push(q, q, q, q, q);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(`SELECT * FROM employees ${where} ORDER BY rowid DESC`)
      .all(...params) as EmployeeRow[];
    return rows.map(mapEmployee);
  },

  findRegistrations(view: 'pending' | 'history' | 'all' = 'all'): Employee[] {
    if (view === 'pending') {
      const rows = db
        .prepare(
          "SELECT * FROM employees WHERE account_status = 'menunggu_verifikasi' ORDER BY created_at DESC, rowid DESC"
        )
        .all() as EmployeeRow[];
      return rows.map(mapEmployee);
    }
    if (view === 'history') {
      const rows = db
        .prepare(`
          SELECT * FROM employees
          WHERE (registration_source = 'self_register' AND account_status IN ('aktif', 'ditolak', 'nonaktif'))
             OR (verified_at IS NOT NULL AND account_status != 'menunggu_verifikasi')
          ORDER BY COALESCE(verified_at, created_at) DESC, rowid DESC
        `)
        .all() as EmployeeRow[];
      return rows.map(mapEmployee);
    }
    const rows = db
      .prepare(
        "SELECT * FROM employees WHERE registration_source = 'self_register' OR account_status IN ('menunggu_verifikasi', 'ditolak') ORDER BY created_at DESC, rowid DESC"
      )
      .all() as EmployeeRow[];
    return rows.map(mapEmployee);
  },

  countPendingRegistrations(): number {
    const row = db
      .prepare("SELECT COUNT(*) as cnt FROM employees WHERE account_status = 'menunggu_verifikasi'")
      .get() as { cnt: number };
    return Number(row.cnt || 0);
  },

  countActiveSuperAdmins(): number {
    const row = db
      .prepare(
        "SELECT COUNT(*) as cnt FROM employees WHERE role = 'super_admin' AND active = 1 AND account_status = 'aktif'"
      )
      .get() as { cnt: number };
    return Number(row.cnt || 0);
  },

  findById(id: string): Employee | null {
    const row = db.prepare('SELECT * FROM employees WHERE id = ?').get(id) as EmployeeRow | undefined;
    return row ? mapEmployee(row) : null;
  },

  findByNipCompact(nip: string): Employee | null {
    const compactNip = nip.replace(/\s+/g, '');
    const row = db
      .prepare("SELECT * FROM employees WHERE replace(nip, ' ', '') = ? LIMIT 1")
      .get(compactNip) as EmployeeRow | undefined;
    return row ? mapEmployee(row) : null;
  },

  findByEmailLower(email: string): Employee | null {
    const row = db
      .prepare('SELECT * FROM employees WHERE lower(email) = lower(?) LIMIT 1')
      .get(email.trim()) as EmployeeRow | undefined;
    return row ? mapEmployee(row) : null;
  },

  findByUsernameLower(username: string): Employee | null {
    const row = db
      .prepare('SELECT * FROM employees WHERE lower(username) = lower(?) LIMIT 1')
      .get(username.trim()) as EmployeeRow | undefined;
    return row ? mapEmployee(row) : null;
  },

  findForLogin(identifier: string): EmployeeWithSecret | null {
    const cleaned = identifier.trim();
    const compactNip = cleaned.replace(/\s+/g, '');
    const row = db
      .prepare(
        "SELECT * FROM employees WHERE lower(username) = lower(?) OR replace(nip, ' ', '') = ? OR lower(email) = lower(?) LIMIT 1"
      )
      .get(cleaned, compactNip, cleaned) as EmployeeRow | undefined;
    return row ? mapEmployeeWithSecret(row) : null;
  },

  create(input: {
    name: string;
    nip: string;
    username?: string | null;
    passwordHash?: string | null;
    email?: string | null;
    unit: string;
    unitKey: EmployeeUnitKey;
    jabatan: string;
    phone: string;
    role: EmployeeRole;
    active?: boolean;
    registrationSource?: RegistrationSource;
  }): Employee {
    const id = `emp-${crypto.randomUUID().slice(0, 8)}`;
    const nowIso = new Date().toISOString();
    const normalizedUsername = input.username ? input.username.trim().toLowerCase() : input.nip;
    const isActive = input.active === false ? 0 : 1;
    const accountStatus: AccountStatus = isActive === 1 ? 'aktif' : 'nonaktif';
    const regSource: RegistrationSource = input.registrationSource ?? 'admin_created';

    db.prepare(`
      INSERT INTO employees (
        id, name, nip, username, password_hash, email,
        unit, unit_key, jabatan, phone, role, active,
        account_status, registration_source, total_loans, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(
      id,
      input.name,
      input.nip,
      normalizedUsername,
      input.passwordHash ?? null,
      input.email ? input.email.trim().toLowerCase() : null,
      input.unit,
      input.unitKey,
      input.jabatan,
      input.phone,
      normalizeRole(input.role),
      isActive,
      accountStatus,
      regSource,
      nowIso
    );
    return this.findById(id)!;
  },

  /**
   * Public self-registration strictly creates a pending Pegawai account.
   * Role is hardcoded to 'pegawai', active is 0, account_status is 'menunggu_verifikasi'.
   */
  createPendingPegawai(input: {
    name: string;
    nip: string;
    username: string;
    passwordHash: string;
    email: string;
    unit: string;
    unitKey: EmployeeUnitKey;
    phone: string;
  }): Employee {
    const id = `emp-${crypto.randomUUID().slice(0, 8)}`;
    const nowIso = new Date().toISOString();

    db.prepare(`
      INSERT INTO employees (
        id, name, nip, username, password_hash, email,
        unit, unit_key, jabatan, phone, role, active,
        account_status, registration_source, rejection_reason,
        verified_by_id, verified_by_name, verified_by_username, verified_at,
        total_loans, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pegawai', ?, 'pegawai', 0, 'menunggu_verifikasi', 'self_register', NULL, NULL, NULL, NULL, NULL, 0, ?)
    `).run(
      id,
      input.name,
      input.nip,
      input.username.trim().toLowerCase(),
      input.passwordHash,
      input.email.trim().toLowerCase(),
      input.unit,
      input.unitKey,
      input.phone,
      nowIso
    );
    return this.findById(id)!;
  },

  approveRegistration(
    id: string,
    verifier: { id: string; name: string; username: string }
  ): Employee | null {
    const nowIso = new Date().toISOString();
    const result = db
      .prepare(`
        UPDATE employees
        SET role = 'pegawai',
            active = 1,
            account_status = 'aktif',
            rejection_reason = NULL,
            verified_by_id = ?,
            verified_by_name = ?,
            verified_by_username = ?,
            verified_at = ?
        WHERE id = ? AND account_status = 'menunggu_verifikasi'
      `)
      .run(verifier.id, verifier.name, verifier.username, nowIso, id);
    if (result.changes === 0) return null;
    return this.findById(id);
  },

  rejectRegistration(
    id: string,
    reason: string,
    verifier: { id: string; name: string; username: string }
  ): Employee | null {
    const nowIso = new Date().toISOString();
    const result = db
      .prepare(`
        UPDATE employees
        SET active = 0,
            account_status = 'ditolak',
            rejection_reason = ?,
            verified_by_id = ?,
            verified_by_name = ?,
            verified_by_username = ?,
            verified_at = ?
        WHERE id = ? AND account_status = 'menunggu_verifikasi'
      `)
      .run(reason, verifier.id, verifier.name, verifier.username, nowIso, id);
    if (result.changes === 0) return null;
    return this.findById(id);
  },

  update(
    id: string,
    patch: Partial<{
      name: string;
      nip: string;
      username: string | null;
      passwordHash: string | null;
      email: string | null;
      unit: string;
      unitKey: EmployeeUnitKey;
      jabatan: string;
      phone: string;
      role: EmployeeRole;
      active: boolean;
      accountStatus: AccountStatus;
    }>
  ): Employee | null {
    const existingRow = db.prepare('SELECT * FROM employees WHERE id = ?').get(id) as
      | EmployeeRow
      | undefined;
    if (!existingRow) return null;

    const nextUsername =
      patch.username !== undefined
        ? patch.username
          ? patch.username.trim().toLowerCase()
          : null
        : existingRow.username;
    const nextPasswordHash =
      patch.passwordHash !== undefined ? patch.passwordHash : existingRow.password_hash;
    const nextActive =
      patch.active !== undefined ? (patch.active ? 1 : 0) : Number(existingRow.active ?? 1);
    const nextRole =
      patch.role !== undefined ? normalizeRole(patch.role) : normalizeRole(existingRow.role);
    const existingStatus = normalizeAccountStatus(existingRow.account_status, Number(existingRow.active ?? 1));
    const nextAccountStatus: AccountStatus =
      patch.accountStatus !== undefined
        ? patch.accountStatus
        : patch.active !== undefined
        ? patch.active
          ? 'aktif'
          : 'nonaktif'
        : existingStatus;

    db.prepare(`
      UPDATE employees
      SET name = ?, nip = ?, username = ?, password_hash = ?, email = ?,
          unit = ?, unit_key = ?, jabatan = ?, phone = ?, role = ?, active = ?, account_status = ?
      WHERE id = ?
    `).run(
      patch.name ?? existingRow.name,
      patch.nip ?? existingRow.nip,
      nextUsername,
      nextPasswordHash,
      patch.email !== undefined
        ? patch.email
          ? patch.email.trim().toLowerCase()
          : null
        : existingRow.email,
      patch.unit ?? existingRow.unit,
      patch.unitKey ?? existingRow.unit_key,
      patch.jabatan ?? existingRow.jabatan,
      patch.phone ?? existingRow.phone,
      nextRole,
      nextActive,
      nextAccountStatus,
      id
    );
    return this.findById(id);
  },

  setActive(id: string, active: boolean): Employee | null {
    const result = db
      .prepare('UPDATE employees SET active = ?, account_status = ? WHERE id = ?')
      .run(active ? 1 : 0, active ? 'aktif' : 'nonaktif', id);
    if (result.changes === 0) return null;
    return this.findById(id);
  },

  updatePasswordHash(id: string, passwordHash: string): boolean {
    const result = db
      .prepare('UPDATE employees SET password_hash = ? WHERE id = ?')
      .run(passwordHash, id);
    return result.changes > 0;
  },

  updatePhone(id: string, phone: string): Employee | null {
    const result = db.prepare('UPDATE employees SET phone = ? WHERE id = ?').run(phone, id);
    if (result.changes === 0) return null;
    return this.findById(id);
  },

  incrementLoanCountByNip(nip: string): void {
    db.prepare('UPDATE employees SET total_loans = total_loans + 1 WHERE nip = ?').run(nip);
  },
};
