export type UserRole = 'super_admin' | 'admin' | 'pegawai' | 'satpam';
export type EmployeeRole = UserRole | 'admin_bmn';

export function normalizeRole(role: string): UserRole {
  if (role === 'super_admin') return 'super_admin';
  if (role === 'admin' || role === 'admin_bmn') return 'admin';
  if (role === 'satpam') return 'satpam';
  return 'pegawai';
}

export function roleDisplayLabel(role: EmployeeRole): string {
  const normalized = normalizeRole(role);
  switch (normalized) {
    case 'super_admin':
      return 'Super Admin';
    case 'admin':
      return 'Admin';
    case 'satpam':
      return 'Satpam';
    default:
      return 'Pegawai';
  }
}

export type AdminRoute =
  | 'dashboard'
  | 'pengajuan'
  | 'armada'
  | 'perawatan'
  | 'riwayat-penggunaan'
  | 'log-gerbang'
  | 'laporan'
  | 'verifikasi-pegawai'
  | 'pengguna'
  | 'pengaturan';

export type PegawaiRoute =
  | 'dashboard'
  | 'kendaraan'
  | 'ajukan'
  | 'riwayat'
  | 'profil';

export type SatpamRoute =
  | 'dashboard'
  | 'scan'
  | 'dipinjam'
  | 'riwayat'
  | 'profil';

export type VehicleCategory = 'mpv' | 'suv' | 'minibus';
export type OperationalVehicleStatus = 'tersedia' | 'dipinjam' | 'perawatan';
export type VehicleStatus = OperationalVehicleStatus | 'dibooking_hari_ini';
export type RequestStatus = 'menunggu' | 'disetujui' | 'ditolak' | 'dibatalkan' | 'selesai';
export type GateDirection = 'keluar' | 'masuk' | 'anomali';
export type GateOutcome = 'VALID_KELUAR' | 'VALID_KEMBALI' | 'REJECTED';
export type MaintenanceStatus = 'terjadwal' | 'berlangsung' | 'selesai';
export type BastStatus = 'lengkap' | 'menunggu_kembali' | 'dibatalkan';

export interface VehicleUsageCounts {
  activeBookings: number;
  totalRequests: number;
  gateLogs: number;
  bastDocs: number;
  maintenanceRecords?: number;
}

export interface Vehicle {
  id: string;
  vehicleCode?: string | null;
  name: string;
  brand?: string | null;
  plate: string;
  year: number;
  transmission: 'Matic' | 'Manual';
  seats: number;
  category: VehicleCategory;
  status: VehicleStatus;
  active?: boolean;
  chassisNumber?: string | null;
  engineNumber?: string | null;
  qrToken: string;
  lastScan: string;
  lastScanAt: string | null;
  image: string;
  odometer: number;
  note?: string | null;
  isBookedToday?: boolean;
  activeBookingsCount?: number;
  activeBookingLabel?: string | null;
  currentBorrower?: string | null;
  currentDestination?: string | null;
  currentScheduleLabel?: string | null;
  currentLoanId?: string | null;
  hasHistory?: boolean;
  usageCounts?: VehicleUsageCounts;
}

export interface VehicleScheduleSlot {
  startDatetime: string;
  endDatetime: string;
  scheduleLabel: string;
  type?: 'booking' | 'maintenance';
}

export interface PegawaiVehicle {
  id: string;
  vehicleCode?: string | null;
  name: string;
  brand?: string | null;
  plate: string;
  year: number;
  transmission: 'Matic' | 'Manual';
  seats: number;
  category: VehicleCategory;
  status: VehicleStatus;
  active?: boolean;
  isBookedToday?: boolean;
  image: string;
  odometer: number;
  upcomingBookings: VehicleScheduleSlot[];
}

export interface LoanRequest {
  id: string;
  employeeId?: string | null;
  employeeName: string;
  nip: string;
  bidang: string;
  employeeEmail?: string | null;
  employeePhone?: string | null;
  vehicleId: string;
  vehicleName: string;
  plate: string;
  destination: string;
  keperluan?: string;
  startDatetime: string;
  endDatetime: string;
  scheduleLabel: string;
  dateLabel: string;
  needsDriver?: boolean;
  driverName?: string | null;
  status: RequestStatus;
  adminNote?: string | null;
  rejectionReason?: string | null;
  cancellationReason?: string | null;
  cancelledAt?: string | null;
  createdAt: string;
  bastId?: string | null;
}

export interface PegawaiLoanRequest extends LoanRequest {
  hasCheckedOut: boolean;
  gateCheckoutTime?: string | null;
  gateCheckinTime?: string | null;
  bastNomor?: string | null;
}

export interface GateLog {
  id: string;
  vehicleId: string | null;
  loanRequestId: string | null;
  scannedAt: string;
  timeShort: string;
  timeFull: string;
  vehicleName: string;
  plate: string;
  borrower: string;
  officerId?: string | null;
  officerUsername?: string | null;
  officer: string;
  scannerDevice: string;
  direction: GateDirection;
  outcome: GateOutcome;
  odometer: string;
  fuelLevel: string;
  qrToken: string;
  note?: string | null;
}

export interface UsageTransaction {
  id: string;
  vehicleId: string;
  vehicleName: string;
  plate: string;
  loanRequestId: string | null;
  borrower: string;
  borrowerNip?: string | null;
  borrowerBidang?: string | null;
  destination?: string | null;
  scheduleLabel?: string | null;
  checkoutAt: string;
  checkoutOfficerId: string;
  checkoutOfficerUsername?: string | null;
  checkoutOfficerName: string;
  checkinAt: string | null;
  checkinOfficerId: string | null;
  checkinOfficerUsername?: string | null;
  checkinOfficerName: string | null;
  status: 'berlangsung' | 'selesai';
}

export interface MaintenanceRecord {
  id: string;
  vehicleId: string;
  vehicleName: string;
  plate: string;
  jenis: string;
  bengkel: string;
  startDate: string;
  endDate: string;
  biayaEstimasi?: string | null;
  status: MaintenanceStatus;
  note?: string | null;
  createdById?: string | null;
  createdByName?: string | null;
  createdByUsername?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  completedAt?: string | null;
}

export interface MaintenanceConflict {
  id: string;
  employeeName: string;
  destination: string;
  scheduleLabel: string;
  startDatetime: string;
  endDatetime: string;
}

export type AccountStatus = 'menunggu_verifikasi' | 'aktif' | 'ditolak' | 'nonaktif';
export type RegistrationSource = 'self_register' | 'admin_created' | 'system_seed';

export interface Employee {
  id: string;
  name: string;
  nip: string;
  username: string | null;
  email: string | null;
  unit: string;
  unitKey: 'madrasah' | 'urais' | 'phu' | 'umum' | 'keamanan';
  jabatan: string;
  phone: string;
  role: EmployeeRole;
  active?: boolean;
  accountStatus?: AccountStatus;
  registrationSource?: RegistrationSource;
  rejectionReason?: string | null;
  verifiedById?: string | null;
  verifiedByName?: string | null;
  verifiedByUsername?: string | null;
  verifiedAt?: string | null;
  totalLoans: number;
  createdAt?: string | null;
}

export interface RegistrationStatusResult {
  id: string;
  name: string;
  nip: string;
  email: string | null;
  unit: string;
  role: EmployeeRole;
  accountStatus: AccountStatus;
  rejectionReason?: string | null;
  createdAt?: string | null;
  verifiedAt?: string | null;
  verifiedByName?: string | null;
}

export interface AccountAuditLog {
  id: string;
  actorId: string | null;
  actorUsername: string | null;
  actorName: string | null;
  targetId: string | null;
  targetUsername: string | null;
  targetName: string | null;
  action: string;
  summary: string;
  createdAt: string;
}

export interface AppSettings {
  serviceHours: string;
  maxLoanDays: string;
  minLeadDays?: number;
  scanCooldownMinutes: number;
  autoSyncScanner: boolean;
  waNotification: boolean;
}

export interface PegawaiPolicy {
  serviceHours: string;
  maxLoanDays: string;
  maxLoanDaysNumber: number;
  minLeadDays?: number;
}

export interface AuthAdminProfile {
  id: string;
  username: string;
  nip: string;
  name: string;
  unit: string;
  role: EmployeeRole;
  initials: string;
  isPreview?: boolean;
}

export interface SatpamSummary {
  keluarToday: number;
  kembaliToday: number;
  sedangDiluar: number;
  ditolakToday: number;
}

export interface GateScanResponse {
  status: 'VALID_KELUAR' | 'VALID_KEMBALI' | 'IGNORED_COOLDOWN' | 'REJECTED';
  title: string;
  message: string;
  cooldownRemainingSeconds?: number;
  vehicle?: Vehicle | null;
  log?: GateLog | null;
  usageTransaction?: UsageTransaction | null;
}

export interface BastDocument {
  id: string;
  employeeId?: string | null;
  nomor: string;
  tanggal: string;
  periodKey: 'des' | 'nov';
  borrower: string;
  nip: string;
  vehicleId: string | null;
  vehicleName: string;
  plate: string;
  odometer: string;
  status: 'lengkap' | 'menunggu_kembali' | 'dibatalkan';
  cancellationReason?: string | null;
  cancelledAt?: string | null;
}

export type ReportType = 'peminjaman' | 'penggunaan' | 'satpam' | 'perawatan' | 'armada';

export interface ReportFilterParams {
  type: ReportType;
  startDate?: string;
  endDate?: string;
  vehicleId?: string;
  employee?: string;
  officer?: string;
  status?: string;
}

export interface ReportColumnDef {
  key: string;
  label: string;
  widthWeight: number;
  align?: 'left' | 'center' | 'right';
}

export interface ReportSummaryMetric {
  label: string;
  value: number;
  note?: string;
  tone?: 'green' | 'gold' | 'red' | 'neutral';
}

export interface ReportChartItem {
  label: string;
  value: number;
  color: string;
}

export interface ReportFilterOptionVehicle {
  id: string;
  label: string;
  plate: string;
}

export interface ReportFilterOptionOfficer {
  value: string;
  label: string;
}

export interface ReportPayload {
  type: ReportType;
  title: string;
  subtitle: string;
  institution: string;
  systemName: string;
  periodLabel: string;
  generatedAt: string;
  generatedAtLabel: string;
  appliedFilterSummary: string;
  appliedFilters: ReportFilterParams;
  columns: ReportColumnDef[];
  rows: Record<string, string>[];
  summary: ReportSummaryMetric[];
  chart: {
    title: string;
    items: ReportChartItem[];
  } | null;
  filterOptions: {
    vehicles: ReportFilterOptionVehicle[];
    employees: string[];
    officers: ReportFilterOptionOfficer[];
  };
}

