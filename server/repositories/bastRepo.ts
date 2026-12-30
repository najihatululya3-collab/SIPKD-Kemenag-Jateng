import crypto from 'crypto';
import { db } from '../db.ts';
import type { BastDocument, BastStatus } from '../../src/types.ts';

interface BastRow {
  id: string;
  employee_id: string | null;
  nomor: string;
  tanggal: string;
  period_key: 'des' | 'nov';
  borrower: string;
  nip: string;
  vehicle_id: string | null;
  vehicle_name: string;
  plate: string;
  odometer: string;
  status: BastStatus;
  cancellation_reason: string | null;
  cancelled_at: string | null;
}

function mapBast(row: BastRow): BastDocument {
  return {
    id: row.id,
    employeeId: row.employee_id,
    nomor: row.nomor,
    tanggal: row.tanggal,
    periodKey: row.period_key,
    borrower: row.borrower,
    nip: row.nip,
    vehicleId: row.vehicle_id,
    vehicleName: row.vehicle_name,
    plate: row.plate,
    odometer: row.odometer,
    status: row.status,
    cancellationReason: row.cancellation_reason,
    cancelledAt: row.cancelled_at,
  };
}

function resolveEmployeeIdByNip(nip: string): string | null {
  const normalized = nip.replace(/\s+/g, '');
  const row = db
    .prepare("SELECT id FROM employees WHERE replace(nip, ' ', '') = ? LIMIT 1")
    .get(normalized) as { id: string } | undefined;
  return row?.id ?? null;
}

/**
 * Audit-safe BAST repository (soft cancel only, never hard-deletes rows).
 */
export const bastRepo = {
  findAll(periodKey?: 'des' | 'nov'): BastDocument[] {
    if (periodKey) {
      const rows = db
        .prepare('SELECT * FROM bast_docs WHERE period_key = ? ORDER BY rowid DESC')
        .all(periodKey) as BastRow[];
      return rows.map(mapBast);
    }
    const rows = db.prepare('SELECT * FROM bast_docs ORDER BY rowid DESC').all() as BastRow[];
    return rows.map(mapBast);
  },

  findByEmployeeId(employeeId: string): BastDocument[] {
    const rows = db
      .prepare('SELECT * FROM bast_docs WHERE employee_id = ? ORDER BY rowid DESC')
      .all(employeeId) as BastRow[];
    return rows.map(mapBast);
  },

  findById(id: string): BastDocument | null {
    const row = db.prepare('SELECT * FROM bast_docs WHERE id = ?').get(id) as BastRow | undefined;
    return row ? mapBast(row) : null;
  },

  nextNomor(periodKey: 'des' | 'nov'): string {
    const countRow = db.prepare('SELECT COUNT(*) as cnt FROM bast_docs').get() as { cnt: number };
    const roman = periodKey === 'des' ? 'XII' : 'XI';
    const seq = 42 + countRow.cnt;
    return `BAST/BMN/${roman}/2026/${String(seq).padStart(3, '0')}`;
  },

  create(input: {
    employeeId?: string | null;
    tanggal: string;
    periodKey: 'des' | 'nov';
    borrower: string;
    nip: string;
    vehicleId: string | null;
    vehicleName: string;
    plate: string;
    odometer: string;
    status?: 'lengkap' | 'menunggu_kembali';
  }): BastDocument {
    const id = `bast-${crypto.randomUUID().slice(0, 8)}`;
    const nomor = this.nextNomor(input.periodKey);
    const resolvedEmployeeId = input.employeeId ?? resolveEmployeeIdByNip(input.nip);

    db.prepare(`
      INSERT INTO bast_docs (
        id, employee_id, nomor, tanggal, period_key, borrower, nip,
        vehicle_id, vehicle_name, plate, odometer, status, cancellation_reason, cancelled_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)
    `).run(
      id,
      resolvedEmployeeId,
      nomor,
      input.tanggal,
      input.periodKey,
      input.borrower,
      input.nip,
      input.vehicleId,
      input.vehicleName,
      input.plate,
      input.odometer,
      input.status ?? 'menunggu_kembali'
    );
    return this.findById(id)!;
  },

  updateStatus(id: string, status: 'lengkap' | 'menunggu_kembali'): BastDocument | null {
    const existing = this.findById(id);
    if (!existing || existing.status === 'dibatalkan') return null;
    db.prepare('UPDATE bast_docs SET status = ? WHERE id = ?').run(status, id);
    return this.findById(id);
  },

  cancel(id: string, reason: string): BastDocument | null {
    const existing = this.findById(id);
    if (!existing) return null;
    const cancelledAt = new Date().toISOString();
    db.prepare(`
      UPDATE bast_docs
      SET status = 'dibatalkan', cancellation_reason = ?, cancelled_at = ?
      WHERE id = ?
    `).run(reason, cancelledAt, id);
    return this.findById(id);
  },
};
