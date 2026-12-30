# Panduan Deployment & Operasional — SIPKD Kemenag Jateng

Dokumen ini memuat panduan lengkap persiapan produksi untuk **Website React**, **Backend Express + SQLite**, dan **Aplikasi Mobile Android/iOS (React Native + Expo)**.

> **Penting:** Deployment produksi **belum dilakukan secara otomatis** dan masih memerlukan server resmi, domain/subdomain, sertifikat HTTPS, serta akun build/store (Google Play Console / Apple Developer / Expo EAS).

---

## 1. Persyaratan Server

- **Sistem Operasi**: Linux LTS (disarankan Ubuntu 22.04 / 24.04 LTS) atau host container Docker.
- **CPU / RAM / Disk**: Minimum 2 vCPU, 2 GB RAM, dan 20 GB penyimpanan **persisten** (SSD).
- **Runtime**: Node.js `>= 20 LTS` (direkomendasikan Node.js `22 LTS`), atau Docker + Docker Compose.
- **Reverse Proxy & TLS**: Nginx atau Caddy dengan sertifikat HTTPS valid (TLS 1.2/1.3).
- **Jaringan & Firewall**: Buka hanya port `80` (redirect ke HTTPS) dan `443` (HTTPS). Port internal backend `3000` cukup di-bind ke `127.0.0.1`.
- **Penyimpanan Persisten**: Letakkan file database SQLite dan backup pada volume persisten (contoh: `/var/lib/sipkd/`), **bukan** di folder build sementara.

---

## 2. Cara Menjalankan Backend Express

### Pengembangan (lokal)
```bash
cp .env.example .env
npm install
npm run dev
```
Server berjalan pada `http://0.0.0.0:3000` (port dapat diubah via `PORT`).

### Produksi (tanpa Docker)
```bash
cp .env.example .env
# Edit .env: set NODE_ENV=production, DATABASE_PATH=/var/lib/sipkd/sipkd.db,
# TRUST_PROXY=1, ALLOWED_CORS_ORIGINS, SCANNER_API_KEY, dan password awal yang kuat.
npm install
npm run build
NODE_ENV=production npm run start
```
Gunakan process manager (seperti `systemd` atau `pm2`) agar server otomatis restart saat crash atau reboot.

### Produksi (dengan Docker Compose)
```bash
cp .env.example .env
# Sesuaikan nilai .env
docker compose up -d --build
docker compose logs -f sipkd
```
File database otomatis tersimpan pada Docker named volume `sipkd_persistent_data` (`/var/lib/sipkd`).

---

## 3. Cara Menjalankan Website React

- **Mode satu domain (direkomendasikan)**: Express menyajikan hasil build `dist/` secara otomatis ketika `NODE_ENV=production`. Kosongkan `VITE_API_BASE_URL=""` di `.env`.
- **Mode domain/subdomain terpisah**: Jika website (`https://sipkd.example.go.id`) terpisah dari backend (`https://api-sipkd.example.go.id`), set `VITE_API_BASE_URL="https://api-sipkd.example.go.id"` **sebelum** menjalankan `npm run build`, dan tambahkan `https://sipkd.example.go.id` ke `ALLOWED_CORS_ORIGINS` pada backend.

Cek kesehatan sistem setelah berjalan:
```bash
curl -fsS http://127.0.0.1:3000/api/health
```

---

## 4. Cara Menghubungkan Aplikasi Mobile (Android & iOS)

Aplikasi mobile di `apps/mobile/` terhubung langsung ke REST API backend yang sama (dengan header `X-SIPKD-Client: mobile` dan autentikasi token Bearer yang disimpan via **Expo SecureStore**).

```bash
cd apps/mobile
npm install
cp .env.example .env
```

Atur variabel di `apps/mobile/.env`:
| Target | `EXPO_PUBLIC_ALLOW_HTTP` | `EXPO_PUBLIC_API_URL` |
| --- | --- | --- |
| Android Emulator | `true` | `http://10.0.2.2:3000` |
| iOS Simulator (macOS) | `true` | `http://127.0.0.1:3000` |
| HP Fisik (1 Wi-Fi) | `true` | `http://<IP_LAN_KOMPUTER>:3000` |
| **Produksi (HTTPS wajib)** | `false` | `https://api-sipkd.example.go.id` |

Jalankan di lokal: `npx expo start`.

> Hanya role **Pegawai** dan **Satpam** yang dapat login di aplikasi mobile. Akun **Admin** dan **Super Admin** ditolak oleh backend (`403 MOBILE_ROLE_FORBIDDEN`).

---

## 5. Daftar Environment Variable

### Backend & Website (`.env` root)
| Variabel | Wajib Produksi | Keterangan |
| --- | --- | --- |
| `NODE_ENV` | Ya (`production`) | Mengaktifkan mode produksi, menonaktifkan seed password dev default, dan mengaktifkan HSTS pada HTTPS. |
| `PORT` | Opsional (default `3000`) | Port HTTP server Express. |
| `TRUST_PROXY` | Ya di balik proxy (`1`) | Memastikan pembacaan IP klien & protokol HTTPS akurat untuk rate limiting dan HSTS. |
| `APP_URL` | Ya | Alamat publik aplikasi website. |
| `VITE_API_BASE_URL` | Opsional | Alamat base API untuk website jika frontend & backend beda subdomain. |
| `DATABASE_PATH` | Ya | Path file SQLite persisten (mis. `/var/lib/sipkd/sipkd.db`). |
| `BACKUP_DIR` | Ya | Direktori penyimpanan backup SQLite (mis. `/var/lib/sipkd/backups`). |
| `BACKUP_RETENTION_DAYS` | Opsional (default `14`) | Jumlah hari penyimpanan file backup otomatis. |
| `ALLOWED_CORS_ORIGINS` | Ya jika lintas origin | Daftar origin dipisahkan koma (contoh: `https://sipkd.example.go.id`). |
| `SCANNER_API_KEY` | Ya jika pakai scanner fisik | Kunci rahasia header `X-Scanner-API-Key` (`openssl rand -hex 32`). |
| `SUPER_ADMIN_DEFAULT_PASSWORD` | Saat DB kosong | Kata sandi awal `superadmin` (wajib kuat & segera diganti setelah login pertama). |
| `ADMIN_DEFAULT_PASSWORD` | Saat DB kosong | Kata sandi awal `admin` di mode produksi. |
| `SATPAM_DEFAULT_PASSWORD` | Saat DB kosong | Kata sandi awal akun `satpam` di mode produksi. |
| `PEGAWAI_DEFAULT_PASSWORD` | Saat DB kosong | Kata sandi awal akun pegawai seed bila digunakan. |
| `ALLOW_SUPER_ADMIN_CREATION` | Default `false` | Menonaktifkan penambahan/promosi Super Admin tambahan secara default. Set `true` hanya sementara bila diperlukan. |
| `SUPER_ADMIN_SETUP_CODE` | Wajib jika diaktifkan | Kode otorisasi server (min. 8 karakter) yang wajib disertakan bersama konfirmasi ulang kata sandi Super Admin saat `ALLOW_SUPER_ADMIN_CREATION=true`. |

### Aplikasi Mobile (`apps/mobile/.env`)
| Variabel | Keterangan |
| --- | --- |
| `EXPO_PUBLIC_API_URL` | Alamat API backend (WAJIB `https://` pada build produksi). |
| `EXPO_PUBLIC_ALLOW_HTTP` | `true` hanya untuk dev lokal/LAN; `false` untuk build preview & produksi. |

> **Keamanan**: Jangan commit file `.env` berisi rahasia ke Git. File `.gitignore` sudah mengabaikan `.env*` kecuali `.env.example`.

---

## 6. Cara Migrasi Database

Migrasi skema SQLite dijalankan **secara otomatis dan aman (idempoten)** setiap kali server dijalankan (`initDatabase()` di `server/db.ts`):
- Menggunakan `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, dan pengecekan `PRAGMA table_info(...)` sebelum menambah kolom.
- Tidak menghapus atau mereset data lama yang sudah ada.
- `PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, dan `PRAGMA busy_timeout = 5000` selalu aktif.

**Prosedur aman sebelum memperbarui versi aplikasi:**
1. Jalankan backup terlebih dahulu: `npm run db:backup`.
2. Deploy versi terbaru dan restart server.
3. Periksa log startup dan pastikan `GET /api/health` mengembalikan `{"ok":true,"database":"ok"}`.

---

## 7. Cara Backup dan Restore Database

### Backup Manual (Online & Aman saat Server Aktif)
```bash
npm run db:backup
```
Skrip `scripts/backup-db.ts`:
- Menggunakan API backup online SQLite (`source.backup(...)`) sehingga aman dijalankan dalam mode WAL tanpa merusak data.
- Memverifikasi `PRAGMA integrity_check` dan `PRAGMA foreign_key_check` pada file backup.
- Menghapus backup lama otomatis sesuai `BACKUP_RETENTION_DAYS`.

### Jadwal Backup Otomatis (Contoh `cron` Linux harian pukul 02:00 WIB)
```cron
0 19 * * * cd /opt/sipkd && /usr/bin/npm run db:backup >> /var/log/sipkd-backup.log 2>&1
```
*(19:00 UTC = 02:00 WIB. Disarankan menyinkronkan isi `BACKUP_DIR` ke penyimpanan terpisah/off-site terenkripsi.)*

### Restore Database
> **Hentikan server terlebih dahulu** sebelum memulihkan database produksi.

```bash
# 1. Hentikan service aplikasi / docker compose stop sipkd
# 2. Jalankan restore:
npm run db:restore -- /var/lib/sipkd/backups/sipkd-backup-YYYYMMDD-HHMMSSZ.db
# 3. Nyalakan kembali service aplikasi
```
Skrip `scripts/restore-db.ts` otomatis:
1. Memvalidasi integritas file backup sumber sebelum melakukan perubahan apa pun.
2. Membuat cadangan pengaman `sipkd-pre-restore-*.db` dari database yang sedang ada.
3. Memulihkan file secara atomik dan memverifikasi ulang `integrity_check=ok`.

---

## 8. Cara Membangun APK Android

Aplikasi mobile **belum dipublikasikan di Play Store**. Konfigurasi sudah disiapkan di `apps/mobile/app.json`, `apps/mobile/app.config.ts`, dan `apps/mobile/eas.json`:
- **Nama aplikasi**: `SIPKD Kemenag`
- **Package ID Android**: `id.go.kemenag.jateng.sipkd`
- **Izin kamera**: Hanya `android.permission.CAMERA` (tanpa izin audio) khusus untuk scan QR Code.

Langkah build melalui **Expo EAS Build**:
```bash
cd apps/mobile
npm install
npm install -g eas-cli
eas login
# Build APK internal (uji lapangan / distribusi langsung)
EXPO_PUBLIC_API_URL=https://api-sipkd.example.go.id eas build --platform android --profile preview
# Build AAB untuk Google Play Console
EXPO_PUBLIC_API_URL=https://api-sipkd.example.go.id eas build --platform android --profile production
```

---

## 9. Cara Membangun Aplikasi iOS

Aplikasi mobile **belum dipublikasikan di App Store**. Konfigurasi iOS:
- **Bundle Identifier**: `id.go.kemenag.jateng.sipkd`
- **Izin kamera**: `NSCameraUsageDescription` khusus scan QR Code oleh petugas Satpam.

Langkah build (memerlukan akun **Apple Developer** aktif):
```bash
cd apps/mobile
eas build --platform ios --profile production
# Opsional unggah ke App Store Connect / TestFlight:
eas submit --platform ios --profile production
```

---

## 10. Langkah Deployment Production (Checklist)

1. Siapkan server Linux/container dengan volume persisten (`/var/lib/sipkd`).
2. Arahkan DNS domain/subdomain resmi (contoh: `sipkd.<domain-instansi>`) ke IP server.
3. Pasang Nginx/Caddy menggunakan template `deploy/nginx.conf.example` dan aktifkan sertifikat TLS (Let's Encrypt / CA resmi instansi).
4. Salin `.env.example` ke `.env` dan isi seluruh variabel produksi dengan nilai rahasia kuat (terutama `SCANNER_API_KEY`, `SUPER_ADMIN_DEFAULT_PASSWORD`, `ADMIN_DEFAULT_PASSWORD`).
5. Jalankan `docker compose up -d --build` (atau `npm run build && NODE_ENV=production npm run start`).
6. Verifikasi `https://<domain>/api/health` mengembalikan status `200` (`database: "ok"`).
7. Login sebagai **Super Admin**, segera ganti password awal, kelola akun **Admin** dan **Satpam** individual, serta verifikasi pendaftaran mandiri akun **Pegawai**.
8. Aktifkan cron backup harian dan uji restore berkala ke folder sementara.
9. Build APK/IPA dengan `EXPO_PUBLIC_API_URL=https://<domain>` dan lakukan uji kamera QR fisik di HP Android & iPhone.
10. Lakukan evaluasi dependensi berkala (`bun audit`). Catatan hasil audit saat ini: terdapat 5 peringatan transitif pada `exceljs` (`unzipper`, `glob`, `minimatch`, `uuid`) dan `vite-plugin-pwa` (`glob`, `minimatch`). Aplikasi ini hanya menggunakan `exceljs` untuk **menulis/ekspor** `.xlsx` (tidak pernah mengekstrak file upload `.xlsx`/`.zip` dari pengguna), namun tetap disarankan memantau pembaruan upstream secara berkala. Catatan tambahan: paket `multer` / `@types/multer` masih tercantum di `package.json` sebagai sisa fitur unggah surat yang sudah dihapus dan tidak lagi digunakan oleh server.
