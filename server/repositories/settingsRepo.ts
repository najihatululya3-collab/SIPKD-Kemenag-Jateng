import { db } from '../db.ts';
import type { AppSettings } from '../../src/types.ts';

interface SettingsRow {
  service_hours: string;
  max_loan_days: string;
  min_lead_days?: number;
  scan_cooldown_minutes: number;
  auto_sync_scanner: number;
  wa_notification: number;
}

export const settingsRepo = {
  get(): AppSettings {
    const row = db.prepare('SELECT * FROM app_settings WHERE id = 1').get() as SettingsRow;
    const minLead = Number(row.min_lead_days);
    return {
      serviceHours: row.service_hours,
      maxLoanDays: row.max_loan_days,
      minLeadDays: Number.isFinite(minLead) && minLead >= 1 ? Math.round(minLead) : 7,
      scanCooldownMinutes: row.scan_cooldown_minutes,
      autoSyncScanner: Boolean(row.auto_sync_scanner),
      waNotification: Boolean(row.wa_notification),
    };
  },

  update(next: AppSettings): AppSettings {
    const cooldown = Math.min(10, Math.max(1, Math.round(Number(next.scanCooldownMinutes) || 3)));
    const minLeadDays = Math.min(60, Math.max(1, Math.round(Number(next.minLeadDays) || 7)));
    db.prepare(`
      UPDATE app_settings
      SET service_hours = ?, max_loan_days = ?, min_lead_days = ?, scan_cooldown_minutes = ?,
          require_surat_tugas = 0, auto_sync_scanner = ?, wa_notification = ?
      WHERE id = 1
    `).run(
      next.serviceHours.trim() || '07:00 – 17:00 WIB',
      next.maxLoanDays.trim() || '3 Hari Kerja',
      minLeadDays,
      cooldown,
      next.autoSyncScanner ? 1 : 0,
      next.waNotification ? 1 : 0
    );
    return this.get();
  },
};
