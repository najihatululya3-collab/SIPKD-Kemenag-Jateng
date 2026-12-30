import crypto from 'crypto';
import { db } from '../db.ts';
import type {
  OperationalVehicleStatus,
  Vehicle,
  VehicleCategory,
  VehicleStatus,
  VehicleUsageCounts,
} from '../../src/types.ts';

interface VehicleRow {
  id: string;
  vehicle_code: string | null;
  name: string;
  brand: string | null;
  plate: string;
  year: number;
  transmission: 'Matic' | 'Manual';
  seats: number;
  category: VehicleCategory;
  status: VehicleStatus;
  active: number;
  chassis_number: string | null;
  engine_number: string | null;
  qr_token: string;
  last_scan: string;
  last_scan_at: string | null;
  image: string;
  odometer: number;
  note: string | null;
}

interface ApprovedBookingRow {
  id: string;
  vehicle_id: string;
  employee_name: string;
  destination: string;
  start_datetime: string;
  end_datetime: string;
  schedule_label: string;
}

function normalizeOperationalStatus(status: string | undefined | null): OperationalVehicleStatus {
  if (status === 'dipinjam') return 'dipinjam';
  if (status === 'perawatan') return 'perawatan';
  return 'tersedia';
}

function mapVehicle(row: VehicleRow): Vehicle {
  return {
    id: row.id,
    vehicleCode: row.vehicle_code,
    name: row.name,
    brand: row.brand,
    plate: row.plate,
    year: row.year,
    transmission: row.transmission,
    seats: row.seats,
    category: row.category,
    status: normalizeOperationalStatus(row.status),
    active: row.active !== 0,
    chassisNumber: row.chassis_number,
    engineNumber: row.engine_number,
    qrToken: row.qr_token,
    lastScan: row.last_scan,
    lastScanAt: row.last_scan_at,
    image: row.image,
    odometer: row.odometer,
    note: row.note,
  };
}

export function generateQrToken(): string {
  return `KMG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export function generateVehicleCode(): string {
  const rows = db
    .prepare("SELECT vehicle_code FROM vehicles WHERE vehicle_code IS NOT NULL AND vehicle_code LIKE 'KND-%'")
    .all() as { vehicle_code: string }[];

  let maxNum = 0;
  for (const r of rows) {
    const match = r.vehicle_code.match(/^KND-(\d+)$/i);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `KND-${String(maxNum + 1).padStart(3, '0')}`;
}

function getUsageCountsMap(): Map<string, VehicleUsageCounts> {
  const map = new Map<string, VehicleUsageCounts>();
  const ensure = (id: string): VehicleUsageCounts => {
    let entry = map.get(id);
    if (!entry) {
      entry = { activeBookings: 0, totalRequests: 0, gateLogs: 0, bastDocs: 0, maintenanceRecords: 0 };
      map.set(id, entry);
    }
    return entry;
  };

  const reqCounts = db
    .prepare(`
      SELECT
        vehicle_id,
        COUNT(*) AS total,
        SUM(CASE WHEN status IN ('menunggu', 'disetujui') THEN 1 ELSE 0 END) AS active_cnt
      FROM loan_requests
      GROUP BY vehicle_id
    `)
    .all() as { vehicle_id: string; total: number; active_cnt: number }[];
  for (const r of reqCounts) {
    const e = ensure(r.vehicle_id);
    e.totalRequests = r.total;
    e.activeBookings = r.active_cnt;
  }

  const logCounts = db
    .prepare('SELECT vehicle_id, COUNT(*) AS total FROM gate_logs WHERE vehicle_id IS NOT NULL GROUP BY vehicle_id')
    .all() as { vehicle_id: string; total: number }[];
  for (const r of logCounts) {
    ensure(r.vehicle_id).gateLogs = r.total;
  }

  const bastCounts = db
    .prepare('SELECT vehicle_id, COUNT(*) AS total FROM bast_docs WHERE vehicle_id IS NOT NULL GROUP BY vehicle_id')
    .all() as { vehicle_id: string; total: number }[];
  for (const r of bastCounts) {
    ensure(r.vehicle_id).bastDocs = r.total;
  }

  const maintCounts = db
    .prepare('SELECT vehicle_id, COUNT(*) AS total FROM maintenance_records GROUP BY vehicle_id')
    .all() as { vehicle_id: string; total: number }[];
  for (const r of maintCounts) {
    ensure(r.vehicle_id).maintenanceRecords = r.total;
  }

  return map;
}

function enrichVehicles(baseVehicles: Vehicle[]): Vehicle[] {
  if (baseVehicles.length === 0) return [];

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).toISOString();
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).toISOString();
  const graceWindowEnd = new Date(Math.max(new Date(endOfToday).getTime(), now.getTime() + 60 * 60_000)).toISOString();

  const approvedRows = db
    .prepare(`
      SELECT id, vehicle_id, employee_name, destination, start_datetime, end_datetime, schedule_label
      FROM loan_requests
      WHERE status = 'disetujui'
      ORDER BY start_datetime ASC
    `)
    .all() as ApprovedBookingRow[];

  const approvedByVehicle = new Map<string, ApprovedBookingRow[]>();
  for (const row of approvedRows) {
    const list = approvedByVehicle.get(row.vehicle_id) || [];
    list.push(row);
    approvedByVehicle.set(row.vehicle_id, list);
  }

  const usageMap = getUsageCountsMap();

  return baseVehicles.map((v) => {
    const approvedList = approvedByVehicle.get(v.id) || [];
    const todayBooking = approvedList.find(
      (b) => b.start_datetime <= graceWindowEnd && b.end_datetime >= startOfToday
    );
    const activeLoan =
      todayBooking ||
      (v.status === 'dipinjam' ? approvedList[0] : undefined);

    const counts = usageMap.get(v.id) || {
      activeBookings: 0,
      totalRequests: 0,
      gateLogs: 0,
      bastDocs: 0,
      maintenanceRecords: 0,
    };

    const hasHistory =
      v.status === 'dipinjam' ||
      counts.totalRequests > 0 ||
      counts.gateLogs > 0 ||
      counts.bastDocs > 0 ||
      Number(counts.maintenanceRecords || 0) > 0;

    return {
      ...v,
      isBookedToday: Boolean(todayBooking) && v.status === 'tersedia',
      activeBookingsCount: approvedList.length,
      activeBookingLabel: todayBooking
        ? `${todayBooking.employee_name} · ${todayBooking.schedule_label}`
        : null,
      currentBorrower: activeLoan?.employee_name ?? null,
      currentDestination: activeLoan?.destination ?? null,
      currentScheduleLabel: activeLoan?.schedule_label ?? null,
      currentLoanId: activeLoan?.id ?? null,
      hasHistory,
      usageCounts: counts,
    };
  });
}

export const vehiclesRepo = {
  /**
   * Ensures persistent operational status stays strictly (`tersedia`, `dipinjam`, `perawatan`).
   * `Di Booking` is computed dynamically from approved `loan_requests` in `enrichVehicles()`.
   */
  syncTodayBookingStatuses(): void {
    db.prepare("UPDATE vehicles SET status = 'tersedia' WHERE status = 'dibooking_hari_ini'").run();
  },

  findAll(options?: { includeInactive?: boolean }): Vehicle[] {
    this.syncTodayBookingStatuses();
    const includeInactive = options?.includeInactive ?? true;
    const sql = includeInactive
      ? 'SELECT * FROM vehicles ORDER BY vehicle_code ASC, rowid DESC'
      : 'SELECT * FROM vehicles WHERE active = 1 ORDER BY vehicle_code ASC, rowid DESC';
    const rows = db.prepare(sql).all() as VehicleRow[];
    return enrichVehicles(rows.map(mapVehicle));
  },

  findById(id: string): Vehicle | null {
    const row = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id) as VehicleRow | undefined;
    if (!row) return null;
    return enrichVehicles([mapVehicle(row)])[0];
  },

  findByQrToken(qrToken: string): Vehicle | null {
    const row = db
      .prepare('SELECT * FROM vehicles WHERE upper(qr_token) = upper(?)')
      .get(qrToken.trim()) as VehicleRow | undefined;
    if (!row) return null;
    return enrichVehicles([mapVehicle(row)])[0];
  },

  getUsageCounts(id: string): VehicleUsageCounts {
    const reqRow = db
      .prepare(`
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN status IN ('menunggu', 'disetujui') THEN 1 ELSE 0 END) AS active_cnt
        FROM loan_requests
        WHERE vehicle_id = ?
      `)
      .get(id) as { total: number; active_cnt: number | null };

    const logRow = db
      .prepare('SELECT COUNT(*) AS total FROM gate_logs WHERE vehicle_id = ?')
      .get(id) as { total: number };

    const bastRow = db
      .prepare('SELECT COUNT(*) AS total FROM bast_docs WHERE vehicle_id = ?')
      .get(id) as { total: number };

    const maintRow = db
      .prepare('SELECT COUNT(*) AS total FROM maintenance_records WHERE vehicle_id = ?')
      .get(id) as { total: number };

    return {
      activeBookings: Number(reqRow.active_cnt || 0),
      totalRequests: Number(reqRow.total || 0),
      gateLogs: Number(logRow.total || 0),
      bastDocs: Number(bastRow.total || 0),
      maintenanceRecords: Number(maintRow.total || 0),
    };
  },

  create(input: {
    vehicleCode?: string | null;
    name: string;
    brand?: string | null;
    plate: string;
    year: number;
    transmission: 'Matic' | 'Manual';
    seats: number;
    category: VehicleCategory;
    status: VehicleStatus;
    active?: boolean;
    chassisNumber?: string | null;
    engineNumber?: string | null;
    image: string;
    odometer: number;
    note?: string | null;
  }): Vehicle {
    const id = `veh-${crypto.randomUUID().slice(0, 8)}`;
    const qrToken = generateQrToken();
    const vehicleCode = (input.vehicleCode || '').trim().toUpperCase() || generateVehicleCode();
    const brand =
      (input.brand || '').trim() || input.name.trim().split(/\s+/)[0] || '-';
    const status = normalizeOperationalStatus(input.status);
    const activeInt = input.active === false ? 0 : 1;

    db.prepare(`
      INSERT INTO vehicles (
        id, vehicle_code, name, brand, plate, year, transmission, seats, category, status, active,
        chassis_number, engine_number, qr_token, last_scan, last_scan_at, image, odometer, note
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Belum pernah di-scan', NULL, ?, ?, ?)
    `).run(
      id,
      vehicleCode,
      input.name.trim(),
      brand,
      input.plate.trim().toUpperCase(),
      input.year,
      input.transmission,
      input.seats,
      input.category,
      status,
      activeInt,
      input.chassisNumber?.trim() || null,
      input.engineNumber?.trim() || null,
      qrToken,
      input.image,
      input.odometer,
      input.note?.trim() || null
    );
    return this.findById(id)!;
  },

  update(
    id: string,
    patch: Partial<{
      vehicleCode: string | null;
      name: string;
      brand: string | null;
      plate: string;
      year: number;
      transmission: 'Matic' | 'Manual';
      seats: number;
      category: VehicleCategory;
      status: VehicleStatus;
      active: boolean;
      chassisNumber: string | null;
      engineNumber: string | null;
      odometer: number;
      note: string | null;
      image: string | null;
    }>
  ): Vehicle | null {
    const existing = this.findById(id);
    if (!existing) return null;

    const nextCode =
      patch.vehicleCode !== undefined
        ? patch.vehicleCode?.trim().toUpperCase() || existing.vehicleCode || generateVehicleCode()
        : existing.vehicleCode || generateVehicleCode();
    const nextBrand =
      patch.brand !== undefined
        ? patch.brand?.trim() || null
        : existing.brand ?? null;
    const nextName = patch.name !== undefined ? patch.name.trim() : existing.name;
    const nextStatus =
      patch.status !== undefined
        ? normalizeOperationalStatus(patch.status)
        : normalizeOperationalStatus(existing.status);
    const nextActive = patch.active !== undefined ? (patch.active ? 1 : 0) : existing.active === false ? 0 : 1;

    db.prepare(`
  UPDATE vehicles
  SET vehicle_code = ?, name = ?, brand = ?, plate = ?, year = ?, transmission = ?, seats = ?,
      category = ?, status = ?, active = ?, chassis_number = ?, engine_number = ?, odometer = ?, note = ?, image = ?
  WHERE id = ?
`).run(
      nextCode,
      nextName,
      nextBrand,
      (patch.plate ?? existing.plate).trim().toUpperCase(),
      patch.year ?? existing.year,
      patch.transmission ?? existing.transmission,
      patch.seats ?? existing.seats,
      patch.category ?? existing.category,
      nextStatus,
      nextActive,
      patch.chassisNumber !== undefined ? patch.chassisNumber?.trim() || null : existing.chassisNumber ?? null,
      patch.engineNumber !== undefined ? patch.engineNumber?.trim() || null : existing.engineNumber ?? null,
      patch.odometer ?? existing.odometer,
      patch.note !== undefined ? patch.note?.trim() || null : existing.note ?? null,
      patch.image !== undefined ? patch.image ?? '' : existing.image,
      id
    );
    return this.findById(id);
  },

  setActive(id: string, active: boolean): Vehicle | null {
    const existing = this.findById(id);
    if (!existing) return null;
    db.prepare('UPDATE vehicles SET active = ? WHERE id = ?').run(active ? 1 : 0, id);
    return this.findById(id);
  },

  hardDelete(id: string): boolean {
    const res = db.prepare('DELETE FROM vehicles WHERE id = ?').run(id);
    return res.changes > 0;
  },

  resetQrToken(id: string): Vehicle | null {
    const existing = this.findById(id);
    if (!existing) return null;
    const nextToken = generateQrToken();
    db.prepare('UPDATE vehicles SET qr_token = ? WHERE id = ?').run(nextToken, id);
    return this.findById(id);
  },

  updateAfterGateScan(
    id: string,
    params: {
      status: VehicleStatus;
      lastScan: string;
      lastScanAt: string;
      odometer?: number;
      note?: string | null;
    }
  ): Vehicle | null {
    const existing = this.findById(id);
    if (!existing) return null;
    db.prepare(`
      UPDATE vehicles
      SET status = ?, last_scan = ?, last_scan_at = ?, odometer = ?, note = ?
      WHERE id = ?
    `).run(
      normalizeOperationalStatus(params.status),
      params.lastScan,
      params.lastScanAt,
      params.odometer ?? existing.odometer,
      params.note !== undefined ? params.note : existing.note ?? null,
      id
    );
    return this.findById(id);
  },
};
