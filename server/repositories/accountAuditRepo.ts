import crypto from 'crypto';
import { db } from '../db.ts';
import type { AccountAuditLog } from '../../src/types.ts';

interface AccountAuditRow {
  id: string;
  actor_id: string | null;
  actor_username: string | null;
  actor_name: string | null;
  target_id: string | null;
  target_username: string | null;
  target_name: string | null;
  action: string;
  summary: string;
  created_at: string;
}

function mapRow(row: AccountAuditRow): AccountAuditLog {
  return {
    id: row.id,
    actorId: row.actor_id,
    actorUsername: row.actor_username,
    actorName: row.actor_name,
    targetId: row.target_id,
    targetUsername: row.target_username,
    targetName: row.target_name,
    action: row.action,
    summary: row.summary,
    createdAt: row.created_at,
  };
}

/**
 * Append-only audit repository for account management actions.
 * Strictly never records plaintext passwords or password hashes.
 */
export const accountAuditRepo = {
  record(input: {
    actorId?: string | null;
    actorUsername?: string | null;
    actorName?: string | null;
    targetId?: string | null;
    targetUsername?: string | null;
    targetName?: string | null;
    action: string;
    summary: string;
  }): AccountAuditLog {
    const id = `aud-${crypto.randomUUID().slice(0, 8)}`;
    const createdAt = new Date().toISOString();
    db.prepare(`
      INSERT INTO account_audit_logs (
        id, actor_id, actor_username, actor_name,
        target_id, target_username, target_name,
        action, summary, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      input.actorId ?? null,
      input.actorUsername ?? null,
      input.actorName ?? null,
      input.targetId ?? null,
      input.targetUsername ?? null,
      input.targetName ?? null,
      input.action,
      input.summary,
      createdAt
    );
    const row = db
      .prepare('SELECT * FROM account_audit_logs WHERE id = ?')
      .get(id) as AccountAuditRow;
    return mapRow(row);
  },

  findRecent(limit = 100): AccountAuditLog[] {
    const safeLimit = Math.min(500, Math.max(1, limit));
    const rows = db
      .prepare('SELECT * FROM account_audit_logs ORDER BY created_at DESC, rowid DESC LIMIT ?')
      .all(safeLimit) as AccountAuditRow[];
    return rows.map(mapRow);
  },
};
