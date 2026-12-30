export type UserRole = 'super_admin' | 'admin' | 'pegawai' | 'satpam';
export type MobileAllowedRole = 'pegawai' | 'satpam';

export type VehicleCategory = 'mpv' | 'suv' | 'minibus';
export type VehicleStatus = 'tersedia' | 'dipinjam' | 'perawatan' | 'dibooking_hari_ini';
export type RequestStatus = 'menunggu' | 'disetujui' | 'ditolak' | 'dibatalkan' | 'selesai';
export type GateDirection = 'keluar' | 'masuk' | 'anomali';
export type GateOutcome = 'VALID_KELUAR' | 'VALID_KEMBALI' | 'REJECTED';

export interface AuthUser {
  id: string;
  username: string;
  nip: string;
  name: string;
  unit: string;
  role: UserRole;
  initials: string;
}

export interface EmployeeProfile {
  id: string;
  name: string;
  nip: string;
  username?: string | null;
  email?: string | null;
  unit: string;
  jabatan: string;
  phone: string;
  role: UserRole;
  active: boolean;
  totalLoans: number;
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

export interface PegawaiLoanRequest {
  id: string;
  employeeName: string;
  nip: string;
  bidang: string;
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
  createdAt: string;
  hasCheckedOut: boolean;
  gateCheckoutTime?: string | null;
  gateCheckinTime?: string | null;
}

export interface PegawaiPolicy {
  serviceHours: string;
  maxLoanDays: string;
  maxLoanDaysNumber: number;
  minLeadDays: number;
  waNotification: boolean;
}

export interface PegawaiBootstrapResponse {
  user: AuthUser;
  profile: EmployeeProfile;
  vehicles: PegawaiVehicle[];
  requests: PegawaiLoanRequest[];
  policy: PegawaiPolicy;
}

export interface SingleVehicleAvailabilityResponse {
  available: boolean;
  reason?: string | null;
  exceedsMaxDays: boolean;
  minLeadDays: number;
  conflictScheduleLabel?: string;
}

export interface AvailabilityResponse {
  availability: Record<
    string,
    {
      available: boolean;
      reason?: string | null;
    }
  >;
  exceedsMaxDays: boolean;
  minLeadDays: number;
}

export interface SatpamSummary {
  keluarToday: number;
  kembaliToday: number;
  ditolakToday: number;
  sedangDiluar: number;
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
  note: string;
}

export interface UsageTransaction {
  id: string;
  vehicleId: string;
  vehicleName: string;
  plate: string;
  loanRequestId?: string | null;
  borrower: string;
  checkoutAt: string;
  checkinAt?: string | null;
  checkoutOfficerName: string;
  checkinOfficerName?: string | null;
  status: 'berlangsung' | 'selesai';
}

export interface GateScanResponse {
  status: 'VALID_KELUAR' | 'VALID_KEMBALI' | 'IGNORED_COOLDOWN' | 'REJECTED';
  title: string;
  message: string;
  cooldownRemainingSeconds?: number;
  vehicle?: {
    id: string;
    name: string;
    plate: string;
    status: VehicleStatus;
    odometer: number;
  } | null;
  log?: GateLog | null;
  usageTransaction?: UsageTransaction | null;
}

export interface SatpamBootstrapResponse {
  user: AuthUser;
  vehicles: Array<{
    id: string;
    name: string;
    plate: string;
    status: VehicleStatus;
    qrToken: string;
  }>;
  gateLogs: GateLog[];
  usageTransactions: UsageTransaction[];
  satpamSummary: SatpamSummary;
}

export interface SatpamScanApiResponse {
  result: GateScanResponse;
  gateLogs: GateLog[];
  usageTransactions: UsageTransaction[];
  satpamSummary: SatpamSummary;
}
