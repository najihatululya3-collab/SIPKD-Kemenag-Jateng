import crypto from 'crypto';
import { db } from '../db.ts';
import type { GateDirection, GateLog, GateOutcome, SatpamSummary } from '../../src/types.ts';

interface GateLogRow {
  id: string;
  vehicle_id: string | null;
  loan_request_id: string | null;
  scanned_at: string;
  time_short: string;
  time_full: string;
  vehicle_name: string;
  plate: string;
  borrower: string;
  officer_id: string | null;
  officer_username: string | null;
  officer: string;
  scanner_device: string;
  direction: GateDirection;
  outcome: GateOutcome;
  odometer: string;
  fuel_level: string;
  qr_token: string;
  note: string | null;
}

const JAKARTA_DATE_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function getWibDateKey(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '';
  return JAKARTA_DATE_FMT.format(d);
}

function mapGateLog(row: GateLogRow): GateLog {
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    loanRequestId: row.loan_request_id,
    scannedAt: row.scanned_at,
    timeShort: row.time_short,
    timeFull: row.time_full,
    vehicleName: row.vehicle_name,
    plate: row.plate,
    borrower: row.borrower,
    officerId: row.officer_id ?? null,
    officerUsername: row.officer_username ?? null,
    officer: row.officer,
    scannerDevice: row.scanner_device,
    direction: row.direction,
    outcome: row.outcome,
    odometer: row.odometer,
    fuelLevel: row.fuel_level,
    qrToken: row.qr_token,
    note: row.note,
  };
}

/**
 * Append-only repository for gate logs (strictly NO delete method for BMN audit integrity).
 */
export const gateLogsRepo = {
  findAll(limit = 200): GateLog[] {
    const rows = db
      .prepare('SELECT * FROM gate_logs ORDER BY scanned_at DESC, rowid DESC LIMIT ?')
      .all(limit) as GateLogRow[];
    return rows.map(mapGateLog);
  },

  findByOfficer(officerId: string, officerName: string, limit = 200): GateLog[] {
    const rows = db
      .prepare(
        `SELECT * FROM gate_logs
         WHERE officer_id = ? OR (officer_id IS NULL AND officer = ?)
         ORDER BY scanned_at DESC, rowid DESC
         LIMIT ?`
      )
      .all(officerId, officerName, limit) as GateLogRow[];
    return rows.map(mapGateLog);
  },

  findById(id: string): GateLog | null {
    const row = db.prepare('SELECT * FROM gate_logs WHERE id = ?').get(id) as GateLogRow | undefined;
    return row ? mapGateLog(row) : null;
  },

  getTodayStatsWib(): Omit<SatpamSummary, 'sedangDiluar'> {
    const todayWib = getWibDateKey(new Date());
    // Look at recent logs (last 500 covers well over 1 day of gate activity)
    const rows = db
      .prepare(
        'SELECT scanned_at, outcome FROM gate_logs ORDER BY scanned_at DESC, rowid DESC LIMIT 500'
      )
      .all() as { scanned_at: string; outcome: GateOutcome }[];

    let keluarToday = 0;
    let kembaliToday = 0;
    let ditolakToday = 0;
    for (const r of rows) {
      if (getWibDateKey(r.scanned_at) !== todayWib) continue;
      if (r.outcome === 'VALID_KELUAR') keluarToday += 1;
      else if (r.outcome === 'VALID_KEMBALI') kembaliToday += 1;
      else if (r.outcome === 'REJECTED') ditolakToday += 1;
    }

    return { keluarToday, kembaliToday, ditolakToday };
  },

  append(input: {
    vehicleId: string | null;
    loanRequestId: string | null;
    scannedAt: string;
    timeShort: string;
    timeFull: string;
    vehicleName: string;
    plate: string;
    borrower: string;
    officerId?: string | null;
    officerUsername?: string | null;
    officer: string;
    scannerDevice: string;
    direction: GateDirection;
    outcome: GateOutcome;
    odometer: string;
    fuelLevel: string;
    qrToken: string;
    note?: string | null;
  }): GateLog {
    const id = `log-${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(`
      INSERT INTO gate_logs (
        id, vehicle_id, loan_request_id, scanned_at, time_short, time_full,
        vehicle_name, plate, borrower, officer_id, officer_username, officer, scanner_device,
        direction, outcome, odometer, fuel_level, qr_token, note
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      input.vehicleId,
      input.loanRequestId,
      input.scannedAt,
      input.timeShort,
      input.timeFull,
      input.vehicleName,
      input.plate,
      input.borrower,
      input.officerId ?? null,
      input.officerUsername ?? null,
      input.officer,
      input.scannerDevice,
      input.direction,
      input.outcome,
      input.odometer,
      input.fuelLevel,
      input.qrToken,
      input.note ?? null
    );
    return this.findById(id)!;
  },

  /**
   * Maps loan_request_id -> check-out and check-in timestamps from append-only gate_logs
   * so Portal Pegawai can show accurate real-time stepper & history timestamps.
   */
  findScanTimesByLoanRequestIds(
    requestIds: string[]
  ): Record<string, { checkoutTime: string | null; checkinTime: string | null; hasCheckedOut: boolean }> {
    const map: Record<
      string,
      { checkoutTime: string | null; checkinTime: string | null; hasCheckedOut: boolean }
    > = {};
    if (requestIds.length === 0) return map;

    const placeholders = requestIds.map(() => '?').join(', ');
    const rows = db
      .prepare(`
        SELECT loan_request_id, outcome, time_full
        FROM gate_logs
        WHERE loan_request_id IN (${placeholders})
          AND outcome IN ('VALID_KELUAR', 'VALID_KEMBALI')
        ORDER BY scanned_at ASC
      `)
      .all(...requestIds) as {
      loan_request_id: string;
      outcome: 'VALID_KELUAR' | 'VALID_KEMBALI';
      time_full: string;
    }[];

    for (const r of rows) {
      if (!map[r.loan_request_id]) {
        map[r.loan_request_id] = { checkoutTime: null, checkinTime: null, hasCheckedOut: false };
      }
      if (r.outcome === 'VALID_KELUAR') {
        map[r.loan_request_id].checkoutTime = r.time_full;
        map[r.loan_request_id].hasCheckedOut = true;
      } else if (r.outcome === 'VALID_KEMBALI') {
        map[r.loan_request_id].checkinTime = r.time_full;
      }
    }
    return map;
  },
};
