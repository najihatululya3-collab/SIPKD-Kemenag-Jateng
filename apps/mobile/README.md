# SIPKD Mobile (Android & iOS)

Aplikasi mobile resmi **SIPKD Kemenag Jateng** berbasis **React Native + Expo + TypeScript** yang terhubung langsung ke backend **Express + SQLite** yang sudah ada (tanpa backend atau database baru).

Aplikasi ini **khusus untuk peran Pegawai dan Satpam**. Akun **Admin** dan **Super Admin** ditolak oleh backend (`403 MOBILE_ROLE_FORBIDDEN`) dan diarahkan untuk login melalui website.

## Struktur Folder

```text
apps/mobile/
├── App.tsx                                 # Entry point & routing berbasis role
├── app.json                                # Konfigurasi Expo (Android, iOS, izin kamera & SecureStore)
├── babel.config.js                         # Konfigurasi Babel Expo
├── package.json                            # Dependensi aplikasi mobile (terpisah dari website)
├── tsconfig.json                           # Konfigurasi TypeScript mobile
├── .env.example                            # Template URL backend API per target perangkat
├── README.md                               # Panduan menjalankan & pengujian
└── src/
    ├── config/
    │   └── env.ts                          # Pembacaan EXPO_PUBLIC_API_URL (tanpa hardcode localhost)
    ├── theme/
    │   └── colors.ts                       # Palet warna SIPKD Kemenag (hijau tua, emas, netral)
    ├── types/
    │   └── index.ts                        # Kontrak TypeScript sesuai response API Express
    ├── services/
    │   ├── storage.ts                      # Penyimpanan token via Expo SecureStore (Keychain / Keystore)
    │   └── api.ts                          # HTTP client fetch + Bearer Token + header X-SIPKD-Client: mobile
    ├── context/
    │   └── AuthContext.tsx                 # Sesi login/logout & blokir role non-Pegawai/Satpam
    ├── components/
    │   └── ui.tsx                          # Komponen UI mobile & helper tanggal WIB
    ├── navigation/
    │   ├── PegawaiNavigator.tsx            # Navigasi tab bawah untuk Pegawai
    │   └── SatpamNavigator.tsx             # Navigasi tab bawah untuk Satpam
    └── screens/
        ├── LoginScreen.tsx                 # Login semua role yang diizinkan + daftar mandiri Pegawai + cek status
        ├── pegawai/
        │   ├── PegawaiHomeScreen.tsx       # Ringkasan & CTA pengajuan
        │   ├── PegawaiVehiclesScreen.tsx   # Daftar armada, status & jadwal bentrok
        │   ├── PegawaiAjukanScreen.tsx     # Form pengajuan (H-7 WIB, sopir opsional, tanpa upload/TTD)
        │   ├── PegawaiRiwayatScreen.tsx    # Riwayat, sopir, alasan penolakan, waktu scan & pembatalan
        │   └── PegawaiProfilScreen.tsx     # Info akun, ubah nomor HP, ganti password & logout
        └── satpam/
            ├── SatpamHomeScreen.tsx        # Ringkasan keluar/kembali/masih di luar + CTA scan
            ├── SatpamScanScreen.tsx        # Scanner kamera nyata (expo-camera) + fallback manual
            ├── SatpamScanResultModal.tsx   # Modal hasil scan dari waktu & validasi server
            ├── SatpamRiwayatScreen.tsx     # Riwayat scan dengan filter Semua/Keluar/Kembali/Gagal
            └── SatpamProfilScreen.tsx      # Info petugas, ganti password & logout
```

## Persiapan & Konfigurasi API

1. Pastikan backend website SIPKD (`server.ts`) sudah berjalan di port `3000` (atau server produksi HTTPS).
2. Jika aplikasi mobile dijalankan dari origin tambahan (misalnya Expo Web / tunnel), tambahkan origin tersebut ke variabel `ALLOWED_CORS_ORIGINS` pada `.env` root backend (dipisahkan koma).
3. Masuk ke folder aplikasi mobile dan install dependensi:

```bash
cd apps/mobile
npm install
```

4. Salin `.env.example` menjadi `.env`:

```bash
cp .env.example .env
```

5. Atur `EXPO_PUBLIC_API_URL` sesuai perangkat pengujian:

| Target Pengujian | Nilai `EXPO_PUBLIC_API_URL` |
| --- | --- |
| Android Emulator | `http://10.0.2.2:3000` |
| iOS Simulator (macOS) | `http://127.0.0.1:3000` |
| HP Android / iPhone Fisik (1 Wi-Fi) | `http://<IP_LAN_KOMPUTER>:3000` (contoh: `http://192.168.1.25:3000`) |
| Produksi | `https://sipkd.kemenagjateng.example.id` |

> Pastikan firewall komputer mengizinkan koneksi masuk ke port `3000` saat menguji dengan HP fisik melalui Wi-Fi yang sama.

## Menjalankan Aplikasi

```bash
cd apps/mobile
npx expo start
```

Untuk pengecekan tipe TypeScript khusus aplikasi mobile:

```bash
cd apps/mobile
npm run typecheck
```

## Cara Uji di Android

1. **Android Emulator**: Jalankan emulator dari Android Studio, pastikan `EXPO_PUBLIC_API_URL=http://10.0.2.2:3000`, lalu jalankan `npx expo start --android`.
2. **HP Android Fisik**: Pasang aplikasi **Expo Go** dari Play Store, hubungkan HP ke Wi-Fi yang sama dengan komputer, set `EXPO_PUBLIC_API_URL=http://<IP_LAN_KOMPUTER>:3000`, lalu pindai QR Metro Bundler.
3. **Build APK/AAB**: Gunakan **EAS Build** (`npx eas build --platform android`).
4. **Catatan Kamera**: Emulator Android kadang tidak memiliki kamera belakang fisik; untuk uji QR Code nyata gunakan HP Android fisik dan berikan izin kamera saat diminta (atau gunakan tombol **Input Kode QR Manual** sebagai cadangan).

## Cara Uji di iOS

1. **iOS Simulator (khusus macOS + Xcode)**: Set `EXPO_PUBLIC_API_URL=http://127.0.0.1:3000`, lalu jalankan `npx expo start --ios`.
2. **iPhone Fisik**: Pasang aplikasi **Expo Go** dari App Store, hubungkan iPhone ke Wi-Fi yang sama dengan komputer, set `EXPO_PUBLIC_API_URL=http://<IP_LAN_KOMPUTER>:3000`, lalu pindai QR Metro Bundler.
3. **Build IPA**: Gunakan **EAS Build** (`npx eas build --platform ios`) dengan akun Apple Developer untuk distribusi internal/TestFlight/App Store.
4. **Catatan Izin**: `NSCameraUsageDescription` sudah dikonfigurasi di `app.json` melalui plugin `expo-camera`. `usesCleartextTraffic` (Android) dan `NSAllowsLocalNetworking` (iOS) **nonaktif secara default** dan hanya diaktifkan secara dinamis melalui `app.config.ts` ketika `EXPO_PUBLIC_ALLOW_HTTP=true` saat pengembangan lokal/LAN.

## API Backend yang Digunakan

- Autentikasi & Pendaftaran Pegawai: `POST /api/auth/login` (`client: 'mobile'`), `POST /api/auth/register` (khusus Pegawai, menunggu verifikasi Super Admin), `POST /api/auth/registration-status`, `GET /api/auth/me`, `POST /api/auth/logout`, `POST /api/auth/change-password`
- Pegawai: `GET /api/pegawai/bootstrap`, `GET /api/pegawai/vehicles/check-availability`, `POST /api/pegawai/requests` (termasuk opsi `needsDriver` opsional), `PATCH /api/pegawai/requests/:id/cancel`, `PUT /api/pegawai/profile`
- Satpam: `GET /api/satpam/bootstrap`, `POST /api/satpam/scan`

Seluruh permintaan dari aplikasi mobile menyertakan header `X-SIPKD-Client: mobile` dan `Authorization: Bearer <token>`.

## Catatan Implementasi

- Token sesi disimpan secara aman menggunakan **Expo SecureStore** (Android Keystore / iOS Keychain), dengan fallback sementara `sessionStorage` hanya jika dibuka via Expo Web preview. Token lokal otomatis dihapus apabila server mengembalikan `401`.
- Opsi **sopir bersifat opsional** (`needsDriver` default `false`, `driverName` diisi opsional oleh Admin saat menyetujui) dan konsisten antara website, aplikasi mobile, backend, database SQLite (`loan_requests.needs_driver`, `loan_requests.driver_name`), serta Laporan Peminjaman.
- Aplikasi **tidak** menggunakan GPS, unggah surat peminjaman, surat otomatis, maupun tanda tangan digital.
