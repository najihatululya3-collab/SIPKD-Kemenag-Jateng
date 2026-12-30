import 'dotenv/config';
import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const configuredDbPath = (process.env.DATABASE_PATH || '').trim();
const DB_PATH = configuredDbPath
  ? path.resolve(configuredDbPath)
  : path.resolve(process.cwd(), 'data', 'sipkd.db');
const BACKUP_DIR = (process.env.BACKUP_DIR || '').trim()
  ? path.resolve((process.env.BACKUP_DIR || '').trim())
  : path.join(path.dirname(DB_PATH), 'backups');
const RETENTION_DAYS = (() => {
  const n = Number(process.env.BACKUP_RETENTION_DAYS || 14);
  return Number.isFinite(n) && n >= 1 ? Math.round(n) : 14;
})();

function makeTimestampLabel(): string {
  const d = new Date();
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}-${pad(
    d.getUTCHours()
  )}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

async function runBackup() {
  if (!fs.existsSync(DB_PATH)) {
    throw new Error(`Database sumber tidak ditemukan: ${DB_PATH}`);
  }

  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const customOut = process.argv[2] ? path.resolve(process.argv[2]) : null;
  const backupFile =
    customOut || path.join(BACKUP_DIR, `sipkd-backup-${makeTimestampLabel()}.db`);

  if (customOut) {
    fs.mkdirSync(path.dirname(customOut), { recursive: true });
  }

  const source = new Database(DB_PATH, { readonly: true });
  try {
    // SQLite online backup API — aman dijalankan meskipun server aktif (WAL mode)
    await source.backup(backupFile);
  } finally {
    source.close();
  }

  // Verifikasi integritas hasil backup
  const checkDb = new Database(backupFile, { readonly: true });
  try {
    const integrity = checkDb.prepare('PRAGMA integrity_check').get() as {
      integrity_check: string;
    };
    const fkErrors = checkDb.prepare('PRAGMA foreign_key_check').all();
    if (integrity.integrity_check !== 'ok') {
      throw new Error(`Verifikasi integritas backup gagal: ${integrity.integrity_check}`);
    }
    if (fkErrors.length > 0) {
      throw new Error(`Verifikasi foreign key backup menemukan ${fkErrors.length} ketidaksesuaian.`);
    }
  } finally {
    checkDb.close();
  }

  const sizeBytes = fs.statSync(backupFile).size;
  console.log(`[SIPKD BACKUP] OK: ${backupFile} (${sizeBytes} bytes)`);

  // Prune backup lama hanya bila menggunakan direktori default (bukan custom output)
  if (!customOut) {
    const cutoffMs = Date.now() - RETENTION_DAYS * 24 * 60 * 60_000;
    const files = fs.readdirSync(BACKUP_DIR);
    let removed = 0;
    for (const file of files) {
      if (!/^sipkd-backup-.*\.db$/.test(file)) continue;
      const fullPath = path.join(BACKUP_DIR, file);
      const stat = fs.statSync(fullPath);
      if (stat.mtimeMs < cutoffMs && fullPath !== backupFile) {
        fs.unlinkSync(fullPath);
        removed += 1;
      }
    }
    if (removed > 0) {
      console.log(`[SIPKD BACKUP] Retensi: ${removed} backup lama (> ${RETENTION_DAYS} hari) dihapus.`);
    }
  }
}

runBackup().catch((err) => {
  console.error('[SIPKD BACKUP] GAGAL:', err instanceof Error ? err.message : err);
  process.exit(1);
});
