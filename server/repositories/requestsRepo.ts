import { db } from '../db.ts';
import type {
  LoanRequest,
  RequestStatus,
  VehicleScheduleSlot,
} from '../../src/types.ts';

interface RequestRow {
  id: string;
  employee_id: string | null;
  employee_name: string;
  nip: string;
  bidang: string;
  employee_email: string | null;
  employee_phone: string | null;
  vehicle_id: string;
  vehicle_name: string;
  plate: string;
  destination: string;
  keperluan: string | null;
  start_datetime: string;
  end_datetime: string;
  schedule_label: string;
  date_label: string;
  needs_driver?: number;
  driver_name?: string | null;
  status: RequestStatus;
  admin_note: string | null;
  rejection_reason: string | null;
  cancellation_reason: string | null;
  cancelled_at: string | null;
  created_at: string;
}

function mapRequest(row: RequestRow): LoanRequest {
  const rejectionReason =
    row.rejection_reason ?? (row.status === 'ditolak' ? row.admin_note : null);
  return {
    id: row.id,
    employeeId: row.employee_id,
    employeeName: row.employee_name,
    nip: row.nip,
    bidang: row.bidang,
    employeeEmail: row.employee_email,
    employeePhone: row.employee_phone,
    vehicleId: row.vehicle_id,
    vehicleName: row.vehicle_name,
    plate: row.plate,
    destination: row.destination,
    keperluan: row.keperluan && row.keperluan.trim() ? row.keperluan : row.destination,
    startDatetime: row.start_datetime,
    endDatetime: row.end_datetime,
    scheduleLabel: row.schedule_label,
    dateLabel: row.date_label,
    needsDriver: Boolean(row.needs_driver),
    driverName: row.driver_name && row.driver_name.trim() ? row.driver_name.trim() : null,
    status: row.status,
    adminNote: row.admin_note,
    rejectionReason,
    cancellationReason: row.cancellation_reason,
    cancelledAt: row.cancelled_at,
    createdAt: row.created_at,
  };
}

function resolveEmployeeIdByNip(nip: string): string | null {
  const normalized = nip.replace(/\s+/g, '');
  const row = db
    .prepare("SELECT id FROM employees WHERE replace(nip, ' ', '') = ? LIMIT 1")
    .get(normalized) as { id: string } | undefined;
  return row?.id ?? null;
}

export const requestsRepo = {
  findAll(): LoanRequest[] {
    const rows = db
      .prepare('SELECT * FROM loan_requests ORDER BY created_at DESC, rowid DESC')
      .all() as RequestRow[];
    return rows.map(mapRequest);
  },

  findByEmployeeId(employeeId: string): LoanRequest[] {
    const rows = db
      .prepare('SELECT * FROM loan_requests WHERE employee_id = ? ORDER BY created_at DESC, rowid DESC')
      .all(employeeId) as RequestRow[];
    return rows.map(mapRequest);
  },

  findById(id: string): LoanRequest | null {
    const row = db.prepare('SELECT * FROM loan_requests WHERE id = ?').get(id) as RequestRow | undefined;
    return row ? mapRequest(row) : null;
  },

  /**
   * Returns upcoming/active approved booking slots grouped by vehicleId
   * without exposing borrower personal data for the employee vehicle catalog.
   */
  findUpcomingApprovedSlotsByVehicle(): Record<string, VehicleScheduleSlot[]> {
    const nowIso = new Date().toISOString();
    const rows = db
      .prepare(`
        SELECT vehicle_id, start_datetime, end_datetime, schedule_label
        FROM loan_requests
        WHERE status = 'disetujui'
          AND end_datetime >= ?
        ORDER BY start_datetime ASC
      `)
      .all(nowIso) as {
      vehicle_id: string;
      start_datetime: string;
      end_datetime: string;
      schedule_label: string;
    }[];

    const grouped: Record<string, VehicleScheduleSlot[]> = {};
    for (const r of rows) {
      if (!grouped[r.vehicle_id]) grouped[r.vehicle_id] = [];
      grouped[r.vehicle_id].push({
        startDatetime: r.start_datetime,
        endDatetime: r.end_datetime,
        scheduleLabel: r.schedule_label,
      });
    }
    return grouped;
  },

  /**
   * Checks whether another approved/pending request overlaps [startDatetime, endDatetime]
   * for the same vehicle.
   */
  findOverlapping(params: {
    vehicleId: string;
    startDatetime: string;
    endDatetime: string;
    excludeRequestId?: string;
    statuses?: RequestStatus[];
  }): LoanRequest | null {
    const statuses = params.statuses ?? ['disetujui', 'menunggu'];
    const placeholders = statuses.map(() => '?').join(', ');
    const sql = `
      SELECT * FROM loan_requests
      WHERE vehicle_id = ?
        AND status IN (${placeholders})
        AND start_datetime < ?
        AND end_datetime > ?
        ${params.excludeRequestId ? 'AND id != ?' : ''}
      ORDER BY start_datetime ASC
      LIMIT 1
    `;
    const args: unknown[] = [params.vehicleId, ...statuses, params.endDatetime, params.startDatetime];
    if (params.excludeRequestId) args.push(params.excludeRequestId);
    const row = db.prepare(sql).get(...args) as RequestRow | undefined;
    return row ? mapRequest(row) : null;
  },

  /**
   * Finds an approved active booking for check-out with 60-minute early grace window:
   * now >= (start_datetime - 60 minutes) AND now <= end_datetime.
   */
  findActiveApprovedForCheckout(vehicleId: string, nowIso: string): LoanRequest | null {
    const nowMs = new Date(nowIso).getTime();
    const graceUpperStartIso = new Date(nowMs + 60 * 60_000).toISOString();
    const row = db
      .prepare(`
        SELECT * FROM loan_requests
        WHERE vehicle_id = ?
          AND status = 'disetujui'
          AND start_datetime <= ?
          AND end_datetime >= ?
        ORDER BY start_datetime ASC
        LIMIT 1
      `)
      .get(vehicleId, graceUpperStartIso, nowIso) as RequestRow | undefined;
    return row ? mapRequest(row) : null;
  },

  /**
   * Finds the most recent approved request for a vehicle that is currently `dipinjam`
   * so check-in (KEMBALI) can close it even if past end_datetime.
   */
  findLatestApprovedForReturn(vehicleId: string): LoanRequest | null {
    const row = db
      .prepare(`
        SELECT * FROM loan_requests
        WHERE vehicle_id = ?
          AND status = 'disetujui'
        ORDER BY start_datetime DESC
        LIMIT 1
      `)
      .get(vehicleId) as RequestRow | undefined;
    return row ? mapRequest(row) : null;
  },

  nextId(): string {
    const countRow = db.prepare('SELECT COUNT(*) as cnt FROM loan_requests').get() as { cnt: number };
    const seq = 85 + countRow.cnt;
    return `REQ-2026-${String(seq).padStart(3, '0')}`;
  },

  create(input: {
    employeeId?: string | null;
    employeeName: string;
    nip: string;
    bidang: string;
    employeeEmail?: string | null;
    employeePhone?: string | null;
    vehicleId: string;
    vehicleName: string;
    plate: string;
    destination: string;
    keperluan: string;
    startDatetime: string;
    endDatetime: string;
    scheduleLabel: string;
    dateLabel: string;
    needsDriver?: boolean;
    driverName?: string | null;
    status: RequestStatus;
    adminNote?: string | null;
    rejectionReason?: string | null;
  }): LoanRequest {
    const id = this.nextId();
    const createdAt = new Date().toISOString();
    const resolvedEmployeeId = input.employeeId ?? resolveEmployeeIdByNip(input.nip);
    const needsDriverFlag = input.needsDriver ? 1 : 0;
    const cleanedDriverName =
      input.driverName && input.driverName.trim() ? input.driverName.trim() : null;

    db.prepare(`
      INSERT INTO loan_requests (
        id, employee_id, employee_name, nip, bidang, employee_email, employee_phone,
        vehicle_id, vehicle_name, plate, destination, keperluan,
        start_datetime, end_datetime, schedule_label, date_label,
        submission_mode, surat_nomor, surat_file, surat_stored_name, surat_mime_type,
        signature_data, needs_driver, driver_name,
        status, admin_note, rejection_reason, cancellation_reason, cancelled_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'form_online', '-', '-', NULL, NULL, NULL, ?, ?, ?, ?, ?, NULL, NULL, ?)
    `).run(
      id,
      resolvedEmployeeId,
      input.employeeName,
      input.nip,
      input.bidang,
      input.employeeEmail ?? null,
      input.employeePhone ?? null,
      input.vehicleId,
      input.vehicleName,
      input.plate,
      input.destination,
      input.keperluan,
      input.startDatetime,
      input.endDatetime,
      input.scheduleLabel,
      input.dateLabel,
      needsDriverFlag,
      cleanedDriverName,
      input.status,
      input.adminNote ?? null,
      input.rejectionReason ?? null,
      createdAt
    );
    return this.findById(id)!;
  },

  updateStatus(
    id: string,
    status: RequestStatus,
    adminNote?: string | null,
    rejectionReason?: string | null,
    driverName?: string | null
  ): LoanRequest | null {
    const existing = this.findById(id);
    if (!existing) return null;
    const nextAdminNote = adminNote !== undefined ? adminNote : existing.adminNote ?? null;
    const nextRejectionReason =
      status === 'ditolak'
        ? (rejectionReason ?? nextAdminNote ?? null)
        : null;
    const nextDriverName =
      driverName !== undefined
        ? (driverName && driverName.trim() ? driverName.trim() : null)
        : existing.driverName ?? null;
    db.prepare(`
      UPDATE loan_requests
      SET status = ?, admin_note = ?, rejection_reason = ?, driver_name = ?
      WHERE id = ?
    `).run(status, nextAdminNote, nextRejectionReason, nextDriverName, id);
    return this.findById(id);
  },

  /**
   * Soft cancellation for government BMN audit trail — never deletes the row.
   */
  cancel(id: string, reason: string): LoanRequest | null {
    const existing = this.findById(id);
    if (!existing) return null;
    const cancelledAt = new Date().toISOString();
    db.prepare(`
      UPDATE loan_requests
      SET status = 'dibatalkan', cancellation_reason = ?, cancelled_at = ?
      WHERE id = ?
    `).run(reason, cancelledAt, id);
    return this.findById(id);
  },
};
