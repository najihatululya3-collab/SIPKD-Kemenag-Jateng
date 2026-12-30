import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Eye,
  History,
  KeyRound,
  Loader2,
  Pencil,
  Power,
  ScanBarcode,
  Search,
  Shield,
  ShieldCheck,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { useSipkd } from '../context/SipkdContext';
import { apiRequest } from '../lib/api';
import {
  AccountAuditLog,
  AdminRoute,
  Employee,
  UserRole,
  normalizeRole,
  roleDisplayLabel,
} from '../types';
import { AdminLayout } from './AdminLayout';
import { Modal } from './ui';

function formatDateTimeWib(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const formatted = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
  return `${formatted} WIB`;
}

function formatDateWib(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

const AUDIT_ACTION_LABELS: Record<string, string> = {
  register_pegawai: 'Pendaftaran Pegawai',
  approve_registration: 'Setujui Pendaftaran',
  reject_registration: 'Tolak Pendaftaran',
  create_account: 'Tambah Akun',
  create_super_admin: 'Tambah Super Admin',
  promote_super_admin: 'Promosi Super Admin',
  update_account: 'Ubah Akun',
  role_change: 'Ubah Role',
  activate_account: 'Aktifkan Akun',
  deactivate_account: 'Nonaktifkan Akun',
  reset_password: 'Reset Password',
  self_change_password: 'Ganti Password Sendiri',
};

export function DataPegawaiPage({ onNavigate }: { onNavigate: (route: AdminRoute) => void }) {
  const {
    user,
    employees,
    refreshAll,
    showToast,
    addEmployee,
    updateEmployee,
    setEmployeeActive,
    resetEmployeePassword,
  } = useSipkd();
  const isSuperAdmin = normalizeRole(user?.role || '') === 'super_admin';

  const [tab, setTab] = useState<'accounts' | 'audit'>('accounts');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [selectedId, setSelectedId] = useState<string>(employees[0]?.id ?? '');
  const [addOpen, setAddOpen] = useState(false);
  const [editEmp, setEditEmp] = useState<Employee | null>(null);
  const [resetTarget, setResetTarget] = useState<Employee | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);

  const [auditLogs, setAuditLogs] = useState<AccountAuditLog[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  // Dedicated secure Super Admin creation modal
  const [saOpen, setSaOpen] = useState(false);
  const [saBusy, setSaBusy] = useState(false);
  const [saError, setSaError] = useState('');
  const [saForm, setSaForm] = useState({
    name: '',
    nip: '',
    username: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    currentPassword: '',
    setupCode: '',
  });

  const [form, setForm] = useState({
    name: '',
    nip: '',
    username: '',
    password: '',
    email: '',
    unitKey: 'madrasah' as Employee['unitKey'],
    jabatan: '',
    phone: '',
    role: 'pegawai' as UserRole,
  });

  const unitMap: Record<Employee['unitKey'], string> = {
    madrasah: 'Bidang Pendidikan Madrasah',
    urais: 'Bidang Urusan Agama Islam',
    phu: 'Bidang Penyelenggaraan Haji & Umrah',
    umum: 'Subbag Umum & BMN',
    keamanan: 'Pos Gerbang Keamanan',
  };

  const loadAuditLogs = useCallback(async () => {
    if (!isSuperAdmin) return;
    setAuditLoading(true);
    try {
      const data = await apiRequest<{ auditLogs: AccountAuditLog[] }>('/api/employees/audit-logs');
      setAuditLogs(data.auditLogs || []);
    } catch {
      // Handled gracefully
    } finally {
      setAuditLoading(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    if (isSuperAdmin && tab === 'audit') {
      void loadAuditLogs();
    }
  }, [isSuperAdmin, tab, loadAuditLogs]);

  const activeSuperAdminCount = useMemo(
    () =>
      employees.filter(
        (e) => normalizeRole(e.role) === 'super_admin' && e.active !== false
      ).length,
    [employees]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((emp) => {
      const matchQ =
        !q ||
        emp.id.toLowerCase().includes(q) ||
        emp.name.toLowerCase().includes(q) ||
        emp.nip.toLowerCase().includes(q) ||
        (emp.username || '').toLowerCase().includes(q) ||
        (emp.email || '').toLowerCase().includes(q);
      const matchRole = roleFilter === 'all' || normalizeRole(emp.role) === roleFilter;
      const matchStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' ? emp.active !== false : emp.active === false);
      return matchQ && matchRole && matchStatus;
    });
  }, [employees, search, roleFilter, statusFilter]);

  const selected = filtered.find((e) => e.id === selectedId) ?? filtered[0] ?? employees[0] ?? null;

  // Guard tambahan agar Admin, Pegawai, atau Satpam tidak pernah bisa membuka halaman ini
  if (!isSuperAdmin) {
    return (
      <AdminLayout
        activeRoute="dashboard"
        onNavigate={onNavigate}
        headerTitle="Akses Dibatasi"
      >
        <div className="bg-white border border-light-outline-variant/60 rounded-2xl p-8 text-center flex flex-col items-center gap-3">
          <Shield className="w-8 h-8 text-danger" />
          <h2 className="font-headline text-[18px] font-semibold text-light-on-surface">
            Halaman Khusus Super Admin
          </h2>
          <p className="text-[14px] text-light-on-surface-variant max-w-md">
            Peran Admin tidak memiliki izin untuk mengelola akun pengguna, Admin, Pegawai, maupun
            akun Satpam.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="mt-2 px-4 py-2 rounded-lg bg-light-primary text-white text-[13px] font-medium cursor-pointer"
          >
            Kembali ke Dashboard
          </button>
        </div>
      </AdminLayout>
    );
  }

  const openAdd = () => {
    setForm({
      name: '',
      nip: '',
      username: '',
      password: '',
      email: '',
      unitKey: 'madrasah',
      jabatan: '',
      phone: '',
      role: 'pegawai',
    });
    setAddOpen(true);
  };

  const openEdit = (emp: Employee) => {
    setForm({
      name: emp.name,
      nip: emp.nip,
      username: emp.username ?? '',
      password: '',
      email: emp.email ?? '',
      unitKey: emp.unitKey,
      jabatan: emp.jabatan,
      phone: emp.phone,
      role: normalizeRole(emp.role),
    });
    setEditEmp(emp);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.nip.trim()) return;

    const effectiveUnitKey: Employee['unitKey'] =
      form.role === 'satpam' ? 'keamanan' : form.unitKey;

    if (editEmp) {
      const ok = await updateEmployee(editEmp.id, {
        name: form.name.trim(),
        nip: form.nip.trim(),
        username: form.username.trim() || null,
        email: form.email.trim() || null,
        unitKey: effectiveUnitKey,
        unit: unitMap[effectiveUnitKey],
        jabatan:
          form.jabatan.trim() ||
          (form.role === 'satpam' ? 'Petugas Keamanan' : 'Staf Pelaksana'),
        phone: form.phone.trim() || '-',
        role: form.role,
      });
      if (ok) {
        setEditEmp(null);
        if (tab === 'audit') void loadAuditLogs();
      }
      return;
    }

    const ok = await addEmployee({
      name: form.name.trim(),
      nip: form.nip.trim(),
      username: form.username.trim() || undefined,
      password: form.password.trim() || undefined,
      email: form.email.trim() || undefined,
      unitKey: effectiveUnitKey,
      unit: unitMap[effectiveUnitKey],
      jabatan:
        form.jabatan.trim() ||
        (form.role === 'satpam' ? 'Petugas Keamanan' : 'Staf Pelaksana'),
      phone: form.phone.trim() || '0812-0000-0000',
      role: form.role,
    });
    if (ok) {
      setAddOpen(false);
      if (tab === 'audit') void loadAuditLogs();
    }
  };

  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    if (!resetTarget) return;
    if (newPassword.trim().length < 6) {
      setResetError('Kata sandi baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetError('Konfirmasi kata sandi tidak cocok.');
      return;
    }
    const ok = await resetEmployeePassword(resetTarget.id, newPassword.trim());
    if (ok) {
      setResetTarget(null);
      setNewPassword('');
      setConfirmPassword('');
      if (tab === 'audit') void loadAuditLogs();
    }
  };

  const handleToggleActive = async (emp: Employee) => {
    if (emp.accountStatus === 'menunggu_verifikasi' || emp.accountStatus === 'ditolak') {
      onNavigate('verifikasi-pegawai');
      return;
    }
    const ok = await setEmployeeActive(emp.id, emp.active === false);
    if (ok && tab === 'audit') {
      void loadAuditLogs();
    }
  };

  const handleCreateSuperAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaError('');
    if (saForm.password.length < 8) {
      setSaError('Kata sandi Super Admin baru minimal 8 karakter.');
      return;
    }
    if (saForm.password !== saForm.confirmPassword) {
      setSaError('Konfirmasi kata sandi tidak cocok.');
      return;
    }
    if (!saForm.currentPassword) {
      setSaError('Konfirmasi kata sandi akun Super Admin Anda wajib diisi.');
      return;
    }
    if (saForm.setupCode.trim().length < 8) {
      setSaError('Kode otorisasi server (SUPER_ADMIN_SETUP_CODE) wajib diisi minimal 8 karakter.');
      return;
    }
    setSaBusy(true);
    try {
      await apiRequest('/api/employees/super-admin', {
        method: 'POST',
        body: {
          name: saForm.name.trim(),
          nip: saForm.nip.trim(),
          username: saForm.username.trim() || undefined,
          email: saForm.email.trim(),
          phone: saForm.phone.trim() || '-',
          password: saForm.password,
          confirmPassword: saForm.confirmPassword,
          currentPassword: saForm.currentPassword,
          setupCode: saForm.setupCode.trim(),
        },
      });
      showToast(`Akun Super Admin baru (${saForm.name.trim()}) berhasil dibuat.`);
      setSaOpen(false);
      setSaForm({
        name: '',
        nip: '',
        username: '',
        email: '',
        phone: '',
        password: '',
        confirmPassword: '',
        currentPassword: '',
        setupCode: '',
      });
      await refreshAll();
      if (tab === 'audit') void loadAuditLogs();
    } catch (err) {
      setSaError(err instanceof Error ? err.message : 'Gagal membuat akun Super Admin.');
    } finally {
      setSaBusy(false);
    }
  };

  const counts = {
    all: employees.length,
    admin: employees.filter((e) => normalizeRole(e.role) === 'admin').length,
    pegawai: employees.filter((e) => normalizeRole(e.role) === 'pegawai').length,
    satpam: employees.filter((e) => normalizeRole(e.role) === 'satpam').length,
    super_admin: employees.filter((e) => normalizeRole(e.role) === 'super_admin').length,
  };

  const roleBadgeClass = (role: Employee['role']) => {
    const r = normalizeRole(role);
    if (r === 'super_admin') return 'bg-kemenag-green-dark text-white';
    if (r === 'admin') return 'bg-kemenag-gold-soft text-[#78590C]';
    if (r === 'satpam') return 'bg-light-surface-container text-light-on-surface';
    return 'bg-kemenag-green-tint text-kemenag-green-dark';
  };

  const isSelectedLastSuperAdmin = Boolean(
    selected &&
      normalizeRole(selected.role) === 'super_admin' &&
      selected.active !== false &&
      activeSuperAdminCount <= 1
  );

  const isSelectedSelf = Boolean(selected && selected.id === user?.id);

  return (
    <AdminLayout
      activeRoute="pengguna"
      onNavigate={onNavigate}
      breadcrumb="Kelola Akun Pengguna"
      headerTitle="Manajemen Akun Pengguna"
      headerMeta="Khusus Super Admin — kelola akun Admin, Pegawai, dan Satpam serta riwayat audit perubahan akun."
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSaError('');
              setSaOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-[10px] border border-light-primary/40 bg-kemenag-green-tint/50 text-kemenag-green-dark text-[13px] font-medium hover:bg-kemenag-green-tint transition-colors cursor-pointer whitespace-nowrap"
          >
            <Shield className="w-4 h-4" />
            <span>Tambah Super Admin</span>
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[10px] bg-light-primary text-white text-[13px] font-medium shadow-sm hover:bg-kemenag-green-dark transition-colors cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            <span>Tambah Akun</span>
          </button>
        </div>
      }
    >
      {/* Tabs: Daftar Akun / Audit Log */}
      <div className="flex items-center gap-1.5 p-1 rounded-xl bg-white border border-light-outline-variant/60 w-fit">
        <button
          type="button"
          onClick={() => setTab('accounts')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
            tab === 'accounts'
              ? 'bg-kemenag-green text-white'
              : 'text-light-on-surface-variant hover:bg-light-surface'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Daftar Akun ({employees.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('audit')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
            tab === 'audit'
              ? 'bg-kemenag-green text-white'
              : 'text-light-on-surface-variant hover:bg-light-surface'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Audit Log Akun</span>
        </button>
      </div>

      {tab === 'accounts' ? (
        <>
          {/* Filter Bar */}
          <section className="bg-white border border-light-outline-variant/60 rounded-xl p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: `Semua (${counts.all})` },
                    { id: 'super_admin', label: `Super Admin (${counts.super_admin})` },
                    { id: 'admin', label: `Admin (${counts.admin})` },
                    { id: 'pegawai', label: `Pegawai (${counts.pegawai})` },
                    { id: 'satpam', label: `Satpam (${counts.satpam})` },
                  ] as Array<{ id: 'all' | UserRole; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setRoleFilter(item.id)}
                    className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                      roleFilter === item.id
                        ? 'bg-light-primary text-white'
                        : 'bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <select
                  aria-label="Filter Status Akun"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')
                  }
                  className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none cursor-pointer"
                >
                  <option value="all">Semua Status</option>
                  <option value="active">Aktif</option>
                  <option value="inactive">Nonaktif</option>
                </select>

                <div className="relative flex-1 sm:w-64">
                  <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari nama, NIP, username, email, ID..."
                    aria-label="Cari akun pengguna"
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Split Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-[1fr_350px] gap-5 items-start">
            <section className="bg-white border border-light-outline-variant/60 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-light-surface-container-low/70 border-b border-light-outline-variant/60 text-[12px] font-medium text-light-on-surface-variant">
                      <th scope="col" className="px-4 py-3 whitespace-nowrap">Nama &amp; Identitas</th>
                      <th scope="col" className="px-3 py-3 whitespace-nowrap">Username / Email</th>
                      <th scope="col" className="px-3 py-3 whitespace-nowrap">Role &amp; Status</th>
                      <th scope="col" className="px-3 py-3 whitespace-nowrap">Dibuat</th>
                      <th scope="col" className="px-4 py-3 text-right whitespace-nowrap">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant/40 text-[13px]">
                    {filtered.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-light-on-surface-variant">
                          Tidak ada akun pengguna yang sesuai dengan filter.
                        </td>
                      </tr>
                    ) : (
                      filtered.map((emp) => {
                        const active = selected?.id === emp.id;
                        const norm = normalizeRole(emp.role);
                        return (
                          <tr
                            key={emp.id}
                            onClick={() => setSelectedId(emp.id)}
                            className={`cursor-pointer transition-colors ${
                              active ? 'bg-kemenag-green-tint/40' : 'hover:bg-light-surface/60'
                            }`}
                          >
                            <td className="px-4 py-3.5 align-middle">
                              <div className="flex flex-col">
                                <span className="font-medium text-light-on-surface">{emp.name}</span>
                                <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                                  {emp.nip} · {emp.id}
                                </span>
                              </div>
                            </td>
                            <td className="px-3 py-3.5 align-middle">
                              <div className="flex flex-col">
                                <span className="font-mono text-[12px] text-light-on-surface">
                                  @{emp.username || emp.nip}
                                </span>
                                <span className="text-[11px] text-light-on-surface-variant truncate max-w-[180px]">
                                  {emp.email || '-'}
                                </span>
                              </div>
                            </td>
                            <td className="px-3 py-3.5 align-middle">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${roleBadgeClass(
                                    emp.role
                                  )}`}
                                >
                                  {norm === 'super_admin' && <Shield className="w-3 h-3" />}
                                  {norm === 'admin' && <ShieldCheck className="w-3 h-3" />}
                                  {norm === 'satpam' && <ScanBarcode className="w-3 h-3" />}
                                  <span>{roleDisplayLabel(emp.role)}</span>
                                </span>
                                {emp.accountStatus === 'menunggu_verifikasi' ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-kemenag-gold-soft text-[#78590C] text-[11px] font-semibold">
                                    Menunggu Verifikasi
                                  </span>
                                ) : emp.accountStatus === 'ditolak' ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-danger/10 text-danger text-[11px] font-semibold">
                                    Ditolak
                                  </span>
                                ) : emp.active === false ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-danger/10 text-danger text-[11px] font-semibold">
                                    Nonaktif
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-kemenag-green-tint/80 text-kemenag-green-dark text-[11px] font-medium">
                                    Aktif
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-3.5 align-middle text-[12px] text-light-on-surface-variant whitespace-nowrap tabular-nums">
                              {formatDateWib(emp.createdAt)}
                            </td>
                            <td className="px-4 py-3.5 align-middle text-right">
                              <div
                                className="inline-flex items-center gap-1.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => setSelectedId(emp.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-white text-light-on-surface hover:bg-light-surface-container-low text-[12px] font-medium cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Detail</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEdit(emp)}
                                  aria-label={`Edit ${emp.name}`}
                                  className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Right Detail Panel */}
            <aside className="bg-white border border-light-outline-variant/60 rounded-xl p-5 flex flex-col gap-4 sticky top-0">
              {selected && (
                <>
                  <div className="flex items-center gap-3 border-b border-light-outline-variant/50 pb-3.5">
                    <div className="w-11 h-11 rounded-full bg-kemenag-green-tint text-kemenag-green-dark flex items-center justify-center shrink-0">
                      <User className="w-5 h-5" />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <h2 className="font-headline text-[15px] font-semibold text-light-on-surface truncate">
                        {selected.name}
                      </h2>
                      <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                        ID: {selected.id}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5 text-[13px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-light-on-surface-variant">NIP / ID</span>
                      <span className="font-mono text-[12px] text-light-on-surface tabular-nums">
                        {selected.nip}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-light-on-surface-variant">Username Login</span>
                      <span className="font-mono text-[12px] font-semibold text-light-on-surface">
                        @{selected.username || selected.nip}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-light-on-surface-variant">Email</span>
                      <span className="text-[12px] text-light-on-surface truncate max-w-[190px]">
                        {selected.email || '-'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-light-on-surface-variant">Peran</span>
                      <span className="font-semibold text-light-primary">
                        {roleDisplayLabel(selected.role)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-light-on-surface-variant">Unit Kerja</span>
                      <span className="font-medium text-light-on-surface text-right">
                        {selected.unit}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-light-on-surface-variant">Jabatan</span>
                      <span className="text-light-on-surface text-right">{selected.jabatan}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-light-on-surface-variant">Status Akun</span>
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-semibold ${
                          selected.accountStatus === 'menunggu_verifikasi'
                            ? 'bg-kemenag-gold-soft text-[#78590C]'
                            : selected.accountStatus === 'ditolak' || selected.active === false
                            ? 'bg-danger/10 text-danger'
                            : 'bg-kemenag-green-tint text-kemenag-green-dark'
                        }`}
                      >
                        {selected.accountStatus === 'menunggu_verifikasi'
                          ? 'Menunggu Verifikasi'
                          : selected.accountStatus === 'ditolak'
                          ? 'Ditolak'
                          : selected.active === false
                          ? 'Nonaktif'
                          : 'Aktif'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-light-on-surface-variant">No. Telepon</span>
                      <span className="font-mono text-[12px] text-light-on-surface tabular-nums">
                        {selected.phone}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-light-on-surface-variant">Tanggal Dibuat</span>
                      <span className="text-[12px] text-light-on-surface tabular-nums text-right">
                        {formatDateTimeWib(selected.createdAt)}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-light-outline-variant/50 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(selected)}
                      className="w-full px-3 py-2 rounded-lg border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low text-[13px] font-medium transition-colors cursor-pointer"
                    >
                      Ubah Data &amp; Peran
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResetTarget(selected);
                        setNewPassword('');
                        setConfirmPassword('');
                        setResetError(null);
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-light-primary text-light-primary hover:bg-kemenag-green-tint text-[13px] font-medium transition-colors cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4" />
                      <span>Reset Kata Sandi</span>
                    </button>
                    <button
                      type="button"
                      disabled={
                        selected.active !== false && (isSelectedSelf || isSelectedLastSuperAdmin)
                      }
                      onClick={() => void handleToggleActive(selected)}
                      className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                        selected.accountStatus === 'menunggu_verifikasi' ||
                        selected.accountStatus === 'ditolak'
                          ? 'bg-kemenag-gold-soft text-[#78590C] hover:bg-kemenag-gold/40'
                          : selected.active === false
                          ? 'bg-light-primary text-white hover:bg-kemenag-green-dark'
                          : 'border border-danger/40 text-danger hover:bg-danger hover:text-white'
                      }`}
                    >
                      <Power className="w-4 h-4" />
                      <span>
                        {selected.accountStatus === 'menunggu_verifikasi' ||
                        selected.accountStatus === 'ditolak'
                          ? 'Buka Verifikasi Pendaftaran'
                          : selected.active === false
                          ? 'Aktifkan Akun'
                          : 'Nonaktifkan Akun'}
                      </span>
                    </button>
                    {isSelectedSelf && (
                      <p className="text-[11px] text-light-on-surface-variant text-center">
                        Akun Super Admin yang sedang aktif tidak dapat dinonaktifkan sendiri.
                      </p>
                    )}
                    {!isSelectedSelf && isSelectedLastSuperAdmin && (
                      <p className="text-[11px] text-light-on-surface-variant text-center">
                        Super Admin terakhir yang aktif tidak dapat dinonaktifkan.
                      </p>
                    )}
                  </div>
                </>
              )}
            </aside>
          </div>
        </>
      ) : (
        /* Audit Log Manajemen Akun */
        <section className="bg-white border border-light-outline-variant/60 rounded-xl overflow-hidden">
          <header className="px-5 py-4 border-b border-light-outline-variant/50 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-[16px] font-semibold text-light-on-surface">
                Riwayat Audit Manajemen Akun
              </h2>
              <p className="text-[12px] text-light-on-surface-variant">
                Mencatat setiap pembuatan, perubahan role, aktivasi/penonaktifan, dan reset kata
                sandi (tanpa menyimpan kata sandi).
              </p>
            </div>
          </header>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-light-surface-container-low/70 border-b border-light-outline-variant/60 text-[12px] font-medium text-light-on-surface-variant">
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">Waktu (WIB)</th>
                  <th scope="col" className="px-3 py-3 whitespace-nowrap">Aksi</th>
                  <th scope="col" className="px-3 py-3 whitespace-nowrap">Pelaku</th>
                  <th scope="col" className="px-3 py-3 whitespace-nowrap">Akun Target</th>
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">Ringkasan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/40 text-[13px]">
                {auditLoading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-light-on-surface-variant">
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-kemenag-green" />
                        Memuat riwayat audit akun...
                      </span>
                    </td>
                  </tr>
                ) : auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-light-on-surface-variant">
                      Belum ada aktivitas manajemen akun yang tercatat.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-light-surface/60">
                      <td className="px-4 py-3 text-[12px] tabular-nums whitespace-nowrap text-light-on-surface-variant">
                        {formatDateTimeWib(log.createdAt)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-kemenag-green-tint text-kemenag-green-dark text-[11px] font-semibold">
                          {AUDIT_ACTION_LABELS[log.action] || log.action}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-col">
                          <span className="font-medium text-light-on-surface">
                            {log.actorName || '-'}
                          </span>
                          {log.actorUsername && (
                            <span className="font-mono text-[11px] text-light-on-surface-variant">
                              @{log.actorUsername}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-col">
                          <span className="text-light-on-surface">{log.targetName || '-'}</span>
                          {log.targetUsername && (
                            <span className="font-mono text-[11px] text-light-on-surface-variant">
                              @{log.targetUsername}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[12px] text-light-on-surface-variant">
                        {log.summary}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Modal Tambah / Edit Akun */}
      <Modal
        open={addOpen || Boolean(editEmp)}
        onClose={() => {
          setAddOpen(false);
          setEditEmp(null);
        }}
        title={editEmp ? 'Edit Akun Pengguna' : 'Tambah Akun Admin / Pegawai / Satpam'}
        subtitle={
          editEmp
            ? 'Perbarui identitas dan peran pengguna.'
            : 'Penambahan Super Admin dilakukan melalui tombol khusus "Tambah Super Admin".'
        }
      >
        <form onSubmit={handleSave} className="flex flex-col gap-3.5">
          <label className="flex flex-col gap-1">
            <span className="text-[13px] font-medium">Nama Lengkap</span>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))}
              placeholder="Contoh: Agus Setiawan"
              className="px-3 py-2 rounded-lg border border-light-outline-variant text-[14px]"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">NIP / ID Petugas</span>
              <input
                type="text"
                required
                value={form.nip}
                onChange={(e) => setForm((s) => ({ ...s, nip: e.target.value }))}
                placeholder="NIP atau SEC-2024-xxx"
                className="px-3 py-2 rounded-lg border border-light-outline-variant font-mono text-[13px]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">Username Login</span>
              <input
                type="text"
                value={form.username}
                onChange={(e) => setForm((s) => ({ ...s, username: e.target.value }))}
                placeholder="contoh: budi.satpam"
                className="px-3 py-2 rounded-lg border border-light-outline-variant font-mono text-[13px]"
              />
            </label>
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-[13px] font-medium">Email (Opsional)</span>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm((s) => ({ ...s, email: e.target.value }))}
              placeholder="nama@kemenag-jateng.go.id"
              className="px-3 py-2 rounded-lg border border-light-outline-variant text-[13px]"
            />
          </label>
          {!editEmp && (
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">Kata Sandi Awal (min. 6 karakter)</span>
              <input
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={form.password}
                onChange={(e) => setForm((s) => ({ ...s, password: e.target.value }))}
                placeholder="Wajib diisi, min. 6 karakter"
                className="px-3 py-2 rounded-lg border border-light-outline-variant text-[13px]"
              />
            </label>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">Peran Pengguna</span>
              <select
                value={form.role}
                disabled={Boolean(editEmp && normalizeRole(editEmp.role) === 'super_admin')}
                onChange={(e) => setForm((s) => ({ ...s, role: e.target.value as UserRole }))}
                className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] disabled:bg-light-surface-container-low"
              >
                <option value="pegawai">Pegawai</option>
                <option value="admin">Admin</option>
                <option value="satpam">Satpam (Akun Pribadi)</option>
                {editEmp && normalizeRole(editEmp.role) === 'super_admin' && (
                  <option value="super_admin">Super Admin</option>
                )}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">Unit Kerja</span>
              <select
                value={form.role === 'satpam' ? 'keamanan' : form.unitKey}
                disabled={form.role === 'satpam'}
                onChange={(e) =>
                  setForm((s) => ({ ...s, unitKey: e.target.value as Employee['unitKey'] }))
                }
                className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] disabled:bg-light-surface-container-low"
              >
                <option value="madrasah">Pendidikan Madrasah</option>
                <option value="urais">Urusan Agama Islam</option>
                <option value="phu">Penyelenggaraan Haji &amp; Umrah</option>
                <option value="umum">Subbag Umum &amp; BMN</option>
                <option value="keamanan">Pos Gerbang Keamanan</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">Jabatan</span>
              <input
                type="text"
                value={form.jabatan}
                onChange={(e) => setForm((s) => ({ ...s, jabatan: e.target.value }))}
                placeholder={form.role === 'satpam' ? 'Petugas Keamanan' : 'Contoh: Analis Kebijakan'}
                className="px-3 py-2 rounded-lg border border-light-outline-variant text-[14px]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">No. Telepon / WhatsApp</span>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm((s) => ({ ...s, phone: e.target.value }))}
                placeholder="0812-xxxx-xxxx"
                className="px-3 py-2 rounded-lg border border-light-outline-variant font-mono text-[13px]"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setAddOpen(false);
                setEditEmp(null);
              }}
              className="px-4 py-2 rounded-lg border border-light-outline-variant text-[13px] font-medium cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-light-primary text-white text-[13px] font-medium hover:bg-kemenag-green-dark cursor-pointer"
            >
              {editEmp ? 'Simpan Perubahan' : 'Simpan Akun'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Reset Kata Sandi */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title="Reset Kata Sandi Akun"
        subtitle={
          resetTarget
            ? `${resetTarget.name} (@${resetTarget.username || resetTarget.nip})`
            : undefined
        }
        maxWidth="max-w-md"
      >
        <form onSubmit={handleConfirmResetPassword} className="flex flex-col gap-3.5">
          <p className="text-[12px] text-light-on-surface-variant bg-light-surface p-3 rounded-lg border border-light-outline-variant/50">
            Kata sandi lama tidak pernah ditampilkan. Setelah direset, kata sandi disimpan dalam
            bentuk hash dan seluruh sesi login aktif akun ini akan diakhiri otomatis.
          </p>

          {resetError && (
            <div
              role="alert"
              className="px-3 py-2 rounded-lg bg-danger/10 border border-danger/25 text-danger text-[12px]"
            >
              {resetError}
            </div>
          )}

          <label className="flex flex-col gap-1">
            <span className="text-[13px] font-medium text-light-on-surface">
              Kata Sandi Baru (min. 6 karakter)
            </span>
            <input
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Masukkan kata sandi baru"
              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[14px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[13px] font-medium text-light-on-surface">
              Konfirmasi Kata Sandi Baru
            </span>
            <input
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Ulangi kata sandi baru"
              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[14px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </label>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setResetTarget(null)}
              className="px-4 py-2 rounded-lg border border-light-outline-variant text-[13px] font-medium cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-light-primary text-white text-[13px] font-medium hover:bg-kemenag-green-dark cursor-pointer"
            >
              Simpan Kata Sandi
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Mekanisme Khusus Tambah Super Admin */}
      <Modal
        open={saOpen}
        onClose={() => setSaOpen(false)}
        title="Tambah Akun Super Admin"
        subtitle="Mekanisme khusus yang memerlukan konfirmasi ulang kata sandi Super Admin Anda"
      >
        <form onSubmit={handleCreateSuperAdmin} className="flex flex-col gap-3.5">
          <p className="text-[12px] text-light-on-surface-variant bg-light-surface border border-light-outline-variant/50 rounded-lg p-3 leading-relaxed">
            Super Admin memiliki hak akses penuh termasuk pengelolaan akun. Secara default
            pembuatan Super Admin tambahan dinonaktifkan (<code className="font-mono">ALLOW_SUPER_ADMIN_CREATION=false</code>).
            Aktifkan sementara di konfigurasi server bersama <code className="font-mono">SUPER_ADMIN_SETUP_CODE</code>{' '}
            (minimal 8 karakter). Seluruh tindakan dicatat dalam Audit Log Akun.
          </p>

          {saError && (
            <div
              role="alert"
              className="px-3 py-2 rounded-lg bg-danger/10 border border-danger/25 text-danger text-[12px]"
            >
              {saError}
            </div>
          )}

          <label className="flex flex-col gap-1">
            <span className="text-[13px] font-medium">Nama Lengkap</span>
            <input
              type="text"
              required
              value={saForm.name}
              onChange={(e) => setSaForm((s) => ({ ...s, name: e.target.value }))}
              className="px-3 py-2 rounded-lg border border-light-outline-variant text-[13px]"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">NIP</span>
              <input
                type="text"
                required
                value={saForm.nip}
                onChange={(e) => setSaForm((s) => ({ ...s, nip: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-light-outline-variant font-mono text-[13px]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">Username (Opsional)</span>
              <input
                type="text"
                value={saForm.username}
                onChange={(e) => setSaForm((s) => ({ ...s, username: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-light-outline-variant font-mono text-[13px]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">Email</span>
              <input
                type="email"
                required
                value={saForm.email}
                onChange={(e) => setSaForm((s) => ({ ...s, email: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-light-outline-variant text-[13px]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">No. HP</span>
              <input
                type="text"
                value={saForm.phone}
                onChange={(e) => setSaForm((s) => ({ ...s, phone: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-light-outline-variant font-mono text-[13px]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">Kata Sandi Baru (min. 8)</span>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={saForm.password}
                onChange={(e) => setSaForm((s) => ({ ...s, password: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-light-outline-variant text-[13px]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">Konfirmasi Kata Sandi</span>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={saForm.confirmPassword}
                onChange={(e) => setSaForm((s) => ({ ...s, confirmPassword: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-light-outline-variant text-[13px]"
              />
            </label>
          </div>

          <div className="border-t border-light-outline-variant/50 pt-3 flex flex-col gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium text-light-on-surface">
                Konfirmasi Kata Sandi Akun Anda Saat Ini
              </span>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={saForm.currentPassword}
                onChange={(e) => setSaForm((s) => ({ ...s, currentPassword: e.target.value }))}
                placeholder="Verifikasi identitas Super Admin aktif"
                className="px-3 py-2 rounded-lg border border-light-outline-variant text-[13px]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-light-on-surface">
                Kode Otorisasi Server (Wajib · min. 8 karakter)
              </span>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="off"
                value={saForm.setupCode}
                onChange={(e) => setSaForm((s) => ({ ...s, setupCode: e.target.value }))}
                placeholder="Masukkan SUPER_ADMIN_SETUP_CODE dari server"
                className="px-3 py-2 rounded-lg border border-light-outline-variant text-[13px]"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setSaOpen(false)}
              className="px-4 py-2 rounded-lg border border-light-outline-variant text-[13px] font-medium cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saBusy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-light-primary text-white text-[13px] font-semibold hover:bg-kemenag-green-dark disabled:opacity-60 cursor-pointer"
            >
              {saBusy && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Buat Super Admin</span>
            </button>
          </div>
        </form>
      </Modal>
    </AdminLayout>
  );
}
