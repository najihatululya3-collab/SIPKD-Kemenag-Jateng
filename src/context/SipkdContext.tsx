import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  AppSettings,
  AuthAdminProfile,
  BastDocument,
  Employee,
  EmployeeRole,
  GateLog,
  GateScanResponse,
  LoanRequest,
  MaintenanceConflict,
  MaintenanceRecord,
  MaintenanceStatus,
  PegawaiLoanRequest,
  PegawaiPolicy,
  PegawaiVehicle,
  SatpamSummary,
  UsageTransaction,
  UserRole,
  Vehicle,
  VehicleCategory,
  VehicleStatus,
  normalizeRole,
} from '../types';
import {
  INITIAL_PREVIEW_EMPLOYEES,
  INITIAL_PREVIEW_GATE_LOGS,
  INITIAL_PREVIEW_MAINTENANCE,
  INITIAL_PREVIEW_POLICY,
  INITIAL_PREVIEW_REQUESTS,
  INITIAL_PREVIEW_SETTINGS,
  INITIAL_PREVIEW_TRANSACTIONS,
  INITIAL_PREVIEW_VEHICLES,
  PREVIEW_ACCOUNTS,
  derivePegawaiRequests,
  derivePegawaiVehicles,
} from '../data/previewData';
import {
  ApiError,
  apiPostPublic,
  apiRequest,
  clearStoredSessionToken,
  getStoredSessionToken,
  setStoredSessionToken,
} from '../lib/api';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'danger' | 'info';
}

export interface PegawaiAvailabilityCheckResult {
  available?: boolean;
  exceedsMaxDays?: boolean;
  reason?: string;
  conflictScheduleLabel?: string;
  availability?: Record<string, { available: boolean; reason?: string }>;
}

interface BootstrapResponse {
  user: AuthAdminProfile;
  vehicles: Vehicle[];
  requests: LoanRequest[];
  gateLogs: GateLog[];
  usageTransactions?: UsageTransaction[];
  maintenanceRecords?: MaintenanceRecord[];
  bastDocs: BastDocument[];
  employees: Employee[];
  pendingRegistrationsCount?: number;
  settings: AppSettings;
}

interface PegawaiBootstrapResponse {
  user: AuthAdminProfile;
  profile: Employee;
  vehicles: PegawaiVehicle[];
  requests: PegawaiLoanRequest[];
  bastDocs: BastDocument[];
  policy: PegawaiPolicy;
}

interface SatpamBootstrapResponse {
  user: AuthAdminProfile;
  vehicles: Vehicle[];
  requests: LoanRequest[];
  gateLogs: GateLog[];
  usageTransactions?: UsageTransaction[];
  satpamSummary?: SatpamSummary;
}

interface SipkdContextValue {
  authReady: boolean;
  authBusy: boolean;
  dataLoading: boolean;
  isPreviewMode: boolean;
  user: AuthAdminProfile | null;
  vehicles: Vehicle[];
  requests: LoanRequest[];
  gateLogs: GateLog[];
  usageTransactions: UsageTransaction[];
  satpamSummary: SatpamSummary;
  maintenanceRecords: MaintenanceRecord[];
  employees: Employee[];
  pendingRegistrationsCount: number;
  setPendingRegistrationsCount: (count: number) => void;
  settings: AppSettings;
  toast: ToastMessage | null;
  login: (
    username: string,
    password: string,
    remember: boolean
  ) => Promise<{
    ok: boolean;
    error?: string;
    code?: string;
    rejectionReason?: string | null;
    verifiedAt?: string | null;
  }>;
  enterPreviewRole: (role: UserRole) => void;
  logout: () => Promise<void>;
  refreshAll: () => Promise<void>;
  refreshSatpamData: () => Promise<void>;
  approveRequest: (id: string, adminNote?: string, driverName?: string) => Promise<boolean>;
  rejectRequest: (id: string, rejectionReason: string) => Promise<boolean>;
  cancelRequest: (id: string, reason: string) => Promise<boolean>;
  createLoanRequest: (input: {
    employeeName: string;
    nip: string;
    bidang: string;
    vehicleId: string;
    destination: string;
    keperluan?: string;
    startDatetime: string;
    endDatetime: string;
    needsDriver?: boolean;
    driverName?: string;
    autoApprove?: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  addVehicle: (input: {
    vehicleCode?: string;
    name: string;
    brand?: string;
    plate: string;
    year: number;
    transmission: 'Matic' | 'Manual';
    seats: number;
    category: VehicleCategory;
    status: VehicleStatus;
    chassisNumber?: string;
    engineNumber?: string;
    odometer: number;
    note?: string;
  }) => Promise<{ ok: boolean; error?: string; vehicleId?: string }>;
  updateVehicle: (
    id: string,
    patch: Partial<{
      vehicleCode: string | null;
      name: string;
      brand: string | null;
      plate: string;
      year: number;
      transmission: 'Matic' | 'Manual';
      seats: number;
      category: VehicleCategory;
      status: VehicleStatus;
      active: boolean;
      chassisNumber: string | null;
      engineNumber: string | null;
      odometer: number;
      note: string | null;
      image: string | null;
    }>
  ) => Promise<{ ok: boolean; error?: string }>;
  uploadVehicleImage: (
  id: string,
  file: File
  ) => Promise<{ ok: boolean; error?: string }>;
  setVehicleActive: (id: string, active: boolean) => Promise<{ ok: boolean; error?: string }>;
  deleteVehicle: (
    id: string
  ) => Promise<{ ok: boolean; error?: string; canDeactivate?: boolean }>;
  resetQrToken: (id: string) => Promise<boolean>;
  addMaintenance: (input: {
    vehicleId: string;
    jenis: string;
    bengkel: string;
    startDate: string;
    endDate: string;
    biayaEstimasi?: string;
    status: MaintenanceStatus;
    note?: string;
    forceProceed?: boolean;
  }) => Promise<{
    ok: boolean;
    error?: string;
    requiresConfirmation?: boolean;
    conflicts?: MaintenanceConflict[];
  }>;
  updateMaintenance: (
    id: string,
    patch: {
      jenis: string;
      bengkel: string;
      startDate: string;
      endDate: string;
      biayaEstimasi?: string;
      status: MaintenanceStatus;
      note?: string;
      forceProceed?: boolean;
    }
  ) => Promise<{
    ok: boolean;
    error?: string;
    requiresConfirmation?: boolean;
    conflicts?: MaintenanceConflict[];
  }>;
  updateMaintenanceStatus: (id: string, status: MaintenanceStatus) => Promise<{ ok: boolean; error?: string }>;
  simulateGateScan: (input: {
    qrToken: string;
    mode?: 'keluar' | 'kembali' | 'auto';
    scannerDevice?: string;
    odometer?: string;
    fuelLevel?: string;
  }) => Promise<GateScanResponse>;
  downloadReportCsv: () => Promise<void>;
  addEmployee: (input: {
    name: string;
    nip: string;
    username?: string;
    password?: string;
    email?: string;
    unitKey: Employee['unitKey'];
    unit: string;
    jabatan: string;
    phone: string;
    role: EmployeeRole;
  }) => Promise<boolean>;
  updateEmployee: (
    id: string,
    patch: Partial<{
      name: string;
      nip: string;
      username: string | null;
      email: string | null;
      unitKey: Employee['unitKey'];
      unit: string;
      jabatan: string;
      phone: string;
      role: EmployeeRole;
      active: boolean;
    }>
  ) => Promise<boolean>;
  setEmployeeActive: (id: string, active: boolean) => Promise<boolean>;
  resetEmployeePassword: (id: string, newPassword: string) => Promise<boolean>;
  updateSettings: (next: AppSettings) => Promise<boolean>;
  // Portal Pegawai state & actions
  pegawaiProfile: Employee | null;
  pegawaiVehicles: PegawaiVehicle[];
  pegawaiRequests: PegawaiLoanRequest[];
  pegawaiPolicy: PegawaiPolicy;
  refreshPegawaiData: () => Promise<void>;
  checkPegawaiAvailability: (input: {
    vehicleId?: string;
    startDatetime: string;
    endDatetime: string;
  }) => Promise<PegawaiAvailabilityCheckResult>;
  submitPegawaiRequest: (input: {
    vehicleId: string;
    startDatetime: string;
    endDatetime: string;
    destination: string;
    keperluan: string;
    needsDriver?: boolean;
  }) => Promise<{ ok: boolean; request?: LoanRequest; error?: string }>;
  cancelPegawaiRequest: (id: string, reason: string) => Promise<boolean>;
  updatePegawaiPhone: (phone: string) => Promise<boolean>;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: () => void;
}

const DEFAULT_SETTINGS: AppSettings = INITIAL_PREVIEW_SETTINGS;
const DEFAULT_PEGAWAI_POLICY: PegawaiPolicy = INITIAL_PREVIEW_POLICY;

function formatScheduleLabel(startIso: string, endIso: string): string {
  const s = new Date(startIso);
  const e = new Date(endIso);
  const dFmt = new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short' });
  const tFmt = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' });
  return `${dFmt.format(s)}, ${tFmt.format(s)} – ${dFmt.format(e)}, ${tFmt.format(e)} WIB`;
}

function formatNowShort(): { short: string; full: string; iso: string } {
  const now = new Date();
  const timeFmt = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' });
  const dateFmt = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  return {
    short: `${timeFmt.format(now)} WIB`,
    full: `${dateFmt.format(now)}, ${timeFmt.format(now)} WIB`,
    iso: now.toISOString(),
  };
}

function rangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  const as = new Date(aStart).getTime();
  const ae = new Date(aEnd).getTime();
  const bs = new Date(bStart).getTime();
  const be = new Date(bEnd).getTime();
  return as < be && bs < ae;
}

const JAKARTA_DATE_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function isBeforeMinLeadDays(startIso: string, minLeadDays: number): boolean {
  const lead = Math.max(0, Math.round(minLeadDays));
  const todayStr = JAKARTA_DATE_FMT.format(new Date());
  const minDate = new Date(`${todayStr}T00:00:00.000Z`);
  minDate.setUTCDate(minDate.getUTCDate() + lead);
  const minDateStr = minDate.toISOString().slice(0, 10);
  const startDateStr = JAKARTA_DATE_FMT.format(new Date(startIso));
  return startDateStr < minDateStr;
}

const SipkdContext = createContext<SipkdContextValue | null>(null);

export function SipkdProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [user, setUser] = useState<AuthAdminProfile | null>(null);

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [requests, setRequests] = useState<LoanRequest[]>([]);
  const [gateLogs, setGateLogs] = useState<GateLog[]>([]);
  const [usageTransactions, setUsageTransactions] = useState<UsageTransaction[]>([]);
  const [satpamSummary, setSatpamSummary] = useState<SatpamSummary>({
    keluarToday: 0,
    kembaliToday: 0,
    sedangDiluar: 0,
    ditolakToday: 0,
  });
  const [maintenanceRecords, setMaintenanceRecords] = useState<MaintenanceRecord[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [pendingRegistrationsCount, setPendingRegistrationsCount] = useState(0);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  const [pegawaiProfile, setPegawaiProfile] = useState<Employee | null>(null);
  const [pegawaiVehicles, setPegawaiVehicles] = useState<PegawaiVehicle[]>([]);
  const [pegawaiRequests, setPegawaiRequests] = useState<PegawaiLoanRequest[]>([]);
  const [pegawaiPolicy, setPegawaiPolicy] = useState<PegawaiPolicy>(DEFAULT_PEGAWAI_POLICY);

  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    setToast({ id: Date.now(), text, tone });
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const seedPreviewDataIfEmpty = useCallback((targetUser: AuthAdminProfile) => {
    setVehicles((prev) => (prev.length > 0 ? prev : INITIAL_PREVIEW_VEHICLES));
    setRequests((prev) => (prev.length > 0 ? prev : INITIAL_PREVIEW_REQUESTS));
    setGateLogs((prev) => (prev.length > 0 ? prev : INITIAL_PREVIEW_GATE_LOGS));
    setUsageTransactions((prev) => (prev.length > 0 ? prev : INITIAL_PREVIEW_TRANSACTIONS));
    setMaintenanceRecords((prev) => (prev.length > 0 ? prev : INITIAL_PREVIEW_MAINTENANCE));
    setEmployees((prev) => (prev.length > 0 ? prev : INITIAL_PREVIEW_EMPLOYEES));
    setSettings((prev) => ({ ...INITIAL_PREVIEW_SETTINGS, ...prev }));
    setPegawaiPolicy(INITIAL_PREVIEW_POLICY);

    const effectiveVehicles =
      INITIAL_PREVIEW_VEHICLES;
    const effectiveRequests = INITIAL_PREVIEW_REQUESTS;
    const effectiveMaint = INITIAL_PREVIEW_MAINTENANCE;
    const effectiveTrx = INITIAL_PREVIEW_TRANSACTIONS;

    setPegawaiProfile((prev) => {
      if (prev && prev.id === targetUser.id) return prev;
      return (
        INITIAL_PREVIEW_EMPLOYEES.find((e) => e.id === targetUser.id) ??
        INITIAL_PREVIEW_EMPLOYEES.find((e) => e.role === 'pegawai') ??
        null
      );
    });
    setPegawaiVehicles((prev) =>
      prev.length > 0 ? prev : derivePegawaiVehicles(effectiveVehicles, effectiveRequests, effectiveMaint)
    );
    setPegawaiRequests((prev) =>
      prev.length > 0 ? prev : derivePegawaiRequests(effectiveRequests, effectiveTrx, targetUser.id)
    );
  }, []);

  // Keep Pegawai derived views synced when in preview mode
  useEffect(() => {
    if (!isPreviewMode) return;
    setPegawaiVehicles(derivePegawaiVehicles(vehicles, requests, maintenanceRecords));
    if (user?.role === 'pegawai') {
      setPegawaiRequests(derivePegawaiRequests(requests, usageTransactions, user.id));
    }
  }, [isPreviewMode, vehicles, requests, maintenanceRecords, usageTransactions, user]);

  const clearDomainState = useCallback(() => {
    setIsPreviewMode(false);
    setUser(null);
    setVehicles([]);
    setRequests([]);
    setGateLogs([]);
    setUsageTransactions([]);
    setSatpamSummary({ keluarToday: 0, kembaliToday: 0, sedangDiluar: 0, ditolakToday: 0 });
    setMaintenanceRecords([]);
    setEmployees([]);
    setPendingRegistrationsCount(0);
    setSettings(DEFAULT_SETTINGS);
    setPegawaiProfile(null);
    setPegawaiVehicles([]);
    setPegawaiRequests([]);
    setPegawaiPolicy(DEFAULT_PEGAWAI_POLICY);
  }, []);

  const enterPreviewRole = useCallback(
    (role: UserRole) => {
      const targetUser = PREVIEW_ACCOUNTS[role];
      setIsPreviewMode(true);
      setUser(targetUser);
      seedPreviewDataIfEmpty(targetUser);
      showToast(`Masuk mode pratinjau sebagai ${targetUser.name}.`, 'info');
    },
    [seedPreviewDataIfEmpty, showToast]
  );

  const loadAdminBootstrap = useCallback(async () => {
    setDataLoading(true);
    try {
      const data = await apiRequest<BootstrapResponse>('/api/bootstrap');
      setIsPreviewMode(false);
      setUser({
        ...data.user,
        role: normalizeRole(data.user.role),
      });
      setVehicles(data.vehicles);
      setRequests(
        data.requests.map((r) => ({
          ...r,
          keperluan: r.keperluan || r.destination,
        }))
      );
      setGateLogs(data.gateLogs);
      // Do NOT inject preview/mock arrays when connected to the real SQLite backend
      setMaintenanceRecords(data.maintenanceRecords ?? []);
      setUsageTransactions(data.usageTransactions ?? []);
      setEmployees(
        data.employees.map((e) => ({
          ...e,
          role: normalizeRole(e.role),
          active: e.active ?? true,
        }))
      );
      setPendingRegistrationsCount(
        typeof data.pendingRegistrationsCount === 'number'
          ? data.pendingRegistrationsCount
          : data.employees.filter((e) => e.accountStatus === 'menunggu_verifikasi').length
      );
      setSettings({
        ...DEFAULT_SETTINGS,
        ...data.settings,
        minLeadDays: data.settings.minLeadDays ?? 7,
      });
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        clearStoredSessionToken();
        clearDomainState();
      } else {
        const msg = err instanceof Error ? err.message : 'Gagal memuat data dari server.';
        showToast(msg, 'danger');
      }
    } finally {
      setDataLoading(false);
    }
  }, [clearDomainState, showToast]);

  const loadPegawaiBootstrap = useCallback(async () => {
    setDataLoading(true);
    try {
      const data = await apiRequest<PegawaiBootstrapResponse>('/api/pegawai/bootstrap');
      setIsPreviewMode(false);
      setUser({
        ...data.user,
        role: normalizeRole(data.user.role),
      });
      setPegawaiProfile(data.profile);
      setPegawaiVehicles(data.vehicles);
      setPegawaiRequests(
        data.requests.map((r) => ({
          ...r,
          keperluan: r.keperluan || r.destination,
        }))
      );
      setPegawaiPolicy({
        ...DEFAULT_PEGAWAI_POLICY,
        ...data.policy,
        minLeadDays: data.policy.minLeadDays ?? 7,
      });
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        clearStoredSessionToken();
        clearDomainState();
      } else {
        const msg = err instanceof Error ? err.message : 'Gagal memuat data Portal Pegawai.';
        showToast(msg, 'danger');
      }
    } finally {
      setDataLoading(false);
    }
  }, [clearDomainState, showToast]);

  const loadSatpamBootstrap = useCallback(async () => {
    setDataLoading(true);
    try {
      const data = await apiRequest<SatpamBootstrapResponse>('/api/satpam/bootstrap');
      setIsPreviewMode(false);
      setUser({
        ...data.user,
        role: normalizeRole(data.user.role),
      });
      setVehicles(data.vehicles);
      setRequests(
        data.requests.map((r) => ({
          ...r,
          keperluan: r.keperluan || r.destination,
        }))
      );
      setGateLogs(data.gateLogs);
      setUsageTransactions(data.usageTransactions ?? []);
      if (data.satpamSummary) {
        setSatpamSummary(data.satpamSummary);
      }
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        clearStoredSessionToken();
        clearDomainState();
      } else {
        const msg = err instanceof Error ? err.message : 'Gagal memuat data Portal Satpam.';
        showToast(msg, 'danger');
      }
    } finally {
      setDataLoading(false);
    }
  }, [clearDomainState, showToast]);

  const loadSessionByRole = useCallback(
    async (knownRole?: EmployeeRole) => {
      try {
        let role = knownRole;
        if (!role) {
          const me = await apiRequest<{ user: AuthAdminProfile }>('/api/auth/me');
          role = normalizeRole(me.user.role);
          setUser({ ...me.user, role });
        }
        const normalized = normalizeRole(role);
        if (normalized === 'pegawai') {
          await loadPegawaiBootstrap();
        } else if (normalized === 'satpam') {
          await loadSatpamBootstrap();
        } else {
          await loadAdminBootstrap();
        }
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          clearStoredSessionToken();
          clearDomainState();
        } else {
          const msg = err instanceof Error ? err.message : 'Gagal memverifikasi sesi.';
          showToast(msg, 'danger');
        }
      }
    },
    [clearDomainState, loadAdminBootstrap, loadPegawaiBootstrap, loadSatpamBootstrap, showToast]
  );

  useEffect(() => {
    const existingToken = getStoredSessionToken();
    if (!existingToken) {
      setAuthReady(true);
      return;
    }
    loadSessionByRole().finally(() => setAuthReady(true));
  }, [loadSessionByRole]);

  const login = useCallback(
    async (
      username: string,
      password: string,
      remember: boolean
    ): Promise<{
      ok: boolean;
      error?: string;
      code?: string;
      rejectionReason?: string | null;
      verifiedAt?: string | null;
    }> => {
      setAuthBusy(true);
      try {
        const res = await apiPostPublic<{ token: string; user: AuthAdminProfile }>(
          '/api/auth/login',
          { username, password, remember }
        );
        setStoredSessionToken(res.token, remember);
        await loadSessionByRole(res.user.role);
        showToast(`Selamat datang, ${res.user.name}.`);
        return { ok: true };
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'NIP / Username atau kata sandi salah.';
        if (err instanceof ApiError) {
          return {
            ok: false,
            error: message,
            code: err.code,
            rejectionReason:
              typeof err.data?.rejectionReason === 'string' ? err.data.rejectionReason : null,
            verifiedAt:
              typeof err.data?.verifiedAt === 'string' ? err.data.verifiedAt : null,
          };
        }
        return { ok: false, error: message };
      } finally {
        setAuthBusy(false);
      }
    },
    [loadSessionByRole, showToast]
  );

  const logout = useCallback(async () => {
    setAuthBusy(true);
    try {
      if (!isPreviewMode && getStoredSessionToken()) {
        await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
      }
    } finally {
      clearStoredSessionToken();
      clearDomainState();
      setAuthBusy(false);
      showToast('Anda telah keluar dari sistem.', 'info');
    }
  }, [clearDomainState, isPreviewMode, showToast]);

  const approveRequest = useCallback(
    async (id: string, adminNote?: string, driverName?: string): Promise<boolean> => {
      const cleanedDriver = driverName?.trim() || undefined;
      if (isPreviewMode) {
        setRequests((prev) =>
          prev.map((r) =>
            r.id === id
              ? {
                  ...r,
                  status: 'disetujui',
                  adminNote: adminNote ?? r.adminNote,
                  driverName: cleanedDriver !== undefined ? cleanedDriver : r.driverName,
                }
              : r
          )
        );
        showToast(`Pengajuan #${id} disetujui.`);
        return true;
      }
      try {
        const data = await apiRequest<{ request: LoanRequest; vehicles: Vehicle[] }>(
          `/api/requests/${encodeURIComponent(id)}/status`,
          {
            method: 'PATCH',
            body: {
              status: 'disetujui',
              adminNote,
              ...(driverName !== undefined ? { driverName: driverName.trim() || null } : {}),
            },
          }
        );
        setRequests((prev) => prev.map((r) => (r.id === id ? data.request : r)));
        setVehicles(data.vehicles);
        showToast(`Pengajuan #${id} disetujui.`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal menyetujui pengajuan.', 'danger');
        return false;
      }
    },
    [isPreviewMode, showToast]
  );

  const rejectRequest = useCallback(
    async (id: string, rejectionReason: string): Promise<boolean> => {
      const reason = rejectionReason.trim();
      if (reason.length < 3) {
        showToast('Alasan penolakan wajib diisi minimal 3 karakter.', 'danger');
        return false;
      }
      if (isPreviewMode) {
        setRequests((prev) =>
          prev.map((r) =>
            r.id === id
              ? { ...r, status: 'ditolak', adminNote: reason, rejectionReason: reason }
              : r
          )
        );
        showToast(`Pengajuan #${id} ditolak.`, 'info');
        return true;
      }
      try {
        const data = await apiRequest<{ request: LoanRequest; vehicles: Vehicle[] }>(
          `/api/requests/${encodeURIComponent(id)}/status`,
          { method: 'PATCH', body: { status: 'ditolak', rejectionReason: reason, adminNote: reason } }
        );
        setRequests((prev) => prev.map((r) => (r.id === id ? data.request : r)));
        setVehicles(data.vehicles);
        showToast(`Pengajuan #${id} ditolak.`, 'info');
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal menolak pengajuan.', 'danger');
        return false;
      }
    },
    [isPreviewMode, showToast]
  );

  const cancelRequest = useCallback(
    async (id: string, reason: string): Promise<boolean> => {
      if (isPreviewMode) {
        setRequests((prev) =>
          prev.map((r) =>
            r.id === id
              ? {
                  ...r,
                  status: 'dibatalkan',
                  cancellationReason: reason,
                  cancelledAt: new Date().toISOString(),
                }
              : r
          )
        );
        showToast(`Pengajuan #${id} dibatalkan.`, 'info');
        return true;
      }
      try {
        const data = await apiRequest<{ request: LoanRequest; vehicles: Vehicle[] }>(
          `/api/requests/${encodeURIComponent(id)}/cancel`,
          { method: 'PATCH', body: { reason } }
        );
        setRequests((prev) => prev.map((r) => (r.id === id ? data.request : r)));
        setVehicles(data.vehicles);
        showToast(`Pengajuan #${id} dibatalkan.`, 'info');
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal membatalkan pengajuan.', 'danger');
        return false;
      }
    },
    [isPreviewMode, showToast]
  );

  const createLoanRequest: SipkdContextValue['createLoanRequest'] = useCallback(
    async (input) => {
      const veh = vehicles.find((v) => v.id === input.vehicleId);
      if (!veh) return { ok: false, error: 'Kendaraan tidak ditemukan.' };

      const hasConflict = requests.some(
        (r) =>
          r.vehicleId === input.vehicleId &&
          (r.status === 'menunggu' || r.status === 'disetujui') &&
          rangesOverlap(input.startDatetime, input.endDatetime, r.startDatetime, r.endDatetime)
      );
      if (hasConflict) {
        return { ok: false, error: 'Jadwal bertabrakan dengan pengajuan kendaraan yang sudah ada.' };
      }

      const maintConflict = maintenanceRecords.find(
        (m) =>
          m.vehicleId === input.vehicleId &&
          m.status !== 'selesai' &&
          rangesOverlap(
            input.startDatetime,
            input.endDatetime,
            `${m.startDate}T00:00:00.000Z`,
            `${m.endDate}T23:59:59.000Z`
          )
      );
      if (maintConflict) {
        return {
          ok: false,
          error: `Kendaraan dijadwalkan perawatan pada ${maintConflict.startDate} s.d. ${maintConflict.endDate}.`,
        };
      }

      if (isPreviewMode) {
        const now = new Date();
        const nextReq: LoanRequest = {
          id: `PJM-2026-${String(Math.floor(42 + Math.random() * 900)).padStart(3, '0')}`,
          employeeName: input.employeeName,
          nip: input.nip,
          bidang: input.bidang,
          vehicleId: veh.id,
          vehicleName: veh.name,
          plate: veh.plate,
          destination: input.destination,
          keperluan: input.keperluan || input.destination,
          startDatetime: input.startDatetime,
          endDatetime: input.endDatetime,
          scheduleLabel: formatScheduleLabel(input.startDatetime, input.endDatetime),
          dateLabel: new Intl.DateTimeFormat('id-ID', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          }).format(now),
          needsDriver: Boolean(input.needsDriver || input.driverName?.trim()),
          driverName: input.driverName?.trim() || null,
          status: input.autoApprove ? 'disetujui' : 'menunggu',
          createdAt: now.toISOString(),
        };
        setRequests((prev) => [nextReq, ...prev]);
        showToast(
          input.autoApprove
            ? `Peminjaman #${nextReq.id} tercatat & disetujui.`
            : `Pengajuan #${nextReq.id} berhasil disimpan.`
        );
        return { ok: true };
      }

      try {
        const data = await apiRequest<{ request: LoanRequest; vehicles: Vehicle[] }>(
          '/api/requests',
          {
            method: 'POST',
            body: {
              employeeName: input.employeeName,
              nip: input.nip,
              bidang: input.bidang,
              vehicleId: input.vehicleId,
              destination: input.destination,
              keperluan: input.keperluan || input.destination,
              startDatetime: input.startDatetime,
              endDatetime: input.endDatetime,
              needsDriver: Boolean(input.needsDriver || input.driverName?.trim()),
              driverName: input.driverName?.trim() || null,
              autoApprove: Boolean(input.autoApprove),
            },
          }
        );
        setRequests((prev) => [data.request, ...prev]);
        setVehicles(data.vehicles);
        showToast(`Pengajuan #${data.request.id} berhasil disimpan.`);
        return { ok: true };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Gagal menyimpan pengajuan.';
        showToast(message, 'danger');
        return { ok: false, error: message };
      }
    },
    [isPreviewMode, maintenanceRecords, requests, showToast, vehicles]
  );

  const addVehicle: SipkdContextValue['addVehicle'] = useCallback(
    async (input) => {
      if (isPreviewMode) {
        const id = `veh-${Date.now()}`;
        const token = `KMG-${Math.random().toString(16).slice(2, 10).toUpperCase().padEnd(8, '0')}`;
        const nextNum = vehicles.length + 1;
        const nextVeh: Vehicle = {
          id,
          vehicleCode: input.vehicleCode?.trim().toUpperCase() || `KND-${String(nextNum).padStart(3, '0')}`,
          brand: input.brand?.trim() || input.name.trim().split(/\s+/)[0] || '-',
          ...input,
          status: input.status === 'dibooking_hari_ini' ? 'tersedia' : input.status,
          active: true,
          qrToken: token,
          lastScan: 'Belum pernah di-scan',
          lastScanAt: null,
          image:
            input.category === 'minibus'
              ? '/src/assets/images/car_hiace_1797907461814.jpg'
              : '/src/assets/images/car_innova_zenix_1797907461322.jpg',
          isBookedToday: false,
          hasHistory: false,
          usageCounts: { activeBookings: 0, totalRequests: 0, gateLogs: 0, bastDocs: 0 },
        };
        setVehicles((prev) => [nextVeh, ...prev]);
        showToast(`Kendaraan ${nextVeh.name} (${nextVeh.plate}) ditambahkan.`);
        return { ok: true, vehicleId: id };
      }
      try {
        const data = await apiRequest<{ vehicle: Vehicle }>('/api/vehicles', {
          method: 'POST',
          body: input,
        });
        setVehicles((prev) => [data.vehicle, ...prev]);
        showToast(`Unit ${data.vehicle.name} (${data.vehicle.plate}) ditambahkan.`);
        return { ok: true, vehicleId: data.vehicle.id };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Gagal menambah kendaraan.';
        showToast(message, 'danger');
        return { ok: false, error: message };
      }
    },
    [isPreviewMode, showToast, vehicles.length]
  );

  const updateVehicle: SipkdContextValue['updateVehicle'] = useCallback(
    async (id, patch) => {
      if (isPreviewMode) {
  setVehicles((prev) =>
    prev.map((v) =>
      v.id === id
        ? {
            ...v,
            ...patch,
            image: patch.image === null ? '' : patch.image ?? v.image,
          }
        : v
    )
  );

  showToast('Data kendaraan berhasil diperbarui.');
  return { ok: true };
}
      try {
        const data = await apiRequest<{ vehicle: Vehicle }>(
          `/api/vehicles/${encodeURIComponent(id)}`,
          { method: 'PUT', body: patch }
        );
        setVehicles((prev) => prev.map((v) => (v.id === id ? data.vehicle : v)));
        showToast('Data kendaraan berhasil diperbarui.');
        return { ok: true };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Gagal memperbarui kendaraan.';
        showToast(message, 'danger');
        return { ok: false, error: message };
      }
    },
    [isPreviewMode, showToast]
  );
  const uploadVehicleImage: SipkdContextValue['uploadVehicleImage'] = useCallback(
  async (id, file) => {
    if (isPreviewMode) {
      showToast('Upload foto tidak tersedia dalam mode preview.', 'danger');
      return { ok: false, error: 'Upload foto tidak tersedia dalam mode preview.' };
    }

    try {
      const formData = new FormData();
      formData.append('image', file);

      const data = await apiRequest<{ vehicle: Vehicle }>(
        `/api/vehicles/${encodeURIComponent(id)}/image`,
        {
          method: 'POST',
          formData: formData
        }
      );

      setVehicles((prev) =>
        prev.map((vehicle) =>
          vehicle.id === id ? data.vehicle : vehicle
        )
      );

      showToast('Foto kendaraan berhasil diunggah.');
      return { ok: true };
    } catch (err) {
      const message = err instanceof Error
        ? err.message
        : 'Gagal mengunggah foto kendaraan.';

      showToast(message, 'danger');
      return { ok: false, error: message };
    }
  },
  [isPreviewMode, showToast]
);

  const setVehicleActive: SipkdContextValue['setVehicleActive'] = useCallback(
    async (id, active) => {
      if (isPreviewMode) {
        const target = vehicles.find((v) => v.id === id);
        if (!target) return { ok: false, error: 'Kendaraan tidak ditemukan.' };
        if (!active && target.status === 'dipinjam') {
          const message = 'Kendaraan sedang dipinjam dan belum dikembalikan.';
          showToast(message, 'danger');
          return { ok: false, error: message };
        }
        setVehicles((prev) => prev.map((v) => (v.id === id ? { ...v, active } : v)));
        showToast(
          active
            ? `Kendaraan ${target.plate} diaktifkan kembali.`
            : `Kendaraan ${target.plate} dinonaktifkan. QR Code tidak lagi berlaku untuk transaksi.`,
          'info'
        );
        return { ok: true };
      }
      try {
        const data = await apiRequest<{ vehicle: Vehicle }>(
          `/api/vehicles/${encodeURIComponent(id)}/status`,
          { method: 'PATCH', body: { active } }
        );
        setVehicles((prev) => prev.map((v) => (v.id === id ? data.vehicle : v)));
        showToast(
          active
            ? `Kendaraan ${data.vehicle.plate} diaktifkan kembali.`
            : `Kendaraan ${data.vehicle.plate} dinonaktifkan. QR Code tidak lagi berlaku untuk transaksi.`,
          'info'
        );
        return { ok: true };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Gagal mengubah status aktif kendaraan.';
        showToast(message, 'danger');
        return { ok: false, error: message };
      }
    },
    [isPreviewMode, showToast, vehicles]
  );

  const deleteVehicle: SipkdContextValue['deleteVehicle'] = useCallback(
    async (id) => {
      if (isPreviewMode) {
        const target = vehicles.find((v) => v.id === id);
        if (!target) return { ok: false, error: 'Kendaraan tidak ditemukan.' };
        const hasReq = requests.some((r) => r.vehicleId === id);
        const hasLog = gateLogs.some((l) => l.vehicleId === id);
        if (target.status === 'dipinjam' || hasReq || hasLog) {
          return {
            ok: false,
            canDeactivate: target.status !== 'dipinjam',
            error:
              'Kendaraan memiliki riwayat transaksi atau pengajuan. Nonaktifkan kendaraan agar jejak audit tetap tersimpan.',
          };
        }
        setVehicles((prev) => prev.filter((v) => v.id !== id));
        showToast(`Kendaraan ${target.name} (${target.plate}) dihapus.`);
        return { ok: true };
      }
      try {
        const data = await apiRequest<{ ok: boolean; vehicles: Vehicle[] }>(
          `/api/vehicles/${encodeURIComponent(id)}`,
          { method: 'DELETE' }
        );
        setVehicles(data.vehicles);
        showToast('Kendaraan berhasil dihapus dari data armada.');
        return { ok: true };
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          return {
            ok: false,
            canDeactivate: true,
            error: err.message,
          };
        }
        const message = err instanceof Error ? err.message : 'Gagal menghapus kendaraan.';
        showToast(message, 'danger');
        return { ok: false, error: message };
      }
    },
    [gateLogs, isPreviewMode, requests, showToast, vehicles]
  );

  const resetQrToken = useCallback(
    async (id: string): Promise<boolean> => {
      if (isPreviewMode) {
        const newToken = `SIPKD-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.floor(
          1000 + Math.random() * 8999
        )}`;
        setVehicles((prev) => prev.map((v) => (v.id === id ? { ...v, qrToken: newToken } : v)));
        showToast(`Barcode baru diterbitkan: ${newToken}`, 'info');
        return true;
      }
      try {
        const data = await apiRequest<{ vehicle: Vehicle }>(
          `/api/vehicles/${encodeURIComponent(id)}/reset-qr`,
          { method: 'POST' }
        );
        setVehicles((prev) => prev.map((v) => (v.id === id ? data.vehicle : v)));
        showToast(`Barcode baru diterbitkan: ${data.vehicle.qrToken}`, 'info');
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal mereset barcode.', 'danger');
        return false;
      }
    },
    [isPreviewMode, showToast]
  );

  const addMaintenance: SipkdContextValue['addMaintenance'] = useCallback(
    async (input) => {
      if (isPreviewMode) {
        const veh = vehicles.find((v) => v.id === input.vehicleId);
        if (!veh) return { ok: false, error: 'Kendaraan tidak ditemukan.' };
        if (input.status === 'berlangsung' && veh.status === 'dipinjam') {
          return {
            ok: false,
            error: 'Kendaraan sedang digunakan dan tidak boleh diubah menjadi Perawatan sebelum dikembalikan.',
          };
        }
        const newRecord: MaintenanceRecord = {
          id: `MNT-2026-${String(Math.floor(13 + Math.random() * 900)).padStart(3, '0')}`,
          vehicleId: veh.id,
          vehicleName: veh.name,
          plate: veh.plate,
          jenis: input.jenis,
          bengkel: input.bengkel || '-',
          startDate: input.startDate,
          endDate: input.endDate,
          biayaEstimasi: input.biayaEstimasi || null,
          status: input.status,
          note: input.note || null,
          createdById: user?.id ?? null,
          createdByName: user?.name ?? 'Admin',
          createdByUsername: user?.username ?? 'admin',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          completedAt: input.status === 'selesai' ? new Date().toISOString() : null,
        };
        setMaintenanceRecords((prev) => [newRecord, ...prev]);
        if (input.status === 'berlangsung' && veh.status !== 'dipinjam') {
          setVehicles((prev) =>
            prev.map((v) => (v.id === veh.id ? { ...v, status: 'perawatan' } : v))
          );
        }
        showToast(`Catatan perawatan ${veh.plate} berhasil disimpan.`);
        return { ok: true };
      }

      try {
        const data = await apiRequest<{
          maintenanceRecord: MaintenanceRecord;
          maintenanceRecords: MaintenanceRecord[];
          vehicles: Vehicle[];
        }>('/api/maintenance', {
          method: 'POST',
          body: input,
        });
        setMaintenanceRecords(data.maintenanceRecords);
        setVehicles(data.vehicles);
        showToast(`Catatan perawatan ${data.maintenanceRecord.plate} berhasil disimpan.`);
        return { ok: true };
      } catch (err) {
        if (err instanceof ApiError && err.status === 409 && err.data?.requiresConfirmation) {
          return {
            ok: false,
            error: err.message,
            requiresConfirmation: true,
            conflicts: (err.data.conflicts as MaintenanceConflict[]) || [],
          };
        }
        const message = err instanceof Error ? err.message : 'Gagal menyimpan catatan perawatan.';
        showToast(message, 'danger');
        return { ok: false, error: message };
      }
    },
    [isPreviewMode, showToast, user, vehicles]
  );

  const updateMaintenance: SipkdContextValue['updateMaintenance'] = useCallback(
    async (id, patch) => {
      if (isPreviewMode) {
        const target = maintenanceRecords.find((m) => m.id === id);
        if (!target) return { ok: false, error: 'Catatan perawatan tidak ditemukan.' };
        setMaintenanceRecords((prev) =>
          prev.map((m) =>
            m.id === id
              ? {
                  ...m,
                  ...patch,
                  updatedAt: new Date().toISOString(),
                  completedAt:
                    patch.status === 'selesai' ? m.completedAt || new Date().toISOString() : null,
                }
              : m
          )
        );
        showToast(`Catatan perawatan ${target.plate} berhasil diperbarui.`);
        return { ok: true };
      }

      try {
        const data = await apiRequest<{
          maintenanceRecord: MaintenanceRecord;
          maintenanceRecords: MaintenanceRecord[];
          vehicles: Vehicle[];
        }>(`/api/maintenance/${encodeURIComponent(id)}`, {
          method: 'PUT',
          body: patch,
        });
        setMaintenanceRecords(data.maintenanceRecords);
        setVehicles(data.vehicles);
        showToast(`Catatan perawatan ${data.maintenanceRecord.plate} berhasil diperbarui.`);
        return { ok: true };
      } catch (err) {
        if (err instanceof ApiError && err.status === 409 && err.data?.requiresConfirmation) {
          return {
            ok: false,
            error: err.message,
            requiresConfirmation: true,
            conflicts: (err.data.conflicts as MaintenanceConflict[]) || [],
          };
        }
        const message = err instanceof Error ? err.message : 'Gagal memperbarui catatan perawatan.';
        showToast(message, 'danger');
        return { ok: false, error: message };
      }
    },
    [isPreviewMode, maintenanceRecords, showToast]
  );

  const updateMaintenanceStatus: SipkdContextValue['updateMaintenanceStatus'] = useCallback(
    async (id, status) => {
      if (isPreviewMode) {
        const target = maintenanceRecords.find((m) => m.id === id);
        if (!target) return { ok: false, error: 'Catatan tidak ditemukan.' };
        setMaintenanceRecords((prev) =>
          prev.map((m) => (m.id === id ? { ...m, status, updatedAt: new Date().toISOString() } : m))
        );
        if (status === 'berlangsung') {
          setVehicles((prev) =>
            prev.map((v) =>
              v.id === target.vehicleId && v.status !== 'dipinjam' ? { ...v, status: 'perawatan' } : v
            )
          );
        } else if (status === 'selesai') {
          setVehicles((prev) =>
            prev.map((v) =>
              v.id === target.vehicleId && v.status === 'perawatan' ? { ...v, status: 'tersedia' } : v
            )
          );
        }
        showToast(`Status perawatan ${target.plate} diperbarui.`);
        return { ok: true };
      }

      try {
        const data = await apiRequest<{
          maintenanceRecord: MaintenanceRecord;
          maintenanceRecords: MaintenanceRecord[];
          vehicles: Vehicle[];
        }>(`/api/maintenance/${encodeURIComponent(id)}/status`, {
          method: 'PATCH',
          body: { status },
        });
        setMaintenanceRecords(data.maintenanceRecords);
        setVehicles(data.vehicles);
        showToast(
          status === 'selesai'
            ? `Perawatan ${data.maintenanceRecord.plate} selesai. Status kendaraan disinkronkan.`
            : `Status perawatan ${data.maintenanceRecord.plate} diperbarui.`
        );
        return { ok: true };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Gagal memperbarui status perawatan.';
        showToast(message, 'danger');
        return { ok: false, error: message };
      }
    },
    [isPreviewMode, maintenanceRecords, showToast]
  );

  const simulateGateScan: SipkdContextValue['simulateGateScan'] = useCallback(
    async (input) => {
      const token = input.qrToken.trim().toUpperCase();
      const mode = input.mode ?? 'auto';
      const now = formatNowShort();
      const officerName = user?.name || 'Petugas Satpam';
      const officerId = user?.id || 'usr-satpam-1';

      if (isPreviewMode) {
        const veh = vehicles.find((v) => v.qrToken.toUpperCase() === token);
        if (!veh) {
          const failedLog: GateLog = {
            id: `LOG-${Date.now()}`,
            vehicleId: null,
            loanRequestId: null,
            scannedAt: now.iso,
            timeShort: now.short,
            timeFull: now.full,
            vehicleName: 'Barcode Tidak Dikenal',
            plate: '-',
            borrower: '-',
            officerId,
            officer: officerName,
            scannerDevice: input.scannerDevice || 'Aplikasi Mobile Satpam',
            direction: 'anomali',
            outcome: 'REJECTED',
            odometer: '-',
            fuelLevel: '-',
            qrToken: token,
            note: 'Scan gagal: barcode tidak terdaftar. Status kendaraan tidak berubah.',
          };
          setGateLogs((prev) => [failedLog, ...prev]);
          return {
            status: 'REJECTED',
            title: 'Barcode Tidak Terdaftar',
            message: `Kode "${token}" tidak ditemukan di data kendaraan. Status tidak berubah.`,
            log: failedLog,
          };
        }

        const isActiveMaintenance = maintenanceRecords.some(
          (m) => m.vehicleId === veh.id && m.status === 'berlangsung'
        );

        const wantKeluar =
          mode === 'keluar' || (mode === 'auto' && veh.status !== 'dipinjam');

        if (wantKeluar) {
          if (veh.status === 'perawatan' || isActiveMaintenance) {
            const failLog: GateLog = {
              id: `LOG-${Date.now()}`,
              vehicleId: veh.id,
              loanRequestId: null,
              scannedAt: now.iso,
              timeShort: now.short,
              timeFull: now.full,
              vehicleName: veh.name,
              plate: veh.plate,
              borrower: '-',
              officerId,
              officer: officerName,
              scannerDevice: input.scannerDevice || 'Aplikasi Mobile Satpam',
              direction: 'anomali',
              outcome: 'REJECTED',
              odometer: `${veh.odometer.toLocaleString('id-ID')} km`,
              fuelLevel: '-',
              qrToken: token,
              note: 'Scan keluar ditolak: kendaraan sedang dalam perawatan. Status tetap Perawatan.',
            };
            setGateLogs((prev) => [failLog, ...prev]);
            return {
              status: 'REJECTED',
              title: 'Scan Keluar Ditolak',
              message: `${veh.name} (${veh.plate}) sedang dalam perawatan dan tidak dapat keluar. Status tidak berubah.`,
              vehicle: veh,
              log: failLog,
            };
          }

          if (veh.status === 'dipinjam') {
            const failLog: GateLog = {
              id: `LOG-${Date.now()}`,
              vehicleId: veh.id,
              loanRequestId: null,
              scannedAt: now.iso,
              timeShort: now.short,
              timeFull: now.full,
              vehicleName: veh.name,
              plate: veh.plate,
              borrower: '-',
              officerId,
              officer: officerName,
              scannerDevice: input.scannerDevice || 'Aplikasi Mobile Satpam',
              direction: 'anomali',
              outcome: 'REJECTED',
              odometer: `${veh.odometer.toLocaleString('id-ID')} km`,
              fuelLevel: '-',
              qrToken: token,
              note: 'Scan keluar ditolak: kendaraan sudah berstatus Di Pinjam.',
            };
            setGateLogs((prev) => [failLog, ...prev]);
            return {
              status: 'REJECTED',
              title: 'Kendaraan Sudah Di Pinjam',
              message: `${veh.name} (${veh.plate}) masih tercatat keluar. Gunakan mode Scan Kembali.`,
              vehicle: veh,
              log: failLog,
            };
          }

          const matchedReq = requests.find(
            (r) => r.vehicleId === veh.id && r.status === 'disetujui'
          );
          const borrower = matchedReq?.employeeName || 'Penggunaan Dinas Terverifikasi';

          const trx: UsageTransaction = {
            id: `TRX-${Date.now()}`,
            vehicleId: veh.id,
            vehicleName: veh.name,
            plate: veh.plate,
            loanRequestId: matchedReq?.id ?? null,
            borrower,
            checkoutAt: now.iso,
            checkoutOfficerId: officerId,
            checkoutOfficerName: officerName,
            checkinAt: null,
            checkinOfficerId: null,
            checkinOfficerName: null,
            status: 'berlangsung',
          };
          const okLog: GateLog = {
            id: `LOG-${Date.now()}`,
            vehicleId: veh.id,
            loanRequestId: matchedReq?.id ?? null,
            scannedAt: now.iso,
            timeShort: now.short,
            timeFull: now.full,
            vehicleName: veh.name,
            plate: veh.plate,
            borrower,
            officerId,
            officer: officerName,
            scannerDevice: input.scannerDevice || 'Aplikasi Mobile Satpam',
            direction: 'keluar',
            outcome: 'VALID_KELUAR',
            odometer: input.odometer || `${veh.odometer.toLocaleString('id-ID')} km`,
            fuelLevel: input.fuelLevel || 'Penuh (8/8)',
            qrToken: token,
            note: `Scan keluar berhasil oleh ${officerName}. Transaksi ${trx.id} dibuat, status menjadi Di Pinjam.`,
          };

          const updatedVeh: Vehicle = {
            ...veh,
            status: 'dipinjam',
            lastScan: `Hari ini, ${now.short}`,
            lastScanAt: now.iso,
          };
          setVehicles((prev) => prev.map((v) => (v.id === veh.id ? updatedVeh : v)));
          setUsageTransactions((prev) => [trx, ...prev]);
          setGateLogs((prev) => [okLog, ...prev]);
          return {
            status: 'VALID_KELUAR',
            title: 'Scan Keluar Berhasil',
            message: `${veh.name} (${veh.plate}) tercatat keluar oleh ${officerName}. Status kendaraan berubah menjadi Di Pinjam.`,
            vehicle: updatedVeh,
            log: okLog,
          };
        }

        // Scan Kembali
        if (veh.status !== 'dipinjam') {
          const failLog: GateLog = {
            id: `LOG-${Date.now()}`,
            vehicleId: veh.id,
            loanRequestId: null,
            scannedAt: now.iso,
            timeShort: now.short,
            timeFull: now.full,
            vehicleName: veh.name,
            plate: veh.plate,
            borrower: '-',
            officerId,
            officer: officerName,
            scannerDevice: input.scannerDevice || 'Aplikasi Mobile Satpam',
            direction: 'anomali',
            outcome: 'REJECTED',
            odometer: `${veh.odometer.toLocaleString('id-ID')} km`,
            fuelLevel: '-',
            qrToken: token,
            note: 'Scan kembali ditolak: kendaraan tidak sedang berstatus Di Pinjam.',
          };
          setGateLogs((prev) => [failLog, ...prev]);
          return {
            status: 'REJECTED',
            title: 'Scan Kembali Ditolak',
            message: `${veh.name} (${veh.plate}) tidak berstatus Di Pinjam. Status tidak berubah.`,
            vehicle: veh,
            log: failLog,
          };
        }

        const activeTrx = usageTransactions.find(
          (t) => t.vehicleId === veh.id && t.status === 'berlangsung'
        );
        const nextVehStatus: VehicleStatus = isActiveMaintenance ? 'perawatan' : 'tersedia';
        const updatedVeh: Vehicle = {
          ...veh,
          status: nextVehStatus,
          lastScan: `Hari ini, ${now.short}`,
          lastScanAt: now.iso,
        };

        const okLog: GateLog = {
          id: `LOG-${Date.now()}`,
          vehicleId: veh.id,
          loanRequestId: activeTrx?.loanRequestId ?? null,
          scannedAt: now.iso,
          timeShort: now.short,
          timeFull: now.full,
          vehicleName: veh.name,
          plate: veh.plate,
          borrower: activeTrx?.borrower || '-',
          officerId,
          officer: officerName,
          scannerDevice: input.scannerDevice || 'Aplikasi Mobile Satpam',
          direction: 'masuk',
          outcome: 'VALID_KEMBALI',
          odometer: input.odometer || `${veh.odometer.toLocaleString('id-ID')} km`,
          fuelLevel: input.fuelLevel || '3/4 Tangki',
          qrToken: token,
          note: `Scan kembali berhasil oleh ${officerName}. Status berubah menjadi ${
            nextVehStatus === 'perawatan' ? 'Perawatan' : 'Tersedia'
          }.`,
        };

        setVehicles((prev) => prev.map((v) => (v.id === veh.id ? updatedVeh : v)));
        if (activeTrx) {
          setUsageTransactions((prev) =>
            prev.map((t) =>
              t.id === activeTrx.id
                ? {
                    ...t,
                    status: 'selesai',
                    checkinAt: now.iso,
                    checkinOfficerId: officerId,
                    checkinOfficerName: officerName,
                  }
                : t
            )
          );
          if (activeTrx.loanRequestId) {
            setRequests((prev) =>
              prev.map((r) =>
                r.id === activeTrx.loanRequestId ? { ...r, status: 'selesai' } : r
              )
            );
          }
        }
        setGateLogs((prev) => [okLog, ...prev]);

        return {
          status: 'VALID_KEMBALI',
          title: 'Scan Kembali Berhasil',
          message: `${veh.name} (${veh.plate}) telah kembali. Transaksi ditutup dan status menjadi ${
            nextVehStatus === 'perawatan' ? 'Perawatan' : 'Tersedia'
          }.`,
          vehicle: updatedVeh,
          log: okLog,
        };
      }

      const isSatpamRole = normalizeRole(user?.role || '') === 'satpam';
      const endpoint = isSatpamRole ? '/api/satpam/scan' : '/api/gate/simulate-scan';
      const data = await apiRequest<{
        result: GateScanResponse;
        vehicles: Vehicle[];
        requests: LoanRequest[];
        gateLogs: GateLog[];
        usageTransactions?: UsageTransaction[];
        satpamSummary?: SatpamSummary;
      }>(endpoint, {
        method: 'POST',
        body: {
          qrToken: token,
          mode,
          scannerDevice:
            input.scannerDevice ||
            (isSatpamRole ? 'Kamera QR Mobile/Web Satpam' : 'Simulasi Scanner USB'),
          odometer: input.odometer,
          fuelLevel: input.fuelLevel,
        },
      });
      setVehicles(data.vehicles);
      setRequests(data.requests);
      setGateLogs(data.gateLogs);
      if (data.usageTransactions) {
        setUsageTransactions(data.usageTransactions);
      }
      if (data.satpamSummary) {
        setSatpamSummary(data.satpamSummary);
      }
      return data.result;
    },
    [isPreviewMode, maintenanceRecords, requests, usageTransactions, user, vehicles]
  );

  const downloadReportCsv = useCallback(async () => {
    const header = ['ID', 'Pemohon', 'NIP', 'Bidang', 'Kendaraan', 'Plat', 'Jadwal', 'Tujuan', 'Keperluan', 'Status'];
    const rows = requests.map((r) => [
      r.id,
      r.employeeName,
      r.nip,
      r.bidang,
      r.vehicleName,
      r.plate,
      r.scheduleLabel,
      r.destination,
      r.keperluan || '-',
      r.status,
    ]);
    const csv = [header, ...rows]
      .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'SIPKD_Laporan_Peminjaman.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Rekap laporan peminjaman (CSV) berhasil diunduh.');
  }, [requests, showToast]);

  const addEmployee: SipkdContextValue['addEmployee'] = useCallback(
    async (input) => {
      if (isPreviewMode) {
        const nextEmp: Employee = {
          id: `usr-${Date.now()}`,
          name: input.name,
          nip: input.nip,
          username: input.username || input.nip,
          email: input.email || null,
          unit: input.unit,
          unitKey: input.unitKey,
          jabatan: input.jabatan,
          phone: input.phone,
          role: input.role,
          active: true,
          totalLoans: 0,
        };
        setEmployees((prev) => [nextEmp, ...prev]);
        showToast(`Akun ${nextEmp.name} berhasil ditambahkan.`);
        return true;
      }
      try {
        const data = await apiRequest<{ employee: Employee }>('/api/employees', {
          method: 'POST',
          body: {
            ...input,
            role: normalizeRole(input.role),
          },
        });
        setEmployees((prev) => [
          {
            ...data.employee,
            role: normalizeRole(data.employee.role),
            active: data.employee.active ?? true,
          },
          ...prev,
        ]);
        showToast(`Akun ${data.employee.name} berhasil ditambahkan.`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal menambah akun.', 'danger');
        return false;
      }
    },
    [isPreviewMode, showToast]
  );

  const updateEmployee: SipkdContextValue['updateEmployee'] = useCallback(
    async (id, patch) => {
      if (isPreviewMode) {
        setEmployees((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
        showToast('Data akun pengguna diperbarui.');
        return true;
      }
      try {
        const data = await apiRequest<{ employee: Employee }>(
          `/api/employees/${encodeURIComponent(id)}`,
          {
            method: 'PUT',
            body: {
              ...patch,
              ...(patch.role ? { role: normalizeRole(patch.role) } : {}),
            },
          }
        );
        setEmployees((prev) =>
          prev.map((e) =>
            e.id === id
              ? { ...data.employee, role: normalizeRole(data.employee.role), active: data.employee.active ?? true }
              : e
          )
        );
        showToast(`Data akun ${data.employee.name} diperbarui.`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal memperbarui akun.', 'danger');
        return false;
      }
    },
    [isPreviewMode, showToast]
  );

  const setEmployeeActive = useCallback(
    async (id: string, active: boolean): Promise<boolean> => {
      if (isPreviewMode) {
        if (id === user?.id && !active) {
          showToast('Super Admin tidak dapat menonaktifkan akun sendiri.', 'danger');
          return false;
        }
        setEmployees((prev) => prev.map((e) => (e.id === id ? { ...e, active } : e)));
        showToast(active ? 'Akun pengguna diaktifkan kembali.' : 'Akun pengguna dinonaktifkan.', 'info');
        return true;
      }
      try {
        const data = await apiRequest<{ employee: Employee }>(
          `/api/employees/${encodeURIComponent(id)}/status`,
          { method: 'PATCH', body: { active } }
        );
        setEmployees((prev) =>
          prev.map((e) =>
            e.id === id
              ? { ...data.employee, role: normalizeRole(data.employee.role), active: data.employee.active ?? active }
              : e
          )
        );
        showToast(
          active
            ? `Akun ${data.employee.name} diaktifkan kembali.`
            : `Akun ${data.employee.name} dinonaktifkan dan sesi loginnya dicabut.`,
          'info'
        );
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal mengubah status akun.', 'danger');
        return false;
      }
    },
    [isPreviewMode, showToast, user?.id]
  );

  const resetEmployeePassword = useCallback(
    async (id: string, newPassword: string): Promise<boolean> => {
      if (isPreviewMode) {
        showToast('Kata sandi akun berhasil diperbarui (pratinjau UI).');
        return true;
      }
      try {
        await apiRequest(`/api/employees/${encodeURIComponent(id)}/reset-password`, {
          method: 'POST',
          body: { newPassword },
        });
        showToast('Kata sandi akun berhasil diperbarui.');
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal mereset kata sandi.', 'danger');
        return false;
      }
    },
    [isPreviewMode, showToast]
  );

  const updateSettings = useCallback(
    async (next: AppSettings): Promise<boolean> => {
      if (isPreviewMode) {
        setSettings(next);
        setPegawaiPolicy((p) => ({
          ...p,
          serviceHours: next.serviceHours,
          maxLoanDays: next.maxLoanDays,
          minLeadDays: next.minLeadDays,
        }));
        showToast('Pengaturan layanan berhasil disimpan.');
        return true;
      }
      try {
        const data = await apiRequest<{ settings: AppSettings }>('/api/settings', {
          method: 'PUT',
          body: next,
        });
        setSettings({ ...next, ...data.settings });
        showToast('Pengaturan layanan tersimpan.');
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.', 'danger');
        return false;
      }
    },
    [isPreviewMode, showToast]
  );

  const checkPegawaiAvailability: SipkdContextValue['checkPegawaiAvailability'] = useCallback(
    async ({ vehicleId, startDatetime, endDatetime }) => {
      const minLead = pegawaiPolicy.minLeadDays || 7;

      const checkSingle = (v: PegawaiVehicle): { available: boolean; reason?: string } => {
        if (v.status === 'perawatan') {
          return { available: false, reason: 'Kendaraan sedang dalam perawatan.' };
        }
        const maintConflict = v.upcomingBookings.find(
          (slot) =>
            slot.type === 'maintenance' &&
            rangesOverlap(startDatetime, endDatetime, slot.startDatetime, slot.endDatetime)
        );
        if (maintConflict) {
          return {
            available: false,
            reason: `Kendaraan dalam jadwal perawatan (${maintConflict.scheduleLabel}).`,
          };
        }
        if (isBeforeMinLeadDays(startDatetime, minLead)) {
          return {
            available: false,
            reason: `Pengajuan minimal ${minLead} hari kalender sebelum tanggal mulai.`,
          };
        }
        const bookingConflict = v.upcomingBookings.find(
          (slot) =>
            slot.type !== 'maintenance' &&
            rangesOverlap(startDatetime, endDatetime, slot.startDatetime, slot.endDatetime)
        );
        if (bookingConflict) {
          return {
            available: false,
            reason: `Jadwal bentrok dengan pemesanan ${bookingConflict.scheduleLabel}.`,
          };
        }
        return { available: true, reason: 'Kendaraan tersedia pada jadwal pilihan.' };
      };

      if (isPreviewMode) {
        if (vehicleId) {
          const found = pegawaiVehicles.find((v) => v.id === vehicleId);
          if (!found) return { available: false, reason: 'Kendaraan tidak ditemukan.' };
          const res = checkSingle(found);
          return {
            available: res.available,
            reason: res.reason,
          };
        }
        const map: Record<string, { available: boolean; reason?: string }> = {};
        pegawaiVehicles.forEach((v) => {
          map[v.id] = checkSingle(v);
        });
        return { availability: map };
      }

      const params = new URLSearchParams({ startDatetime, endDatetime });
      if (vehicleId) params.set('vehicleId', vehicleId);
      return apiRequest<PegawaiAvailabilityCheckResult>(
        `/api/pegawai/vehicles/check-availability?${params.toString()}`
      );
    },
    [isPreviewMode, pegawaiPolicy.minLeadDays, pegawaiVehicles]
  );

  const submitPegawaiRequest: SipkdContextValue['submitPegawaiRequest'] = useCallback(
    async (input) => {
      const minLead = pegawaiPolicy.minLeadDays || 7;
      if (new Date(input.endDatetime).getTime() <= new Date(input.startDatetime).getTime()) {
        const msg = 'Tanggal & waktu pengembalian harus setelah tanggal & waktu mulai peminjaman.';
        showToast(msg, 'danger');
        return { ok: false, error: msg };
      }
      if (isBeforeMinLeadDays(input.startDatetime, minLead)) {
        const msg = `Pengajuan wajib minimal ${minLead} hari kalender sebelum tanggal mulai peminjaman.`;
        showToast(msg, 'danger');
        return { ok: false, error: msg };
      }

      if (isPreviewMode) {
        const veh = vehicles.find((v) => v.id === input.vehicleId);
        if (!veh) return { ok: false, error: 'Kendaraan tidak ditemukan.' };
        const now = new Date();
        const newReq: LoanRequest = {
          id: `PJM-2026-${String(Math.floor(42 + Math.random() * 900)).padStart(3, '0')}`,
          employeeId: user?.id || 'usr-peg-1',
          employeeName: pegawaiProfile?.name || user?.name || 'Pegawai',
          nip: pegawaiProfile?.nip || user?.nip || '-',
          bidang: pegawaiProfile?.unit || user?.unit || '-',
          employeeEmail: pegawaiProfile?.email || null,
          employeePhone: pegawaiProfile?.phone || null,
          vehicleId: veh.id,
          vehicleName: veh.name,
          plate: veh.plate,
          destination: input.destination,
          keperluan: input.keperluan,
          startDatetime: input.startDatetime,
          endDatetime: input.endDatetime,
          scheduleLabel: formatScheduleLabel(input.startDatetime, input.endDatetime),
          dateLabel: new Intl.DateTimeFormat('id-ID', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          }).format(now),
          needsDriver: Boolean(input.needsDriver),
          driverName: null,
          status: 'menunggu',
          createdAt: now.toISOString(),
        };
        setRequests((prev) => [newReq, ...prev]);
        showToast(`Pengajuan #${newReq.id} berhasil dikirim (Menunggu Persetujuan).`);
        return { ok: true, request: newReq };
      }

      try {
        const data = await apiRequest<{
          request: LoanRequest;
          requests: PegawaiLoanRequest[];
          vehicles: PegawaiVehicle[];
        }>('/api/pegawai/requests', {
          method: 'POST',
          body: {
            vehicleId: input.vehicleId,
            startDatetime: input.startDatetime,
            endDatetime: input.endDatetime,
            destination: input.destination,
            keperluan: input.keperluan,
            needsDriver: Boolean(input.needsDriver),
          },
        });

        setPegawaiRequests(data.requests);
        setPegawaiVehicles(data.vehicles);
        showToast(`Pengajuan #${data.request.id} berhasil dikirim (Menunggu Persetujuan).`);
        return { ok: true, request: data.request };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Gagal mengirim pengajuan peminjaman.';
        showToast(message, 'danger');
        return { ok: false, error: message };
      }
    },
    [isPreviewMode, pegawaiPolicy.minLeadDays, pegawaiProfile, showToast, user, vehicles]
  );

  const cancelPegawaiRequest = useCallback(
    async (id: string, reason: string): Promise<boolean> => {
      if (isPreviewMode) {
        setRequests((prev) =>
          prev.map((r) =>
            r.id === id
              ? {
                  ...r,
                  status: 'dibatalkan',
                  cancellationReason: reason,
                  cancelledAt: new Date().toISOString(),
                }
              : r
          )
        );
        showToast(`Pengajuan #${id} berhasil dibatalkan.`, 'info');
        return true;
      }
      try {
        const data = await apiRequest<{
          request: LoanRequest;
          requests: PegawaiLoanRequest[];
          vehicles: PegawaiVehicle[];
        }>(`/api/pegawai/requests/${encodeURIComponent(id)}/cancel`, {
          method: 'PATCH',
          body: { reason },
        });
        setPegawaiRequests(data.requests);
        setPegawaiVehicles(data.vehicles);
        showToast(`Pengajuan #${id} berhasil dibatalkan.`, 'info');
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal membatalkan pengajuan.', 'danger');
        return false;
      }
    },
    [isPreviewMode, showToast]
  );

  const updatePegawaiPhone = useCallback(
    async (phone: string): Promise<boolean> => {
      if (isPreviewMode) {
        setPegawaiProfile((prev) => (prev ? { ...prev, phone } : prev));
        showToast('Nomor HP / WhatsApp berhasil diperbarui.');
        return true;
      }
      try {
        const data = await apiRequest<{ profile: Employee }>('/api/pegawai/profile', {
          method: 'PUT',
          body: { phone },
        });
        setPegawaiProfile(data.profile);
        showToast('Nomor HP / WhatsApp berhasil diperbarui.');
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal memperbarui nomor HP.', 'danger');
        return false;
      }
    },
    [isPreviewMode, showToast]
  );

  return (
    <SipkdContext.Provider
      value={{
        authReady,
        authBusy,
        dataLoading,
        isPreviewMode,
        user,
        vehicles,
        requests,
        gateLogs,
        usageTransactions,
        satpamSummary,
        maintenanceRecords,
        employees,
        pendingRegistrationsCount,
        setPendingRegistrationsCount,
        settings,
        toast,
        login,
        enterPreviewRole,
        logout,
        refreshAll: loadAdminBootstrap,
        refreshSatpamData: loadSatpamBootstrap,
        approveRequest,
        rejectRequest,
        cancelRequest,
        createLoanRequest,
        addVehicle,
        updateVehicle,
        uploadVehicleImage,
        setVehicleActive,
        deleteVehicle,
        resetQrToken,
        addMaintenance,
        updateMaintenance,
        updateMaintenanceStatus,
        simulateGateScan,
        downloadReportCsv,
        addEmployee,
        updateEmployee,
        setEmployeeActive,
        resetEmployeePassword,
        updateSettings,
        pegawaiProfile,
        pegawaiVehicles,
        pegawaiRequests,
        pegawaiPolicy,
        refreshPegawaiData: loadPegawaiBootstrap,
        checkPegawaiAvailability,
        submitPegawaiRequest,
        cancelPegawaiRequest,
        updatePegawaiPhone,
        showToast,
        dismissToast,
      }}
    >
      {children}
    </SipkdContext.Provider>
  );
}

export function useSipkd() {
  const ctx = useContext(SipkdContext);
  if (!ctx) throw new Error('useSipkd must be used inside SipkdProvider');
  return ctx;
}
