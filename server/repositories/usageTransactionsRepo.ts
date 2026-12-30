import crypto from 'crypto';
import { db } from '../db.ts';
import type { UsageTransaction } from '../../src/types.ts';

interface UsageTransactionRow {
  id: string;
  vehicle_id: string;
  vehicle_name: string;
  plate: string;
  loan_request_id: string | null;
  borrower: string;
  borrower_nip?: string | null;
  borrower_bidang?: string | null;
  destination?: string | null;
  schedule_label?: string | null;
  checkout_at: string;
  checkout_officer_id: string;
  checkout_officer_username?: string | null;
  checkout_officer_name: string;
  checkin_at: string | null;
  checkin_officer_id: string | null;
  checkin_officer_username?: string | null;
  checkin_officer_name: string | null;
  status: 'berlangsung' | 'selesai';
}

function mapUsageTransaction(row: UsageTransactionRow): UsageTransaction {
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    vehicleName: row.vehicle_name,
    plate: row.plate,
    loanRequestId: row.loan_request_id,
    borrower: row.borrower,
    borrowerNip: row.borrower_nip ?? null,
    borrowerBidang: row.borrower_bidang ?? null,
    destination: row.destination ?? null,
    scheduleLabel: row.schedule_label ?? null,
    checkoutAt: row.checkout_at,
    checkoutOfficerId: row.checkout_officer_id,
    checkoutOfficerUsername: row.checkout_officer_username ?? null,
    checkoutOfficerName: row.checkout_officer_name,
    checkinAt: row.checkin_at,
    checkinOfficerId: row.checkin_officer_id,
    checkinOfficerUsername: row.checkin_officer_username ?? null,
    checkinOfficerName: row.checkin_officer_name,
    status: row.status,
  };
}

const ENRICHED_SELECT = `
  SELECT
    ut.*,
    lr.nip AS borrower_nip,
    lr.bidang AS borrower_bidang,
    lr.destination AS destination,
    lr.schedule_label AS schedule_label,
    emp_out.username AS checkout_officer_username,
    emp_in.username AS checkin_officer_username
  FROM usage_transactions ut
  LEFT JOIN loan_requests lr ON lr.id = ut.loan_request_id
  LEFT JOIN employees emp_out ON emp_out.id = ut.checkout_officer_id
  LEFT JOIN employees emp_in ON emp_in.id = ut.checkin_officer_id
`;

export const usageTransactionsRepo = {
  findAll(limit = 500): UsageTransaction[] {
    const rows = db
      .prepare(`${ENRICHED_SELECT} ORDER BY ut.checkout_at DESC, ut.rowid DESC LIMIT ?`)
      .all(limit) as UsageTransactionRow[];
    return rows.map(mapUsageTransaction);
  },

  findFiltered(filters: {
    search?: string;
    vehicleId?: string;
    borrower?: string;
    status?: 'berlangsung' | 'selesai';
    startDate?: string;
    endDate?: string;
    limit?: number;
  }): UsageTransaction[] {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filters.vehicleId) {
      conditions.push('ut.vehicle_id = ?');
      params.push(filters.vehicleId);
    }
    if (filters.borrower) {
      conditions.push('lower(ut.borrower) LIKE lower(?)');
      params.push(`%${filters.borrower.trim()}%`);
    }
    if (filters.status === 'berlangsung' || filters.status === 'selesai') {
      conditions.push('ut.status = ?');
      params.push(filters.status);
    }
    if (filters.startDate) {
      conditions.push('ut.checkout_at >= ?');
      params.push(`${filters.startDate}T00:00:00.000Z`);
    }
    if (filters.endDate) {
      conditions.push('ut.checkout_at <= ?');
      params.push(`${filters.endDate}T23:59:59.999Z`);
    }
    if (filters.search) {
      const q = `%${filters.search.trim()}%`;
      conditions.push(
        '(lower(ut.borrower) LIKE lower(?) OR lower(ut.vehicle_name) LIKE lower(?) OR lower(ut.plate) LIKE lower(?) OR lower(ut.id) LIKE lower(?) OR lower(COALESCE(lr.destination, \'\')) LIKE lower(?))'
      );
      params.push(q, q, q, q, q);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const limit = Math.min(1000, Math.max(1, filters.limit ?? 500));
    params.push(limit);

    const rows = db
      .prepare(`${ENRICHED_SELECT} ${whereClause} ORDER BY ut.checkout_at DESC, ut.rowid DESC LIMIT ?`)
      .all(...params) as UsageTransactionRow[];
    return rows.map(mapUsageTransaction);
  },

  findActive(): UsageTransaction[] {
    const rows = db
      .prepare(`${ENRICHED_SELECT} WHERE ut.status = 'berlangsung' ORDER BY ut.checkout_at DESC, ut.rowid DESC`)
      .all() as UsageTransactionRow[];
    return rows.map(mapUsageTransaction);
  },

  findActiveByVehicleId(vehicleId: string): UsageTransaction | null {
    const row = db
      .prepare(`${ENRICHED_SELECT} WHERE ut.vehicle_id = ? AND ut.status = 'berlangsung' LIMIT 1`)
      .get(vehicleId) as UsageTransactionRow | undefined;
    return row ? mapUsageTransaction(row) : null;
  },

  findById(id: string): UsageTransaction | null {
    const row = db
      .prepare(`${ENRICHED_SELECT} WHERE ut.id = ?`)
      .get(id) as UsageTransactionRow | undefined;
    return row ? mapUsageTransaction(row) : null;
  },

  countActive(): number {
    const row = db
      .prepare("SELECT COUNT(*) as cnt FROM usage_transactions WHERE status = 'berlangsung'")
      .get() as { cnt: number };
    return row.cnt;
  },

  createCheckout(input: {
    vehicleId: string;
    vehicleName: string;
    plate: string;
    loanRequestId: string | null;
    borrower: string;
    checkoutAt: string;
    checkoutOfficerId: string;
    checkoutOfficerName: string;
  }): UsageTransaction {
    const id = `TRX-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    db.prepare(`
      INSERT INTO usage_transactions (
        id, vehicle_id, vehicle_name, plate, loan_request_id, borrower,
        checkout_at, checkout_officer_id, checkout_officer_name,
        checkin_at, checkin_officer_id, checkin_officer_name, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, 'berlangsung')
    `).run(
      id,
      input.vehicleId,
      input.vehicleName,
      input.plate,
      input.loanRequestId,
      input.borrower,
      input.checkoutAt,
      input.checkoutOfficerId,
      input.checkoutOfficerName
    );
    return this.findById(id)!;
  },

  closeCheckin(
    id: string,
    input: {
      checkinAt: string;
      checkinOfficerId: string;
      checkinOfficerName: string;
    }
  ): UsageTransaction | null {
    const res = db
      .prepare(`
        UPDATE usage_transactions
        SET status = 'selesai',
            checkin_at = ?,
            checkin_officer_id = ?,
            checkin_officer_name = ?
        WHERE id = ? AND status = 'berlangsung'
      `)
      .run(input.checkinAt, input.checkinOfficerId, input.checkinOfficerName, id);
    if (res.changes === 0) return null;
    return this.findById(id);
  },
};
