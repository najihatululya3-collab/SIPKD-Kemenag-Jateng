import 'dotenv/config';
import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const configuredDbPath = (process.env.DATABASE_PATH || '').trim();
const TARGET_DB_PATH = process.env.RESTORE_TARGET_PATH
  ? path.resolve(process.env.RESTORE_TARGET_PATH)
  : configuredDbPath
  ? path.resolve(configuredDbPath)
  : path.resolve(process.cwd(), 'data', 'sipkd.db');

const BACKUP_DIR = (process.env.BACKUP_DIR || '').trim()
  ? path.resolve((process.env.BACKUP_DIR || '').trim())
  : path.join(path.dirname(TARGET_DB_PATH), 'backups');

function makeTimestampLabel(): string {
  const d = new Date();
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}-${pad(
    d.getUTCHours()
  )}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

async function runRestore() {
  const sourceArg = process.argv[2];
  if (!sourceArg) {
    throw new Error('Penggunaan: npm run db:restore -- <path-ke-file-backup.db>');
  }

  const backupFile = path.resolve(sourceArg);
  if (!fs.existsSync(backupFile)) {
    throw new Error(`File backup tidak ditemukan: ${backupFile}`);
  }

  // 1. Verifikasi integritas file backup sebelum menimpa database target
  const verifySrc = new Database(backupFile, { readonly: true });
  try {
    const integrity = verifySrc.prepare('PRAGMA integrity_check').get() as {
      integrity_check: string;
    };
    const fkErrors = verifySrc.prepare('PRAGMA foreign_key_check').all();
    if (integrity.integrity_check !== 'ok') {
      throw new Error(`File backup rusak (integrity_check=${integrity.integrity_check}).`);
    }
    if (fkErrors.length > 0) {
      throw new Error(`File backup memiliki ${fkErrors.length} error relasi foreign key.`);
    }
  } finally {
    verifySrc.close();
  }

  // 2. Buat cadangan pengaman dari database target saat ini sebelum restore
  fs.mkdirSync(path.dirname(TARGET_DB_PATH), { recursive: true });
  if (fs.existsSync(TARGET_DB_PATH)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const safetyBackup = path.join(BACKUP_DIR, `sipkd-pre-restore-${makeTimestampLabel()}.db`);
    const currentDb = new Database(TARGET_DB_PATH, { readonly: true });
    try {
      await currentDb.backup(safetyBackup);
    } finally {
      currentDb.close();
    }
    console.log(`[SIPKD RESTORE] Cadangan pengaman dibuat: ${safetyBackup}`);
  }

  // 3. Salin data melalui SQLite backup API ke file sementara lalu ganti atomik
  const tempTarget = `${TARGET_DB_PATH}.restoring`;
  if (fs.existsSync(tempTarget)) {
    fs.unlinkSync(tempTarget);
  }

  const srcDb = new Database(backupFile, { readonly: true });
  try {
    await srcDb.backup(tempTarget);
  } finally {
    srcDb.close();
  }

  // Hapus file WAL/SHM lama bila target sudah tidak dipakai server aktif
  for (const suffix of ['-wal', '-shm']) {
    const sidecar = `${TARGET_DB_PATH}${suffix}`;
    if (fs.existsSync(sidecar)) {
      fs.unlinkSync(sidecar);
    }
  }

  fs.renameSync(tempTarget, TARGET_DB_PATH);

  // 4. Verifikasi akhir database hasil pemulihan
  const restored = new Database(TARGET_DB_PATH, { readonly: true });
  try {
    const integrity = restored.prepare('PRAGMA integrity_check').get() as {
      integrity_check: string;
    };
    const tables = restored
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .all() as { name: string }[];
    if (integrity.integrity_check !== 'ok') {
      throw new Error(`Verifikasi pasca-restore gagal: ${integrity.integrity_check}`);
    }
    console.log(
      `[SIPKD RESTORE] OK: ${TARGET_DB_PATH} dipulihkan (${tables.length} tabel, integrity_check=ok).`
    );
  } finally {
    restored.close();
  }
}

runRestore().catch((err) => {
  console.error('[SIPKD RESTORE] GAGAL:', err instanceof Error ? err.message : err);
  process.exit(1);
});
