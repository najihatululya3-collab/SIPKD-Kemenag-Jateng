import { db } from '../db.ts';
import { employeesRepo } from '../repositories/employeesRepo.ts';
import { gateLogsRepo } from '../repositories/gateLogsRepo.ts';
import { maintenanceRepo } from '../repositories/maintenanceRepo.ts';
import { requestsRepo } from '../repositories/requestsRepo.ts';
import { settingsRepo } from '../repositories/settingsRepo.ts';
import { usageTransactionsRepo } from '../repositories/usageTransactionsRepo.ts';
import { vehiclesRepo } from '../repositories/vehiclesRepo.ts';
import type { GateScanResponse } from '../../src/types.ts';

export type GateScanMode = 'auto' | 'keluar' | 'kembali';

export interface GateScanInput {
  qrToken: string;
  mode?: GateScanMode;
  scannerDevice?: string;
  officerId?: string | null;
  officerUsername?: string | null;
  officer?: string;
  odometer?: number | string;
  fuelLevel?: string;
  source?: 'physical_scanner' | 'satpam_camera' | 'localhost_simulator';
}

function formatWibTime(date: Date): { timeShort: string; timeFull: string; lastScan: string } {
  const hhmm = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  })
    .format(date)
    .replace('.', ':');

  const datePart = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(date);

  return {
    timeShort: `${hhmm} WIB`,
    timeFull: `${datePart}, ${hhmm} WIB`,
    lastScan: `Hari ini, ${hhmm} WIB`,
  };
}

function formatOdometer(km: number): string {
  return `${Math.max(0, Math.round(km)).toLocaleString('id-ID')} km`;
}

function parseOdometerInput(input: number | string | undefined, fallback: number): number {
  if (typeof input === 'number' && Number.isFinite(input) && input >= 0) {
    return Math.round(input);
  }
  if (typeof input === 'string' && input.trim().length > 0) {
    const digits = input.replace(/[^\d]/g, '');
    if (digits) {
      const parsed = Number(digits);
      if (Number.isFinite(parsed) && parsed >= 0) return parsed;
    }
  }
  return fallback;
}

/**
 * Shared atomic gate scanner engine used by:
 * - POST /api/satpam/scan (Satpam mobile/web camera scanner secured via session auth)
 * - POST /api/gate/scan (physical USB/gate scanner secured via X-Scanner-API-Key)
 * - POST /api/gate/simulate-scan (Admin simulator secured via session auth)
 *
 * Uses SQLite BEGIN IMMEDIATE transaction to serialize concurrent double-scans
 * and enforce at most one active usage transaction per vehicle.
 */
export function processGateScan(input: GateScanInput): GateScanResponse {
  const token = (input.qrToken || '').trim().toUpperCase();
  const mode: GateScanMode =
    input.mode === 'keluar' || input.mode === 'kembali' ? input.mode : 'auto';
  const now = new Date();
  const nowIso = now.toISOString();
  const { timeShort, timeFull, lastScan } = formatWibTime(now);

  const isSim = input.source === 'localhost_simulator';
  const isCamera = input.source === 'satpam_camera';
  const scannerDevice =
    (input.scannerDevice || '').trim() ||
    (isCamera
      ? 'Kamera QR Mobile/Web Satpam'
      : isSim
      ? 'Simulasi Scanner USB (Admin)'
      : 'Pos Gerbang Utama (Scanner #01)');
  const officerId = input.officerId ? String(input.officerId).trim() : 'sistem-scanner';
  const officerUsername = input.officerUsername ? String(input.officerUsername).trim() : null;
  const officer =
    (input.officer || '').trim() || (isSim ? 'Admin (Simulasi)' : 'Sistem Scanner Otomatis');
  const fuelLevel = (input.fuelLevel || '').trim() || '3/4 Tangki';

  const runTx = db.transaction((): GateScanResponse => {
    if (!token) {
      return {
        status: 'REJECTED',
        title: 'Token QR Kosong',
        message: 'Arahkan kamera ke kode QR kendaraan atau masukkan token QR terlebih dahulu.',
        vehicle: null,
        log: null,
        usageTransaction: null,
      };
    }

    // 1. Match qr_token to vehicles
    const vehicle = vehiclesRepo.findByQrToken(token);
    if (!vehicle) {
      const anomalyLog = gateLogsRepo.append({
        vehicleId: null,
        loanRequestId: null,
        scannedAt: nowIso,
        timeShort,
        timeFull,
        vehicleName: 'QR Tidak Terdaftar',
        plate: '-',
        borrower: '-',
        officerId,
        officerUsername,
        officer,
        scannerDevice,
        direction: 'anomali',
        outcome: 'REJECTED',
        odometer: '-',
        fuelLevel: '-',
        qrToken: token,
        note: `Scan gagal: Kode QR "${token}" tidak terdaftar pada database armada.`,
      });

      return {
        status: 'REJECTED',
        title: 'Ditolak — QR Tidak Terdaftar',
        message: `Kode QR "${token}" tidak cocok dengan kendaraan mana pun. Kejadian dicatat pada riwayat scan.`,
        vehicle: null,
        log: anomalyLog,
        usageTransaction: null,
      };
    }

    // 1b. Reject inactive/decommissioned vehicles
    if (vehicle.active === false) {
      const anomalyLog = gateLogsRepo.append({
        vehicleId: vehicle.id,
        loanRequestId: null,
        scannedAt: nowIso,
        timeShort,
        timeFull,
        vehicleName: vehicle.name,
        plate: vehicle.plate,
        borrower: '-',
        officerId,
        officerUsername,
        officer,
        scannerDevice,
        direction: 'anomali',
        outcome: 'REJECTED',
        odometer: formatOdometer(vehicle.odometer),
        fuelLevel: '-',
        qrToken: vehicle.qrToken,
        note: `Scan ditolak: Kendaraan ${vehicle.plate} sudah dinonaktifkan sehingga QR tidak berlaku.`,
      });

      return {
        status: 'REJECTED',
        title: 'Ditolak — Kendaraan Nonaktif',
        message: `${vehicle.name} (${vehicle.plate}) sudah dinonaktifkan dan tidak dapat digunakan untuk transaksi keluar/masuk.`,
        vehicle,
        log: anomalyLog,
        usageTransaction: null,
      };
    }

    const nextOdometer = parseOdometerInput(input.odometer, vehicle.odometer);
    const activeTx = usageTransactionsRepo.findActiveByVehicleId(vehicle.id);

    // 2. Anti double-scan cooldown check (only against recent valid scans)
    const settings = settingsRepo.get();
    const cooldownSeconds = Math.max(60, (settings.scanCooldownMinutes || 3) * 60);
    if (vehicle.lastScanAt) {
      const lastScanMs = new Date(vehicle.lastScanAt).getTime();
      if (Number.isFinite(lastScanMs)) {
        const elapsedSeconds = Math.floor((now.getTime() - lastScanMs) / 1000);
        if (elapsedSeconds >= 0 && elapsedSeconds < cooldownSeconds) {
          const remaining = cooldownSeconds - elapsedSeconds;
          const mins = Math.floor(remaining / 60);
          const secs = remaining % 60;
          const remainingLabel = mins > 0 ? `${mins} menit ${secs} detik` : `${secs} detik`;
          return {
            status: 'IGNORED_COOLDOWN',
            title: 'Diabaikan — Masa Jeda Cooldown',
            message: `${vehicle.name} (${vehicle.plate}) baru saja dipindai. Tunggu ${remainingLabel} untuk mencegah scan ganda.`,
            cooldownRemainingSeconds: remaining,
            vehicle,
            log: null,
            usageTransaction: activeTx,
          };
        }
      }
    }

    // Decide flow: explicit mode takes precedence; 'auto' follows active transaction / status
    const isCurrentlyOut = Boolean(activeTx) || vehicle.status === 'dipinjam';
    const wantCheckin = mode === 'kembali' || (mode === 'auto' && isCurrentlyOut);

    // 3. CHECK-IN (KEMBALI) FLOW
    if (wantCheckin) {
      if (!activeTx && vehicle.status !== 'dipinjam') {
        const anomalyLog = gateLogsRepo.append({
          vehicleId: vehicle.id,
          loanRequestId: null,
          scannedAt: nowIso,
          timeShort,
          timeFull,
          vehicleName: vehicle.name,
          plate: vehicle.plate,
          borrower: '-',
          officerId,
          officerUsername,
          officer,
          scannerDevice,
          direction: 'anomali',
          outcome: 'REJECTED',
          odometer: formatOdometer(nextOdometer),
          fuelLevel,
          qrToken: vehicle.qrToken,
          note: 'Scan kembali ditolak: Kendaraan belum tercatat keluar dan tidak memiliki transaksi pemakaian aktif.',
        });

        return {
          status: 'REJECTED',
          title: 'Ditolak — Tidak Ada Transaksi Aktif',
          message: `${vehicle.name} (${vehicle.plate}) belum tercatat keluar atau tidak memiliki transaksi peminjaman aktif. Status tidak diubah.`,
          vehicle,
          log: anomalyLog,
          usageTransaction: null,
        };
      }

      const closedTx = activeTx
        ? usageTransactionsRepo.closeCheckin(activeTx.id, {
            checkinAt: nowIso,
            checkinOfficerId: officerId,
            checkinOfficerName: officer,
          })
        : null;

      const linkedLoanId = activeTx?.loanRequestId ?? null;
      const activeLoan = linkedLoanId
        ? requestsRepo.findById(linkedLoanId)
        : requestsRepo.findLatestApprovedForReturn(vehicle.id);

      if (activeLoan && activeLoan.status === 'disetujui') {
        requestsRepo.updateStatus(
          activeLoan.id,
          'selesai',
          activeLoan.adminNote
            ? `${activeLoan.adminNote} · Selesai via scan kembali ${timeShort}.`
            : `Dikembalikan via scan gerbang ${timeShort}.`
        );
      }

      const hasActiveMaint = maintenanceRepo.findActiveByVehicleId(vehicle.id).length > 0;
      const nextStatus =
        vehicle.status === 'perawatan' || hasActiveMaint ? 'perawatan' : 'tersedia';
      vehiclesRepo.updateAfterGateScan(vehicle.id, {
        status: nextStatus,
        lastScan,
        lastScanAt: nowIso,
        odometer: nextOdometer,
        note: nextStatus === 'perawatan' ? vehicle.note : null,
      });
      vehiclesRepo.syncTodayBookingStatuses();
      const updatedVehicle = vehiclesRepo.findById(vehicle.id)!;

      const borrowerName =
        activeTx?.borrower || activeLoan?.employeeName || 'Pengembalian Kendaraan Dinas';

      const returnLog = gateLogsRepo.append({
        vehicleId: vehicle.id,
        loanRequestId: activeLoan?.id ?? linkedLoanId,
        scannedAt: nowIso,
        timeShort,
        timeFull,
        vehicleName: vehicle.name,
        plate: vehicle.plate,
        borrower: borrowerName,
        officerId,
        officerUsername,
        officer,
        scannerDevice,
        direction: 'masuk',
        outcome: 'VALID_KEMBALI',
        odometer: formatOdometer(nextOdometer),
        fuelLevel,
        qrToken: vehicle.qrToken,
        note: closedTx
          ? `Scan kembali valid · Transaksi ${closedTx.id} ditutup${
              activeLoan ? ` (#${activeLoan.id})` : ''
            }.`
          : activeLoan
          ? `Scan kembali valid · Pengajuan #${activeLoan.id} selesai.`
          : 'Scan kembali valid · Unit kembali ke pool.',
      });

      return {
        status: 'VALID_KEMBALI',
        title: 'Valid — Kendaraan KEMBALI',
        message: `${vehicle.name} (${vehicle.plate}) berhasil tercatat KEMBALI ke pool. Status unit kini ${
          nextStatus === 'perawatan'
            ? 'Perawatan'
            : updatedVehicle.isBookedToday
            ? 'Tersedia (Ada Booking Hari Ini)'
            : 'Tersedia'
        }.`,
        vehicle: updatedVehicle,
        log: returnLog,
        usageTransaction: closedTx,
      };
    }

    // 4. CHECK-OUT (KELUAR) FLOW
    const activeMaintRecords = maintenanceRepo.findActiveByVehicleId(vehicle.id);
    if (vehicle.status === 'perawatan' || activeMaintRecords.length > 0) {
      const anomalyLog = gateLogsRepo.append({
        vehicleId: vehicle.id,
        loanRequestId: null,
        scannedAt: nowIso,
        timeShort,
        timeFull,
        vehicleName: vehicle.name,
        plate: vehicle.plate,
        borrower: '-',
        officerId,
        officerUsername,
        officer,
        scannerDevice,
        direction: 'anomali',
        outcome: 'REJECTED',
        odometer: formatOdometer(nextOdometer),
        fuelLevel,
        qrToken: vehicle.qrToken,
        note: 'Scan keluar ditolak: Kendaraan sedang dalam masa perawatan/servis.',
      });

      return {
        status: 'REJECTED',
        title: 'Ditolak — Unit Dalam Perawatan',
        message: `${vehicle.name} (${vehicle.plate}) sedang dalam status Perawatan/Servis dan tidak boleh keluar gerbang.`,
        vehicle,
        log: anomalyLog,
        usageTransaction: null,
      };
    }

    if (activeTx || vehicle.status === 'dipinjam') {
      const anomalyLog = gateLogsRepo.append({
        vehicleId: vehicle.id,
        loanRequestId: activeTx?.loanRequestId ?? null,
        scannedAt: nowIso,
        timeShort,
        timeFull,
        vehicleName: vehicle.name,
        plate: vehicle.plate,
        borrower: activeTx?.borrower || '-',
        officerId,
        officerUsername,
        officer,
        scannerDevice,
        direction: 'anomali',
        outcome: 'REJECTED',
        odometer: formatOdometer(nextOdometer),
        fuelLevel,
        qrToken: vehicle.qrToken,
        note: `Scan keluar ditolak: Kendaraan sudah memiliki transaksi aktif${
          activeTx ? ` (${activeTx.id})` : ''
        } / sedang dipinjam.`,
      });

      return {
        status: 'REJECTED',
        title: 'Ditolak — Kendaraan Masih Dipinjam',
        message: `${vehicle.name} (${vehicle.plate}) sudah tercatat keluar${
          activeTx ? ` atas nama ${activeTx.borrower}` : ''
        }. Gunakan mode Scan Kembali saat unit kembali.`,
        vehicle,
        log: anomalyLog,
        usageTransaction: activeTx,
      };
    }

    // Check for active approved booking (includes 60-minute early check-out grace window)
    const activeBooking = requestsRepo.findActiveApprovedForCheckout(vehicle.id, nowIso);
    if (!activeBooking) {
      const anomalyLog = gateLogsRepo.append({
        vehicleId: vehicle.id,
        loanRequestId: null,
        scannedAt: nowIso,
        timeShort,
        timeFull,
        vehicleName: vehicle.name,
        plate: vehicle.plate,
        borrower: '-',
        officerId,
        officerUsername,
        officer,
        scannerDevice,
        direction: 'anomali',
        outcome: 'REJECTED',
        odometer: formatOdometer(nextOdometer),
        fuelLevel,
        qrToken: vehicle.qrToken,
        note: 'Scan keluar ditolak: Tidak ditemukan pengajuan disetujui yang sesuai jadwal aktif saat ini (toleransi 60 menit sebelum mulai).',
      });

      return {
        status: 'REJECTED',
        title: 'Ditolak — Tidak Ada Jadwal Disetujui',
        message: `${vehicle.name} (${vehicle.plate}) tidak memiliki pengajuan peminjaman disetujui yang aktif saat ini. Status kendaraan tidak diubah.`,
        vehicle,
        log: anomalyLog,
        usageTransaction: null,
      };
    }

    // Valid checkout — create single active usage_transaction & mark vehicle dipinjam
    const createdTx = usageTransactionsRepo.createCheckout({
      vehicleId: vehicle.id,
      vehicleName: vehicle.name,
      plate: vehicle.plate,
      loanRequestId: activeBooking.id,
      borrower: activeBooking.employeeName,
      checkoutAt: nowIso,
      checkoutOfficerId: officerId,
      checkoutOfficerName: officer,
    });

    const updatedVehicle = vehiclesRepo.updateAfterGateScan(vehicle.id, {
      status: 'dipinjam',
      lastScan,
      lastScanAt: nowIso,
      odometer: nextOdometer,
      note: `${activeBooking.employeeName} · ${activeBooking.destination}`,
    })!;

    employeesRepo.incrementLoanCountByNip(activeBooking.nip);

    const checkoutLog = gateLogsRepo.append({
      vehicleId: vehicle.id,
      loanRequestId: activeBooking.id,
      scannedAt: nowIso,
      timeShort,
      timeFull,
      vehicleName: vehicle.name,
      plate: vehicle.plate,
      borrower: activeBooking.employeeName,
      officerId,
      officerUsername,
      officer,
      scannerDevice,
      direction: 'keluar',
      outcome: 'VALID_KELUAR',
      odometer: formatOdometer(nextOdometer),
      fuelLevel,
      qrToken: vehicle.qrToken,
      note: `Scan keluar valid · Transaksi ${createdTx.id} dibuat sesuai #${activeBooking.id} (${activeBooking.destination}).`,
    });

    return {
      status: 'VALID_KELUAR',
      title: 'Valid — Kendaraan KELUAR',
      message: `${vehicle.name} (${vehicle.plate}) berhasil tercatat KELUAR untuk ${activeBooking.employeeName} (#${activeBooking.id}).`,
      vehicle: updatedVehicle,
      log: checkoutLog,
      usageTransaction: createdTx,
    };
  });

  // SQLite BEGIN IMMEDIATE prevents concurrent race conditions on duplicate scans
  return runTx.immediate();
}
