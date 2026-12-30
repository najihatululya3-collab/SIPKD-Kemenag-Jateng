# SIPKD Kemenag Jawa Tengah

Sistem Informasi Peminjaman Kendaraan Dinas (SIPKD) untuk **Kantor Wilayah Kementerian Agama Provinsi Jawa Tengah**, terdiri dari:
- **Website (React + Vite + TypeScript + Tailwind CSS)** untuk Super Admin, Admin, Pegawai, dan Satpam.
- **Backend REST API (Express + TypeScript + SQLite `better-sqlite3`)** sebagai satu sumber data dan autentikasi bersama.
- **Aplikasi Mobile (`apps/mobile/`, React Native + Expo + TypeScript)** khusus **Pegawai** dan **Satpam**.

---

## Ketentuan & Konsep Sistem

- **Empat role resmi**: `super_admin`, `admin`, `pegawai`, dan `satpam` (dikenali & divalidasi di frontend, backend, middleware, dan database).
- **Pendaftaran & Verifikasi Akun**:
  - **Pegawai** dapat mendaftar mandiri melalui formulir *Daftar Akun Pegawai* (NIP & email unik, tidak dapat memilih/mengubah role). Status awal **Menunggu Verifikasi** dan belum dapat login sebelum disetujui Super Admin.
  - **Super Admin** memverifikasi pendaftaran Pegawai (setujui / tolak dengan alasan), serta menjadi satu-satunya role yang dapat membuat, mengedit, mengaktifkan/menonaktifkan, dan mereset kata sandi akun **Admin**, **Pegawai**, dan **Satpam**.
  - Tidak ada registrasi mandiri untuk **Admin**, **Super Admin**, maupun **Satpam**.
  - Penambahan/promosi **Super Admin tambahan** dinonaktifkan secara default (`ALLOW_SUPER_ADMIN_CREATION=false`) dan bila diaktifkan sementara mewajibkan `SUPER_ADMIN_SETUP_CODE` (min. 8 karakter) serta konfirmasi ulang kata sandi Super Admin aktif.
- **Pengajuan Peminjaman**:
  - Hanya melalui **formulir online** (tanpa unggah surat peminjaman, tanpa pembuatan surat otomatis, dan tanpa tanda tangan digital).
  - Pengajuan Pegawai wajib minimal **7 hari kalender** sebelum tanggal mulai (`Asia/Jakarta` / WIB), divalidasi di frontend dan backend.
  - Pemeriksaan otomatis bentrok jadwal dan periode perawatan kendaraan menggunakan transaksi SQLite `BEGIN IMMEDIATE`.
  - **Sopir bersifat opsional** (`needsDriver` default `false`, `driverName` opsional oleh Admin) dan konsisten di website, mobile, backend, database, dan Laporan Peminjaman.
- **Operasional Gerbang QR Code (Tanpa GPS)**:
  - Setiap kendaraan memiliki token QR unik untuk **Scan Keluar** dan **Scan Kembali**.
  - Petugas **Satpam** menggunakan akun individual untuk memindai QR Code (tanpa akun bersama dan tanpa pelacakan GPS).
  - Transaksi scan atomik mencegah scan ganda dan menjaga maksimal satu transaksi aktif per kendaraan.
- **Laporan & Rekapitulasi**:
  - Lima jenis laporan berbasis data asli SQLite: Peminjaman, Penggunaan Kendaraan, Aktivitas Satpam, Perawatan, dan Armada.
  - Mendukung ekspor **PDF**, **Excel (`.xlsx`)**, dan **CSV** tanpa tanda tangan digital pejabat.

---

## Menjalankan Proyek

### 1. Website & Backend Express
```bash
cp .env.example .env
npm install
npm run dev
```
Server berjalan pada `http://localhost:3000`.

### 2. Build & Pemeriksaan Tipe (Website/Backend)
```bash
npm run lint
npm run build
```

### 3. Aplikasi Mobile (`apps/mobile/`)
Lihat panduan lengkap di [`apps/mobile/README.md`](./apps/mobile/README.md).
```bash
cd apps/mobile
npm install
cp .env.example .env
npm run typecheck
npx expo start
```

### 4. Backup & Restore Database SQLite
```bash
# Backup online (aman saat server aktif dalam mode WAL)
npm run db:backup

# Restore (hentikan server terlebih dahulu)
npm run db:restore -- /path/ke/file-backup.db
```

---

## Catatan Arsitektur & Kompatibilitas

- **Tabel Legacy & BAST**: Tabel `bast_docs` beserta endpoint `/api/bast*` dan `/api/pegawai/bast*` tetap dipertahankan demi integritas data dan riwayat audit kendaraan yang sudah ada. Kolom legacy pada `loan_requests` (`submission_mode`, `surat_nomor`, `surat_file`, `surat_stored_name`, `surat_mime_type`, `signature_data`) tetap dipertahankan nullable/default (`'form_online'`, `'-'`, `NULL`) agar database lama dapat dibuka tanpa kehilangan data; alur pengajuan baru tidak menyimpan berkas surat maupun tanda tangan digital.
- **Deployment Produksi**: Panduan server, Docker, Nginx, TLS, environment variables, dan build APK/IPA tersedia di [`DEPLOYMENT.md`](./DEPLOYMENT.md).
