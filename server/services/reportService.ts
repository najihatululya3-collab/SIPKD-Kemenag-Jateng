import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib';
import ExcelJS from 'exceljs';
import { requestsRepo } from '../repositories/requestsRepo.ts';
import { usageTransactionsRepo } from '../repositories/usageTransactionsRepo.ts';
import { gateLogsRepo } from '../repositories/gateLogsRepo.ts';
import { maintenanceRepo } from '../repositories/maintenanceRepo.ts';
import { vehiclesRepo } from '../repositories/vehiclesRepo.ts';
import { employeesRepo } from '../repositories/employeesRepo.ts';
import type {
  ReportChartItem,
  ReportColumnDef,
  ReportFilterOptionOfficer,
  ReportFilterParams,
  ReportPayload,
  ReportSummaryMetric,
  ReportType,
} from '../../src/types.ts';

const INSTITUTION_NAME = 'Kementerian Agama Provinsi Jawa Tengah';
const SYSTEM_NAME = 'Sistem Informasi Peminjaman Kendaraan Dinas (SIPKD)';

const VALID_REPORT_TYPES = new Set<ReportType>([
  'peminjaman',
  'penggunaan',
  'satpam',
  'perawatan',
  'armada',
]);

const WIB_DATE_FMT = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const WIB_DATE_TIME_FMT = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const WIB_TIME_FMT = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function formatDateWib(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return WIB_DATE_FMT.format(d);
}

function formatDateTimeWib(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${WIB_DATE_TIME_FMT.format(d)} WIB`;
}

function formatTimeWib(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${WIB_TIME_FMT.format(d)} WIB`;
}

function formatCalendarDate(ymd: string | null | undefined): string {
  if (!ymd) return '-';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd;
  const d = new Date(`${ymd}T00:00:00+07:00`);
  if (Number.isNaN(d.getTime())) return ymd;
  return WIB_DATE_FMT.format(d);
}

function formatDuration(startIso: string, endIso: string | null): string {
  const startMs = new Date(startIso).getTime();
  if (Number.isNaN(startMs)) return '-';
  const isOngoing = !endIso;
  const endMs = endIso ? new Date(endIso).getTime() : Date.now();
  if (Number.isNaN(endMs) || endMs < startMs) return '-';
  const totalMinutes = Math.floor((endMs - startMs) / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days} hari`);
  if (hours > 0) parts.push(`${hours} jam`);
  if (days === 0 && (minutes > 0 || parts.length === 0)) parts.push(`${minutes} mnt`);
  return isOngoing ? `${parts.join(' ')} (berjalan)` : parts.join(' ');
}

function parseWibDayStartMs(ymd?: string): number | null {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const ms = Date.parse(`${ymd}T00:00:00.000+07:00`);
  return Number.isNaN(ms) ? null : ms;
}

function parseWibDayEndMs(ymd?: string): number | null {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const ms = Date.parse(`${ymd}T23:59:59.999+07:00`);
  return Number.isNaN(ms) ? null : ms;
}

function isIsoInDateRange(
  iso: string | null | undefined,
  startMs: number | null,
  endMs: number | null
): boolean {
  if (startMs === null && endMs === null) return true;
  if (!iso) return false;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return false;
  if (startMs !== null && ms < startMs) return false;
  if (endMs !== null && ms > endMs) return false;
  return true;
}

function isCalendarRangeOverlapping(
  itemStart: string,
  itemEnd: string,
  filterStart?: string,
  filterEnd?: string
): boolean {
  if (!filterStart && !filterEnd) return true;
  if (filterStart && itemEnd < filterStart) return false;
  if (filterEnd && itemStart > filterEnd) return false;
  return true;
}

function cleanText(raw: unknown, maxLen = 120): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLen);
}

function sanitizePdfText(input: string): string {
  // Replace non-WinAnsi glyphs so pdf-lib Helvetica never throws
  return (input || '')
    .replace(/\u2013|\u2014/g, '-')
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201c|\u201d/g, '"')
    .replace(/\u2022|\u00b7/g, '|')
    .replace(/\u00a0/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
}

function requestStatusLabel(status: string): string {
  switch (status) {
    case 'menunggu':
      return 'Menunggu';
    case 'disetujui':
      return 'Disetujui';
    case 'ditolak':
      return 'Ditolak';
    case 'dibatalkan':
      return 'Dibatalkan';
    case 'selesai':
      return 'Selesai';
    default:
      return status;
  }
}

function maintenanceStatusLabel(status: string): string {
  switch (status) {
    case 'terjadwal':
      return 'Terjadwal';
    case 'berlangsung':
      return 'Berlangsung';
    case 'selesai':
      return 'Selesai';
    default:
      return status;
  }
}

function vehicleCategoryLabel(category: string): string {
  switch (category) {
    case 'mpv':
      return 'MPV';
    case 'suv':
      return 'SUV';
    case 'minibus':
      return 'Minibus';
    default:
      return category.toUpperCase();
  }
}

function vehicleStatusLabel(status: string, active = true): string {
  if (!active) return 'Nonaktif';
  switch (status) {
    case 'tersedia':
      return 'Tersedia';
    case 'dipinjam':
      return 'Sedang Dipinjam';
    case 'perawatan':
      return 'Dalam Perawatan';
    case 'dibooking_hari_ini':
      return 'Dibooking Hari Ini';
    default:
      return status;
  }
}

function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

export function parseAndValidateReportFilters(query: Record<string, unknown>):
  | { ok: true; filters: ReportFilterParams }
  | { ok: false; error: string; message: string } {
  const rawType = cleanText(query.type, 32) || 'peminjaman';
  if (!VALID_REPORT_TYPES.has(rawType as ReportType)) {
    return {
      ok: false,
      error: 'INVALID_REPORT_TYPE',
      message: 'Jenis laporan tidak valid. Pilih salah satu dari 5 jenis laporan yang tersedia.',
    };
  }

  const startDate = cleanText(query.startDate, 20);
  const endDate = cleanText(query.endDate, 20);

  if (startDate && !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
    return {
      ok: false,
      error: 'INVALID_DATE_RANGE',
      message: 'Format tanggal awal tidak valid (gunakan YYYY-MM-DD).',
    };
  }
  if (endDate && !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    return {
      ok: false,
      error: 'INVALID_DATE_RANGE',
      message: 'Format tanggal akhir tidak valid (gunakan YYYY-MM-DD).',
    };
  }
  if (startDate && endDate && startDate > endDate) {
    return {
      ok: false,
      error: 'INVALID_DATE_RANGE',
      message: 'Tanggal awal tidak boleh lebih lambat daripada tanggal akhir.',
    };
  }

  return {
    ok: true,
    filters: {
      type: rawType as ReportType,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      vehicleId: cleanText(query.vehicleId, 64) || undefined,
      employee: cleanText(query.employee, 120) || undefined,
      officer: cleanText(query.officer, 120) || undefined,
      status: cleanText(query.status, 40) || undefined,
    },
  };
}

function buildPeriodLabel(type: ReportType, startDate?: string, endDate?: string): string {
  if (type === 'armada') {
    return 'Data Armada Terkini (Semua Periode)';
  }
  if (startDate && endDate) {
    return `${formatCalendarDate(startDate)} s.d. ${formatCalendarDate(endDate)}`;
  }
  if (startDate) {
    return `Sejak ${formatCalendarDate(startDate)}`;
  }
  if (endDate) {
    return `Hingga ${formatCalendarDate(endDate)}`;
  }
  return 'Semua Periode';
}

function buildFilterOptions() {
  const allVehicles = vehiclesRepo.findAll();
  const allRequests = requestsRepo.findAll();
  const allTransactions = usageTransactionsRepo.findAll(1000);
  const allLogs = gateLogsRepo.findAll(1000);
  const allEmployees = employeesRepo.findAll();

  const employeeSet = new Set<string>();
  for (const r of allRequests) {
    if (r.employeeName) employeeSet.add(r.employeeName);
  }
  for (const tx of allTransactions) {
    if (tx.borrower) employeeSet.add(tx.borrower);
  }

  const officerMap = new Map<string, string>();
  for (const emp of allEmployees) {
    if (emp.role === 'satpam') {
      officerMap.set(`id:${emp.id}`, emp.username ? `${emp.name} (@${emp.username})` : emp.name);
    }
  }
  for (const log of allLogs) {
    if (log.officerId) {
      const key = `id:${log.officerId}`;
      if (!officerMap.has(key)) {
        officerMap.set(
          key,
          log.officerUsername ? `${log.officer} (@${log.officerUsername})` : log.officer
        );
      }
    } else if (log.officer && log.officer !== '-') {
      const key = `name:${log.officer}`;
      if (!officerMap.has(key)) {
        officerMap.set(key, log.officer);
      }
    }
  }

  const officers: ReportFilterOptionOfficer[] = Array.from(officerMap.entries())
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, 'id-ID'));

  return {
    vehicles: allVehicles.map((v) => ({
      id: v.id,
      label: `${v.plate} - ${v.name}`,
      plate: v.plate,
    })),
    employees: Array.from(employeeSet).sort((a, b) => a.localeCompare(b, 'id-ID')),
    officers,
  };
}

function buildFilterSummaryText(
  filters: ReportFilterParams,
  filterOptions: ReportPayload['filterOptions']
): string {
  const parts: string[] = [];
  if (filters.vehicleId) {
    const v = filterOptions.vehicles.find((item) => item.id === filters.vehicleId);
    parts.push(`Kendaraan: ${v ? v.label : filters.vehicleId}`);
  }
  if (filters.employee) {
    parts.push(`Pegawai: ${filters.employee}`);
  }
  if (filters.officer) {
    const o = filterOptions.officers.find((item) => item.value === filters.officer);
    parts.push(`Satpam: ${o ? o.label : filters.officer}`);
  }
  if (filters.status) {
    parts.push(`Status: ${filters.status}`);
  }
  return parts.length > 0 ? parts.join(' | ') : 'Tanpa filter tambahan';
}

export function buildReportPayload(filters: ReportFilterParams): ReportPayload {
  const generatedAt = new Date().toISOString();
  const generatedAtLabel = formatDateTimeWib(generatedAt);
  const periodLabel = buildPeriodLabel(filters.type, filters.startDate, filters.endDate);
  const startMs = parseWibDayStartMs(filters.startDate);
  const endMs = parseWibDayEndMs(filters.endDate);
  const filterOptions = buildFilterOptions();

  let title = '';
  let subtitle = '';
  let columns: ReportColumnDef[] = [];
  let rows: Record<string, string>[] = [];
  let summary: ReportSummaryMetric[] = [];
  let chart: ReportPayload['chart'] = null;

  if (filters.type === 'peminjaman') {
    title = 'Laporan Peminjaman Kendaraan Dinas';
    subtitle = 'Rekapitulasi pengajuan peminjaman kendaraan beserta status persetujuan';
    columns = [
      { key: 'id', label: 'No. Pengajuan', widthWeight: 1.1 },
      { key: 'employeeName', label: 'Nama Pegawai', widthWeight: 1.5 },
      { key: 'vehicleName', label: 'Kendaraan', widthWeight: 1.4 },
      { key: 'plate', label: 'No. Polisi', widthWeight: 0.9 },
      { key: 'createdAt', label: 'Tgl. Pengajuan', widthWeight: 1.0 },
      { key: 'schedule', label: 'Jadwal Peminjaman', widthWeight: 1.5 },
      { key: 'purpose', label: 'Tujuan & Keperluan', widthWeight: 1.7 },
      { key: 'driver', label: 'Sopir', widthWeight: 1.0 },
      { key: 'status', label: 'Status', widthWeight: 0.9 },
      { key: 'rejectionReason', label: 'Alasan Penolakan', widthWeight: 1.3 },
    ];

    const raw = dedupeById(requestsRepo.findAll()).filter((r) => {
      if (filters.vehicleId && r.vehicleId !== filters.vehicleId) return false;
      if (filters.employee && r.employeeName.toLowerCase() !== filters.employee.toLowerCase()) {
        return false;
      }
      if (filters.status && r.status !== filters.status) return false;
      if (startMs !== null || endMs !== null) {
        const createdInRange = isIsoInDateRange(r.createdAt, startMs, endMs);
        const scheduleInRange = isIsoInDateRange(r.startDatetime, startMs, endMs);
        if (!createdInRange && !scheduleInRange) return false;
      }
      return true;
    });

    const approved = raw.filter((r) => r.status === 'disetujui').length;
    const rejected = raw.filter((r) => r.status === 'ditolak').length;
    const pending = raw.filter((r) => r.status === 'menunggu').length;
    const completed = raw.filter((r) => r.status === 'selesai').length;
    const cancelled = raw.filter((r) => r.status === 'dibatalkan').length;

    rows = raw.map((r) => ({
      id: r.id,
      employeeName: r.employeeName,
      vehicleName: r.vehicleName,
      plate: r.plate,
      createdAt: formatDateWib(r.createdAt),
      schedule: r.scheduleLabel || `${formatDateTimeWib(r.startDatetime)} - ${formatDateTimeWib(r.endDatetime)}`,
      purpose:
        r.keperluan && r.keperluan !== r.destination
          ? `${r.destination} - ${r.keperluan}`
          : r.destination,
      driver: r.needsDriver
        ? r.driverName
          ? `Ya (${r.driverName})`
          : 'Ya (Belum ditugaskan)'
        : 'Tanpa sopir',
      status: requestStatusLabel(r.status),
      rejectionReason: r.status === 'ditolak' ? r.rejectionReason || '-' : '-',
    }));

    summary = [
      { label: 'Total Pengajuan', value: raw.length, tone: 'neutral' },
      { label: 'Disetujui', value: approved, tone: 'green' },
      { label: 'Menunggu', value: pending, tone: 'gold' },
      { label: 'Ditolak', value: rejected, tone: 'red' },
      { label: 'Selesai', value: completed, tone: 'green' },
    ];

    if (raw.length > 0) {
      const items: ReportChartItem[] = [
        { label: 'Menunggu', value: pending, color: '#C89D28' },
        { label: 'Disetujui', value: approved, color: '#006837' },
        { label: 'Selesai', value: completed, color: '#16A34A' },
        { label: 'Ditolak', value: rejected, color: '#DC2626' },
        { label: 'Dibatalkan', value: cancelled, color: '#757877' },
      ].filter((item) => item.value > 0);
      chart = { title: 'Distribusi Status Pengajuan', items };
    }
  } else if (filters.type === 'penggunaan') {
    title = 'Laporan Penggunaan Kendaraan';
    subtitle = 'Riwayat transaksi keluar dan kembali kendaraan berdasarkan scan QR Satpam';
    columns = [
      { key: 'vehicleName', label: 'Kendaraan', widthWeight: 1.4 },
      { key: 'plate', label: 'No. Polisi', widthWeight: 0.9 },
      { key: 'borrower', label: 'Pegawai Peminjam', widthWeight: 1.5 },
      { key: 'usageDate', label: 'Tanggal Penggunaan', widthWeight: 1.1 },
      { key: 'checkoutAt', label: 'Waktu Keluar', widthWeight: 1.2 },
      { key: 'checkinAt', label: 'Waktu Kembali', widthWeight: 1.2 },
      { key: 'duration', label: 'Durasi Penggunaan', widthWeight: 1.2 },
      { key: 'status', label: 'Status Transaksi', widthWeight: 0.95 },
    ];

    const raw = dedupeById(usageTransactionsRepo.findAll(1000)).filter((tx) => {
      if (filters.vehicleId && tx.vehicleId !== filters.vehicleId) return false;
      if (filters.employee && tx.borrower.toLowerCase() !== filters.employee.toLowerCase()) {
        return false;
      }
      if (filters.status && tx.status !== filters.status) return false;
      if (!isIsoInDateRange(tx.checkoutAt, startMs, endMs)) return false;
      return true;
    });

    const ongoing = raw.filter((tx) => tx.status === 'berlangsung').length;
    const completed = raw.filter((tx) => tx.status === 'selesai').length;
    const uniqueVehicles = new Set(raw.map((tx) => tx.vehicleId)).size;

    rows = raw.map((tx) => ({
      vehicleName: tx.vehicleName,
      plate: tx.plate,
      borrower: tx.borrower,
      usageDate: formatDateWib(tx.checkoutAt),
      checkoutAt: formatDateTimeWib(tx.checkoutAt),
      checkinAt: tx.checkinAt ? formatDateTimeWib(tx.checkinAt) : '-',
      duration: formatDuration(tx.checkoutAt, tx.checkinAt),
      status: tx.status === 'berlangsung' ? 'Berlangsung' : 'Selesai',
    }));

    summary = [
      { label: 'Total Penggunaan', value: raw.length, tone: 'neutral' },
      { label: 'Sedang Berlangsung', value: ongoing, tone: 'gold' },
      { label: 'Selesai', value: completed, tone: 'green' },
      { label: 'Unit Digunakan', value: uniqueVehicles, tone: 'green' },
    ];

    if (raw.length > 0) {
      const items: ReportChartItem[] = [
        { label: 'Sedang Berlangsung', value: ongoing, color: '#C89D28' },
        { label: 'Selesai', value: completed, color: '#006837' },
      ].filter((item) => item.value > 0);
      chart = { title: 'Status Transaksi Penggunaan', items };
    }
  } else if (filters.type === 'satpam') {
    title = 'Laporan Aktivitas Satpam';
    subtitle = 'Rekapitulasi pemindaian QR Code kendaraan oleh petugas Satpam di pos gerbang';
    columns = [
      { key: 'officer', label: 'Nama Satpam', widthWeight: 1.5 },
      { key: 'scannedAt', label: 'Waktu Scan', widthWeight: 1.3 },
      { key: 'vehicleName', label: 'Kendaraan', widthWeight: 1.3 },
      { key: 'plate', label: 'No. Polisi', widthWeight: 0.9 },
      { key: 'scanType', label: 'Jenis Scan', widthWeight: 0.85 },
      { key: 'result', label: 'Hasil Scan', widthWeight: 0.8 },
      { key: 'failureReason', label: 'Alasan Kegagalan', widthWeight: 1.6 },
    ];

    const raw = dedupeById(gateLogsRepo.findAll(1000)).filter((log) => {
      if (filters.vehicleId && log.vehicleId !== filters.vehicleId) return false;
      if (filters.officer) {
        if (filters.officer.startsWith('id:')) {
          const targetId = filters.officer.slice(3);
          if (log.officerId !== targetId) return false;
        } else if (filters.officer.startsWith('name:')) {
          const targetName = filters.officer.slice(5);
          if (log.officer !== targetName) return false;
        } else if (
          !log.officer.toLowerCase().includes(filters.officer.toLowerCase()) &&
          log.officerId !== filters.officer
        ) {
          return false;
        }
      }
      if (filters.status === 'berhasil' && log.outcome === 'REJECTED') return false;
      if (filters.status === 'gagal' && log.outcome !== 'REJECTED') return false;
      if (filters.status === 'keluar' && log.direction !== 'keluar') return false;
      if (filters.status === 'masuk' && log.direction !== 'masuk') return false;
      if (!isIsoInDateRange(log.scannedAt, startMs, endMs)) return false;
      return true;
    });

    const totalFailed = raw.filter((l) => l.outcome === 'REJECTED' || l.direction === 'anomali').length;
    const totalSuccess = raw.length - totalFailed;
    const totalOut = raw.filter((l) => l.outcome === 'VALID_KELUAR').length;
    const totalIn = raw.filter((l) => l.outcome === 'VALID_KEMBALI').length;

    rows = raw.map((log) => {
      const isFailed = log.outcome === 'REJECTED' || log.direction === 'anomali';
      const officerLabel = log.officerUsername
        ? `${log.officer} (@${log.officerUsername})`
        : log.officer;
      return {
        officer: officerLabel,
        scannedAt: formatDateTimeWib(log.scannedAt),
        vehicleName: log.vehicleName,
        plate: log.plate || '-',
        scanType:
          log.direction === 'keluar'
            ? 'Keluar'
            : log.direction === 'masuk'
            ? 'Kembali'
            : 'Tidak Valid',
        result: isFailed ? 'Gagal' : 'Berhasil',
        failureReason: isFailed ? log.note || 'Pemindaian ditolak oleh sistem' : '-',
      };
    });

    summary = [
      { label: 'Total Aktivitas Scan', value: raw.length, tone: 'neutral' },
      { label: 'Scan Berhasil', value: totalSuccess, tone: 'green' },
      { label: 'Scan Gagal', value: totalFailed, tone: 'red' },
      { label: 'Keluar / Kembali', value: totalOut + totalIn, note: `${totalOut} keluar · ${totalIn} kembali`, tone: 'gold' },
    ];

    if (raw.length > 0) {
      const items: ReportChartItem[] = [
        { label: 'Scan Keluar', value: totalOut, color: '#C89D28' },
        { label: 'Scan Kembali', value: totalIn, color: '#006837' },
        { label: 'Scan Gagal', value: totalFailed, color: '#DC2626' },
      ].filter((item) => item.value > 0);
      chart = { title: 'Ringkasan Aktivitas Scan', items };
    }
  } else if (filters.type === 'perawatan') {
    title = 'Laporan Perawatan Kendaraan';
    subtitle = 'Rekapitulasi jadwal, pelaksanaan, biaya, dan status perawatan armada';
    columns = [
      { key: 'vehicleName', label: 'Kendaraan', widthWeight: 1.5 },
      { key: 'plate', label: 'No. Polisi', widthWeight: 0.95 },
      { key: 'jenis', label: 'Jenis Perawatan', widthWeight: 1.9 },
      { key: 'startDate', label: 'Tanggal Mulai', widthWeight: 1.1 },
      { key: 'endDate', label: 'Tanggal Selesai', widthWeight: 1.1 },
      { key: 'cost', label: 'Biaya', widthWeight: 1.05 },
      { key: 'status', label: 'Status Perawatan', widthWeight: 1.0 },
    ];

    const raw = dedupeById(maintenanceRepo.findAll()).filter((m) => {
      if (filters.vehicleId && m.vehicleId !== filters.vehicleId) return false;
      if (filters.status && m.status !== filters.status) return false;
      if (!isCalendarRangeOverlapping(m.startDate, m.endDate, filters.startDate, filters.endDate)) {
        return false;
      }
      return true;
    });

    const ongoing = raw.filter((m) => m.status === 'berlangsung').length;
    const scheduled = raw.filter((m) => m.status === 'terjadwal').length;
    const completed = raw.filter((m) => m.status === 'selesai').length;

    rows = raw.map((m) => ({
      vehicleName: m.vehicleName,
      plate: m.plate,
      jenis: m.jenis,
      startDate: formatCalendarDate(m.startDate),
      endDate: formatCalendarDate(m.endDate),
      cost: m.biayaEstimasi && m.biayaEstimasi.trim() ? m.biayaEstimasi : '-',
      status: maintenanceStatusLabel(m.status),
    }));

    summary = [
      { label: 'Total Catatan', value: raw.length, tone: 'neutral' },
      { label: 'Berlangsung', value: ongoing, tone: 'gold' },
      { label: 'Terjadwal', value: scheduled, tone: 'neutral' },
      { label: 'Selesai', value: completed, tone: 'green' },
    ];

    if (raw.length > 0) {
      const items: ReportChartItem[] = [
        { label: 'Berlangsung', value: ongoing, color: '#EA580C' },
        { label: 'Terjadwal', value: scheduled, color: '#C89D28' },
        { label: 'Selesai', value: completed, color: '#006837' },
      ].filter((item) => item.value > 0);
      chart = { title: 'Distribusi Status Perawatan', items };
    }
  } else {
    // armada
    title = 'Laporan Data Armada Kendaraan';
    subtitle = 'Daftar inventaris kendaraan dinas beserta status operasional terkini';
    columns = [
      { key: 'vehicleCode', label: 'Kode Kendaraan', widthWeight: 1.0 },
      { key: 'name', label: 'Nama Kendaraan', widthWeight: 1.7 },
      { key: 'plate', label: 'No. Polisi', widthWeight: 1.0 },
      { key: 'brandType', label: 'Merek dan Tipe', widthWeight: 1.6 },
      { key: 'year', label: 'Tahun', widthWeight: 0.7 },
      { key: 'status', label: 'Status Kendaraan', widthWeight: 1.15 },
    ];

    const raw = dedupeById(vehiclesRepo.findAll()).filter((v) => {
      if (filters.vehicleId && v.id !== filters.vehicleId) return false;
      if (filters.status) {
        if (filters.status === 'nonaktif') {
          if (v.active !== false) return false;
        } else if (v.active === false || v.status !== filters.status) {
          return false;
        }
      }
      return true;
    });

    const available = raw.filter((v) => v.active !== false && v.status === 'tersedia').length;
    const borrowed = raw.filter((v) => v.active !== false && v.status === 'dipinjam').length;
    const maint = raw.filter((v) => v.active !== false && v.status === 'perawatan').length;
    const inactive = raw.filter((v) => v.active === false).length;

    rows = raw.map((v) => ({
      vehicleCode: v.vehicleCode || v.id.toUpperCase(),
      name: v.name,
      plate: v.plate,
      brandType: `${v.brand || '-'} · ${vehicleCategoryLabel(v.category)} (${v.transmission})`,
      year: String(v.year),
      status: vehicleStatusLabel(v.status, v.active !== false),
    }));

    summary = [
      { label: 'Total Armada', value: raw.length, tone: 'neutral' },
      { label: 'Tersedia', value: available, tone: 'green' },
      { label: 'Sedang Dipinjam', value: borrowed, tone: 'gold' },
      { label: 'Dalam Perawatan', value: maint, tone: 'red' },
    ];

    if (raw.length > 0) {
      const items: ReportChartItem[] = [
        { label: 'Tersedia', value: available, color: '#006837' },
        { label: 'Sedang Dipinjam', value: borrowed, color: '#C89D28' },
        { label: 'Dalam Perawatan', value: maint, color: '#EA580C' },
        { label: 'Nonaktif', value: inactive, color: '#757877' },
      ].filter((item) => item.value > 0);
      chart = { title: 'Status Ketersediaan Armada', items };
    }
  }

  return {
    type: filters.type,
    title,
    subtitle,
    institution: INSTITUTION_NAME,
    systemName: SYSTEM_NAME,
    periodLabel,
    generatedAt,
    generatedAtLabel,
    appliedFilterSummary: buildFilterSummaryText(filters, filterOptions),
    appliedFilters: filters,
    columns,
    rows,
    summary,
    chart,
    filterOptions,
  };
}

function wrapTextToLines(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const safe = sanitizePdfText(text || '-');
  if (!safe.trim()) return ['-'];
  const words = safe.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (font.widthOfTextAtSize(word, fontSize) <= maxWidth) {
        current = word;
      } else {
        // Hard-break very long tokens (e.g. IDs/plate tokens)
        let chunk = '';
        for (const ch of word) {
          if (font.widthOfTextAtSize(chunk + ch, fontSize) <= maxWidth) {
            chunk += ch;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      }
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : ['-'];
}

export async function generateReportPdf(payload: ReportPayload): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  // A4 Landscape
  const pageWidth = 841.89;
  const pageHeight = 595.28;
  const marginX = 34;
  const marginTop = 34;
  const marginBottom = 38;
  const contentWidth = pageWidth - marginX * 2;

  const green = rgb(0, 104 / 255, 55 / 255);
  const darkGreen = rgb(0, 57 / 255, 27 / 255);
  const gold = rgb(200 / 255, 157 / 255, 40 / 255);
  const textDark = rgb(25 / 255, 28 / 255, 28 / 255);
  const textMuted = rgb(85 / 255, 92 / 255, 92 / 255);
  const lineGray = rgb(205 / 255, 210 / 255, 208 / 255);
  const zebraBg = rgb(247 / 255, 249 / 255, 248 / 255);
  const white = rgb(1, 1, 1);

  const totalWeight = payload.columns.reduce((acc, col) => acc + col.widthWeight, 0);
  const colWidths = payload.columns.map((col) => (col.widthWeight / totalWeight) * contentWidth);

  const addPage = () => pdfDoc.addPage([pageWidth, pageHeight]);

  let page = addPage();
  let y = pageHeight - marginTop;

  // Institutional Text Header (no fake logo)
  page.drawText(sanitizePdfText(payload.institution.toUpperCase()), {
    x: marginX,
    y: y - 12,
    size: 11,
    font: fontBold,
    color: green,
  });
  page.drawText(sanitizePdfText(payload.systemName), {
    x: marginX,
    y: y - 25,
    size: 8.5,
    font: fontRegular,
    color: textMuted,
  });

  // Top decorative line
  page.drawRectangle({
    x: marginX,
    y: y - 33,
    width: contentWidth,
    height: 2,
    color: green,
  });
  page.drawRectangle({
    x: marginX,
    y: y - 36,
    width: contentWidth * 0.35,
    height: 1.5,
    color: gold,
  });

  y -= 54;

  // Report Title
  page.drawText(sanitizePdfText(payload.title), {
    x: marginX,
    y,
    size: 14,
    font: fontBold,
    color: textDark,
  });
  y -= 15;

  // Metadata lines
  page.drawText(sanitizePdfText(`Periode Laporan: ${payload.periodLabel}`), {
    x: marginX,
    y,
    size: 8.5,
    font: fontRegular,
    color: textMuted,
  });
  const genText = sanitizePdfText(`Tanggal Pembuatan: ${payload.generatedAtLabel}`);
  page.drawText(genText, {
    x: pageWidth - marginX - fontRegular.widthOfTextAtSize(genText, 8.5),
    y,
    size: 8.5,
    font: fontRegular,
    color: textMuted,
  });
  y -= 12;

  page.drawText(sanitizePdfText(`Filter Aktif: ${payload.appliedFilterSummary}`), {
    x: marginX,
    y,
    size: 8,
    font: fontRegular,
    color: textMuted,
  });
  y -= 16;

  // Summary KPI Boxes
  const boxCount = payload.summary.length;
  const boxGap = 8;
  const boxWidth = (contentWidth - boxGap * Math.max(0, boxCount - 1)) / Math.max(1, boxCount);
  const boxHeight = 40;
  for (let i = 0; i < boxCount; i++) {
    const item = payload.summary[i];
    const bx = marginX + i * (boxWidth + boxGap);
    page.drawRectangle({
      x: bx,
      y: y - boxHeight,
      width: boxWidth,
      height: boxHeight,
      color: zebraBg,
      borderColor: lineGray,
      borderWidth: 0.75,
    });
    page.drawText(sanitizePdfText(item.label), {
      x: bx + 8,
      y: y - 14,
      size: 7.5,
      font: fontRegular,
      color: textMuted,
    });
    page.drawText(String(item.value), {
      x: bx + 8,
      y: y - 31,
      size: 13,
      font: fontBold,
      color: darkGreen,
    });
  }
  y -= boxHeight + 16;

  const drawTableHeader = () => {
    const headerH = 22;
    page.drawRectangle({
      x: marginX,
      y: y - headerH,
      width: contentWidth,
      height: headerH,
      color: green,
    });
    let cx = marginX;
    for (let i = 0; i < payload.columns.length; i++) {
      const col = payload.columns[i];
      const cw = colWidths[i];
      const label = sanitizePdfText(col.label);
      page.drawText(label, {
        x: cx + 5,
        y: y - 14,
        size: 7.5,
        font: fontBold,
        color: white,
      });
      cx += cw;
    }
    y -= headerH;
  };

  drawTableHeader();

  if (payload.rows.length === 0) {
    const emptyH = 38;
    page.drawRectangle({
      x: marginX,
      y: y - emptyH,
      width: contentWidth,
      height: emptyH,
      color: zebraBg,
      borderColor: lineGray,
      borderWidth: 0.6,
    });
    const emptyMsg = sanitizePdfText('Tidak ada data yang sesuai dengan filter laporan yang dipilih.');
    const tw = fontRegular.widthOfTextAtSize(emptyMsg, 9);
    page.drawText(emptyMsg, {
      x: marginX + (contentWidth - tw) / 2,
      y: y - 22,
      size: 9,
      font: fontRegular,
      color: textMuted,
    });
    y -= emptyH;
  } else {
    const fontSize = 7.2;
    const lineHeight = 9.5;
    const padX = 5;
    const padY = 5;

    for (let rIdx = 0; rIdx < payload.rows.length; rIdx++) {
      const row = payload.rows[rIdx];
      const wrappedCols = payload.columns.map((col, cIdx) =>
        wrapTextToLines(row[col.key] ?? '-', fontRegular, fontSize, Math.max(20, colWidths[cIdx] - padX * 2))
      );
      const maxLines = Math.max(1, ...wrappedCols.map((lines) => lines.length));
      const rowH = Math.max(18, maxLines * lineHeight + padY * 2);

      if (y - rowH < marginBottom + 16) {
        page = addPage();
        y = pageHeight - marginTop;
        page.drawText(sanitizePdfText(`${payload.title} (lanjutan)`), {
          x: marginX,
          y: y - 10,
          size: 9.5,
          font: fontBold,
          color: green,
        });
        y -= 22;
        drawTableHeader();
      }

      page.drawRectangle({
        x: marginX,
        y: y - rowH,
        width: contentWidth,
        height: rowH,
        color: rIdx % 2 === 1 ? zebraBg : white,
        borderColor: lineGray,
        borderWidth: 0.4,
      });

      let cx = marginX;
      for (let cIdx = 0; cIdx < payload.columns.length; cIdx++) {
        const lines = wrappedCols[cIdx];
        for (let lIdx = 0; lIdx < lines.length; lIdx++) {
          page.drawText(lines[lIdx], {
            x: cx + padX,
            y: y - padY - fontSize - lIdx * lineHeight + 1,
            size: fontSize,
            font: fontRegular,
            color: textDark,
          });
        }
        cx += colWidths[cIdx];
      }

      y -= rowH;
    }
  }

  // Summary footer note (no pejabat signature)
  const pages = pdfDoc.getPages();
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    const leftNote = sanitizePdfText(`${payload.institution} - Dokumen Rekapitulasi SIPKD`);
    const rightNote = sanitizePdfText(`Halaman ${i + 1} dari ${pages.length}`);
    p.drawText(leftNote, {
      x: marginX,
      y: 18,
      size: 7.5,
      font: fontRegular,
      color: textMuted,
    });
    p.drawText(rightNote, {
      x: pageWidth - marginX - fontRegular.widthOfTextAtSize(rightNote, 7.5),
      y: 18,
      size: 7.5,
      font: fontRegular,
      color: textMuted,
    });
  }

  return pdfDoc.save();
}

export async function generateReportExcel(payload: ReportPayload): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = SYSTEM_NAME;
  workbook.created = new Date();

  const sheetName =
    payload.type === 'peminjaman'
      ? 'Laporan Peminjaman'
      : payload.type === 'penggunaan'
      ? 'Laporan Penggunaan'
      : payload.type === 'satpam'
      ? 'Aktivitas Satpam'
      : payload.type === 'perawatan'
      ? 'Laporan Perawatan'
      : 'Laporan Armada';

  const sheet = workbook.addWorksheet(sheetName, {
    pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  const colCount = payload.columns.length;
  const lastColLetter = sheet.getColumn(colCount).letter;

  // Institutional header (no fake logo, no pejabat signature)
  sheet.mergeCells(`A1:${lastColLetter}1`);
  const instCell = sheet.getCell('A1');
  instCell.value = payload.institution.toUpperCase();
  instCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FF006837' } };
  instCell.alignment = { vertical: 'middle', horizontal: 'left' };
  sheet.getRow(1).height = 22;

  sheet.mergeCells(`A2:${lastColLetter}2`);
  const sysCell = sheet.getCell('A2');
  sysCell.value = payload.systemName;
  sysCell.font = { name: 'Calibri', size: 10, color: { argb: 'FF444747' } };
  sheet.getRow(2).height = 16;

  sheet.mergeCells(`A3:${lastColLetter}3`);
  const titleCell = sheet.getCell('A3');
  titleCell.value = payload.title;
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF191C1C' } };
  sheet.getRow(3).height = 24;

  sheet.mergeCells(`A4:${lastColLetter}4`);
  sheet.getCell('A4').value = `Periode Laporan: ${payload.periodLabel}`;
  sheet.getCell('A4').font = { name: 'Calibri', size: 10, color: { argb: 'FF444747' } };

  sheet.mergeCells(`A5:${lastColLetter}5`);
  sheet.getCell('A5').value = `Tanggal Pembuatan: ${payload.generatedAtLabel} | Filter: ${payload.appliedFilterSummary}`;
  sheet.getCell('A5').font = { name: 'Calibri', size: 10, color: { argb: 'FF444747' } };

  // Summary block
  sheet.addRow([]);
  const sumTitleRow = sheet.addRow(['RINGKASAN HASIL LAPORAN']);
  sumTitleRow.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF006837' } };
  for (const item of payload.summary) {
    const r = sheet.addRow([
      item.label,
      item.value,
      item.note || '',
    ]);
    r.getCell(1).font = { name: 'Calibri', size: 10, bold: true };
    r.getCell(2).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF00391B' } };
    r.getCell(2).alignment = { horizontal: 'right' };
    r.getCell(3).font = { name: 'Calibri', size: 9, color: { argb: 'FF555C5C' } };
  }

  sheet.addRow([]);

  // Table header
  const headerRow = sheet.addRow(payload.columns.map((c) => c.label));
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF006837' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF00391B' } },
      bottom: { style: 'thin', color: { argb: 'FF00391B' } },
      left: { style: 'thin', color: { argb: 'FF006837' } },
      right: { style: 'thin', color: { argb: 'FF006837' } },
    };
  });

  if (payload.rows.length === 0) {
    const emptyRow = sheet.addRow(['Tidak ada data yang sesuai dengan filter laporan yang dipilih.']);
    sheet.mergeCells(`A${emptyRow.number}:${lastColLetter}${emptyRow.number}`);
    const cell = emptyRow.getCell(1);
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF555C5C' } };
    emptyRow.height = 26;
  } else {
    for (let i = 0; i < payload.rows.length; i++) {
      const dataRow = sheet.addRow(payload.columns.map((c) => payload.rows[i][c.key] ?? '-'));
      const isZebra = i % 2 === 1;
      dataRow.eachCell((cell) => {
        cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF191C1C' } };
        cell.alignment = { vertical: 'top', horizontal: 'left', wrapText: true };
        if (isZebra) {
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFF7F9F8' },
          };
        }
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFD5DAD8' } },
          bottom: { style: 'thin', color: { argb: 'FFD5DAD8' } },
          left: { style: 'thin', color: { argb: 'FFD5DAD8' } },
          right: { style: 'thin', color: { argb: 'FFD5DAD8' } },
        };
      });
    }
  }

  // Enable Excel autofilter on table header
  sheet.autoFilter = {
    from: { row: headerRow.number, column: 1 },
    to: { row: headerRow.number, column: colCount },
  };

  // Column widths
  payload.columns.forEach((col, idx) => {
    const excelCol = sheet.getColumn(idx + 1);
    excelCol.width = Math.max(14, Math.min(36, Math.round(col.widthWeight * 16)));
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
