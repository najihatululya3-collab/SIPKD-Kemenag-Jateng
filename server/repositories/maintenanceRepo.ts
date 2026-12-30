import crypto from 'crypto';
import { db } from '../db.ts';
import type { MaintenanceRecord, MaintenanceStatus } from '../../src/types.ts';

interface MaintenanceRow {
  id: string;
  vehicle_id: string;
  vehicle_name: string;
  plate: string;
  jenis: string;
  bengkel: string;
  start_date: string;
  end_date: string;
  biaya_estimasi: string | null;
  status: MaintenanceStatus;
  note: string | null;
  created_by_id: string | null;
  created_by_name: string | null;
  created_by_username: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

function mapMaintenance(row: MaintenanceRow): MaintenanceRecord {
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    vehicleName: row.vehicle_name,
    plate: row.plate,
    jenis: row.jenis,
    bengkel: row.bengkel,
    startDate: row.start_date,
    endDate: row.end_date,
    biayaEstimasi: row.biaya_estimasi,
    status: row.status,
    note: row.note,
    createdById: row.created_by_id,
    createdByName: row.created_by_name,
    createdByUsername: row.created_by_username,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at,
  };
}

const JAKARTA_DATE_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function isoToWibDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return JAKARTA_DATE_FMT.format(d);
}

export const maintenanceRepo = {
  findAll(): MaintenanceRecord[] {
    const rows = db
      .prepare(
        `SELECT * FROM maintenance_records
         ORDER BY
           CASE status WHEN 'berlangsung' THEN 0 WHEN 'terjadwal' THEN 1 ELSE 2 END,
           start_date DESC,
           created_at DESC`
      )
      .all() as MaintenanceRow[];
    return rows.map(mapMaintenance);
  },

  findById(id: string): MaintenanceRecord | null {
    const row = db
      .prepare('SELECT * FROM maintenance_records WHERE id = ?')
      .get(id) as MaintenanceRow | undefined;
    return row ? mapMaintenance(row) : null;
  },

  findActiveByVehicleId(vehicleId: string): MaintenanceRecord[] {
    const rows = db
      .prepare(
        "SELECT * FROM maintenance_records WHERE vehicle_id = ? AND status = 'berlangsung' ORDER BY start_date ASC"
      )
      .all(vehicleId) as MaintenanceRow[];
    return rows.map(mapMaintenance);
  },

  countByVehicleId(vehicleId: string): number {
    const row = db
      .prepare('SELECT COUNT(*) as cnt FROM maintenance_records WHERE vehicle_id = ?')
      .get(vehicleId) as { cnt: number };
    return Number(row.cnt || 0);
  },

  /**
   * Checks whether any active/scheduled maintenance record overlaps [startDatetime, endDatetime]
   * for the specified vehicle. Dates in maintenance_records are WIB calendar days (YYYY-MM-DD).
   */
  findOverlappingForLoan(
    vehicleId: string,
    startDatetime: string,
    endDatetime: string
  ): MaintenanceRecord | null {
    const loanStartDay = isoToWibDate(startDatetime);
    const loanEndDay = isoToWibDate(endDatetime);
    const row = db
      .prepare(
        `SELECT * FROM maintenance_records
         WHERE vehicle_id = ?
           AND status IN ('terjadwal', 'berlangsung')
           AND start_date <= ?
           AND end_date >= ?
         ORDER BY start_date ASC
         LIMIT 1`
      )
      .get(vehicleId, loanEndDay, loanStartDay) as MaintenanceRow | undefined;
    return row ? mapMaintenance(row) : null;
  },

  /**
   * Returns upcoming/active maintenance slots grouped by vehicleId for Pegawai catalog.
   */
  findUpcomingSlotsByVehicle(): Record<string, { startDatetime: string; endDatetime: string; scheduleLabel: string; type: 'maintenance' }[]> {
    const todayWib = JAKARTA_DATE_FMT.format(new Date());
    const rows = db
      .prepare(
        `SELECT vehicle_id, start_date, end_date, jenis
         FROM maintenance_records
         WHERE status IN ('terjadwal', 'berlangsung')
           AND end_date >= ?
         ORDER BY start_date ASC`
      )
      .all(todayWib) as {
      vehicle_id: string;
      start_date: string;
      end_date: string;
      jenis: string;
    }[];

    const grouped: Record<string, { startDatetime: string; endDatetime: string; scheduleLabel: string; type: 'maintenance' }[]> = {};
    for (const r of rows) {
      if (!grouped[r.vehicle_id]) grouped[r.vehicle_id] = [];
      grouped[r.vehicle_id].push({
        startDatetime: `${r.start_date}T00:00:00+07:00`,
        endDatetime: `${r.end_date}T23:59:59+07:00`,
        scheduleLabel: `Perawatan (${r.start_date} s.d. ${r.end_date})`,
        type: 'maintenance',
      });
    }
    return grouped;
  },

  nextId(): string {
    const row = db
      .prepare('SELECT COUNT(*) as cnt FROM maintenance_records')
      .get() as { cnt: number };
    const seq = row.cnt + 1;
    return `MNT-${new Date().getFullYear()}-${String(seq).padStart(3, '0')}-${crypto
      .randomBytes(1)
      .toString('hex')
      .toUpperCase()}`;
  },

  create(input: {
    vehicleId: string;
    vehicleName: string;
    plate: string;
    jenis: string;
    bengkel?: string | null;
    startDate: string;
    endDate: string;
    biayaEstimasi?: string | null;
    status: MaintenanceStatus;
    note?: string | null;
    createdById: string;
    createdByName: string;
    createdByUsername: string;
  }): MaintenanceRecord {
    const id = this.nextId();
    const nowIso = new Date().toISOString();
    const completedAt = input.status === 'selesai' ? nowIso : null;

    db.prepare(`
      INSERT INTO maintenance_records (
        id, vehicle_id, vehicle_name, plate, jenis, bengkel,
        start_date, end_date, biaya_estimasi, status, note,
        created_by_id, created_by_name, created_by_username,
        created_at, updated_at, completed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      input.vehicleId,
      input.vehicleName,
      input.plate,
      input.jenis,
      input.bengkel?.trim() || '-',
      input.startDate,
      input.endDate,
      input.biayaEstimasi?.trim() || null,
      input.status,
      input.note?.trim() || null,
      input.createdById,
      input.createdByName,
      input.createdByUsername,
      nowIso,
      nowIso,
      completedAt
    );

    return this.findById(id)!;
  },

  update(
    id: string,
    patch: Partial<{
      jenis: string;
      bengkel: string;
      startDate: string;
      endDate: string;
      biayaEstimasi: string | null;
      status: MaintenanceStatus;
      note: string | null;
    }>
  ): MaintenanceRecord | null {
    const existing = this.findById(id);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    const nextStatus = patch.status ?? existing.status;
    const completedAt =
      nextStatus === 'selesai'
        ? existing.completedAt || nowIso
        : null;

    db.prepare(`
      UPDATE maintenance_records
      SET jenis = ?,
          bengkel = ?,
          start_date = ?,
          end_date = ?,
          biaya_estimasi = ?,
          status = ?,
          note = ?,
          updated_at = ?,
          completed_at = ?
      WHERE id = ?
    `).run(
      patch.jenis ?? existing.jenis,
      patch.bengkel ?? existing.bengkel,
      patch.startDate ?? existing.startDate,
      patch.endDate ?? existing.endDate,
      patch.biayaEstimasi !== undefined ? patch.biayaEstimasi : existing.biayaEstimasi ?? null,
      nextStatus,
      patch.note !== undefined ? patch.note : existing.note ?? null,
      nowIso,
      completedAt,
      id
    );

    return this.findById(id);
  },

  /**
   * Synchronizes the actual operational status of a vehicle from DB records:
   * - If active usage transaction exists -> 'dipinjam'
   * - Else if any ongoing ('berlangsung') maintenance record exists -> 'perawatan'
   * - Else -> 'tersedia'
   */
  recomputeVehicleStatus(vehicleId: string): 'tersedia' | 'dipinjam' | 'perawatan' {
    const activeTx = db
      .prepare(
        "SELECT id FROM usage_transactions WHERE vehicle_id = ? AND status = 'berlangsung' LIMIT 1"
      )
      .get(vehicleId) as { id: string } | undefined;

    if (activeTx) {
      db.prepare("UPDATE vehicles SET status = 'dipinjam' WHERE id = ?").run(vehicleId);
      return 'dipinjam';
    }

    const activeMaint = db
      .prepare(
        "SELECT id, jenis FROM maintenance_records WHERE vehicle_id = ? AND status = 'berlangsung' LIMIT 1"
      )
      .get(vehicleId) as { id: string; jenis: string } | undefined;

    if (activeMaint) {
      db.prepare("UPDATE vehicles SET status = 'perawatan', note = ? WHERE id = ?").run(
        activeMaint.jenis,
        vehicleId
      );
      return 'perawatan';
    }

    db.prepare("UPDATE vehicles SET status = 'tersedia', note = NULL WHERE id = ?").run(vehicleId);
    return 'tersedia';
  },
};
