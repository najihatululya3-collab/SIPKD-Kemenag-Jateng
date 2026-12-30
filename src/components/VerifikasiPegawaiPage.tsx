import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  History,
  Loader2,
  Mail,
  Phone,
  RefreshCw,
  Search,
  Shield,
  User,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useSipkd } from '../context/SipkdContext';
import { apiRequest } from '../lib/api';
import { AdminRoute, Employee, normalizeRole } from '../types';
import { AdminLayout } from './AdminLayout';
import { Modal } from './ui';

function formatDateTimeWib(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d)} WIB`;
}

export function VerifikasiPegawaiPage({ onNavigate }: { onNavigate: (route: AdminRoute) => void }) {
  const { user, refreshAll, setPendingRegistrationsCount, showToast } = useSipkd();
  const isSuperAdmin = normalizeRole(user?.role || '') === 'super_admin';

  const [tab, setTab] = useState<'pending' | 'history'>('pending');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingList, setPendingList] = useState<Employee[]>([]);
  const [historyList, setHistoryList] = useState<Employee[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');

  // Reject modal state
  const [rejectTarget, setRejectTarget] = useState<Employee | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');

  // Approve confirm modal state
  const [approveTarget, setApproveTarget] = useState<Employee | null>(null);

  const loadData = useCallback(async () => {
    if (!isSuperAdmin) return;
    setLoading(true);
    try {
      const [pendingRes, historyRes] = await Promise.all([
        apiRequest<{ registrations: Employee[]; pendingCount: number }>(
          '/api/employees/registrations?status=pending'
        ),
        apiRequest<{ registrations: Employee[]; pendingCount: number }>(
          '/api/employees/registrations?status=history'
        ),
      ]);
      setPendingList(pendingRes.registrations || []);
      setHistoryList(historyRes.registrations || []);
      setPendingRegistrationsCount(pendingRes.pendingCount ?? pendingRes.registrations?.length ?? 0);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal memuat daftar pendaftaran pegawai.',
        'danger'
      );
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, setPendingRegistrationsCount, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const currentList = tab === 'pending' ? pendingList : historyList;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return currentList;
    return currentList.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.nip.toLowerCase().includes(q) ||
        (item.email || '').toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q) ||
        item.unit.toLowerCase().includes(q)
    );
  }, [currentList, search]);

  const selected = filtered.find((e) => e.id === selectedId) ?? filtered[0] ?? null;

  if (!isSuperAdmin) {
    return (
      <AdminLayout activeRoute="dashboard" onNavigate={onNavigate} headerTitle="Akses Dibatasi">
        <div className="bg-white border border-light-outline-variant/60 rounded-2xl p-8 text-center flex flex-col items-center gap-3">
          <Shield className="w-8 h-8 text-danger" />
          <h2 className="font-headline text-[18px] font-semibold text-light-on-surface">
            Halaman Khusus Super Admin
          </h2>
          <p className="text-[14px] text-light-on-surface-variant max-w-md">
            Hanya Super Admin yang berwenang memverifikasi pendaftaran akun Pegawai.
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

  const handleConfirmApprove = async () => {
    if (!approveTarget) return;
    setBusyId(approveTarget.id);
    try {
      const res = await apiRequest<{ employee: Employee; pendingCount: number }>(
        `/api/employees/registrations/${encodeURIComponent(approveTarget.id)}/approve`,
        { method: 'POST' }
      );
      showToast(`Pendaftaran ${res.employee.name} disetujui. Akun kini aktif.`);
      setPendingRegistrationsCount(res.pendingCount);
      setApproveTarget(null);
      await loadData();
      void refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyetujui pendaftaran.', 'danger');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    const reason = rejectReason.trim();
    if (reason.length < 3) {
      setRejectError('Alasan penolakan wajib diisi minimal 3 karakter.');
      return;
    }
    setRejectError('');
    setBusyId(rejectTarget.id);
    try {
      const res = await apiRequest<{ employee: Employee; pendingCount: number }>(
        `/api/employees/registrations/${encodeURIComponent(rejectTarget.id)}/reject`,
        { method: 'POST', body: { reason } }
      );
      showToast(`Pendaftaran ${res.employee.name} ditolak.`, 'info');
      setPendingRegistrationsCount(res.pendingCount);
      setRejectTarget(null);
      setRejectReason('');
      await loadData();
      void refreshAll();
    } catch (err) {
      setRejectError(err instanceof Error ? err.message : 'Gagal menolak pendaftaran.');
    } finally {
      setBusyId(null);
    }
  };

  const renderStatusBadge = (emp: Employee) => {
    const st = emp.accountStatus || (emp.active === false ? 'nonaktif' : 'aktif');
    if (st === 'menunggu_verifikasi') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-kemenag-gold-soft text-[#78590C] text-[11px] font-semibold whitespace-nowrap">
          <Clock className="w-3 h-3" />
          <span>Menunggu Verifikasi</span>
        </span>
      );
    }
    if (st === 'ditolak') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-danger/10 text-danger text-[11px] font-semibold whitespace-nowrap">
          <XCircle className="w-3 h-3" />
          <span>Ditolak</span>
        </span>
      );
    }
    if (st === 'nonaktif') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-danger/10 text-danger text-[11px] font-semibold whitespace-nowrap">
          <span>Nonaktif</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-kemenag-green-tint text-kemenag-green-dark text-[11px] font-semibold whitespace-nowrap">
        <CheckCircle2 className="w-3 h-3" />
        <span>Disetujui / Aktif</span>
      </span>
    );
  };

  return (
    <AdminLayout
      activeRoute="verifikasi-pegawai"
      onNavigate={onNavigate}
      breadcrumb="Verifikasi Pendaftaran Pegawai"
      headerTitle="Verifikasi Pendaftaran Pegawai"
      headerMeta="Tinjau identitas pendaftar baru, setujui untuk mengaktifkan akun Pegawai, atau tolak dengan alasan."
      headerActions={
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-light-outline-variant bg-white text-light-on-surface hover:bg-light-surface-container-low text-[13px] font-medium transition-colors cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Muat Ulang</span>
        </button>
      }
    >
      {/* Tabs & Search */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-white border border-light-outline-variant/60 w-fit">
          <button
            type="button"
            onClick={() => {
              setTab('pending');
              setSelectedId('');
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
              tab === 'pending'
                ? 'bg-kemenag-green text-white'
                : 'text-light-on-surface-variant hover:bg-light-surface'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>Menunggu Verifikasi ({pendingList.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('history');
              setSelectedId('');
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
              tab === 'history'
                ? 'bg-kemenag-green text-white'
                : 'text-light-on-surface-variant hover:bg-light-surface'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Riwayat Verifikasi ({historyList.length})</span>
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, NIP, email, unit..."
            aria-label="Cari pendaftar pegawai"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
          />
        </div>
      </section>

      {/* Main Split View */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-5 items-start">
        <section className="bg-white border border-light-outline-variant/60 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-light-surface-container-low/70 border-b border-light-outline-variant/60 text-[12px] font-medium text-light-on-surface-variant">
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">Nama &amp; NIP</th>
                  <th scope="col" className="px-3 py-3 whitespace-nowrap">Kontak</th>
                  <th scope="col" className="px-3 py-3 whitespace-nowrap">Unit Kerja</th>
                  <th scope="col" className="px-3 py-3 whitespace-nowrap">Status</th>
                  <th scope="col" className="px-3 py-3 whitespace-nowrap">
                    {tab === 'pending' ? 'Tanggal Daftar' : 'Diverifikasi'}
                  </th>
                  <th scope="col" className="px-4 py-3 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/40 text-[13px]">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-light-on-surface-variant">
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-kemenag-green" />
                        Memuat data pendaftaran...
                      </span>
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-light-on-surface-variant">
                      {tab === 'pending'
                        ? 'Tidak ada pendaftaran Pegawai yang sedang menunggu verifikasi.'
                        : 'Belum ada riwayat verifikasi pendaftaran Pegawai.'}
                    </td>
                  </tr>
                ) : (
                  filtered.map((emp) => {
                    const isSelected = selected?.id === emp.id;
                    return (
                      <tr
                        key={emp.id}
                        onClick={() => setSelectedId(emp.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-kemenag-green-tint/40' : 'hover:bg-light-surface/60'
                        }`}
                      >
                        <td className="px-4 py-3.5 align-middle">
                          <div className="flex flex-col">
                            <span className="font-medium text-light-on-surface">{emp.name}</span>
                            <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                              {emp.nip}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-3.5 align-middle">
                          <div className="flex flex-col text-[12px]">
                            <span className="text-light-on-surface truncate max-w-[180px]">
                              {emp.email || '-'}
                            </span>
                            <span className="font-mono text-[11px] text-light-on-surface-variant">
                              {emp.phone}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-3.5 align-middle text-[12px] text-light-on-surface">
                          {emp.unit}
                        </td>
                        <td className="px-3 py-3.5 align-middle">{renderStatusBadge(emp)}</td>
                        <td className="px-3 py-3.5 align-middle text-[12px] text-light-on-surface-variant whitespace-nowrap tabular-nums">
                          {tab === 'pending'
                            ? formatDateTimeWib(emp.createdAt)
                            : formatDateTimeWib(emp.verifiedAt || emp.createdAt)}
                        </td>
                        <td className="px-4 py-3.5 align-middle text-right">
                          <div
                            className="inline-flex items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {emp.accountStatus === 'menunggu_verifikasi' ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busyId === emp.id}
                                  onClick={() => setApproveTarget(emp)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-light-primary text-white hover:bg-kemenag-green-dark text-[12px] font-medium cursor-pointer disabled:opacity-50"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Setujui</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === emp.id}
                                  onClick={() => {
                                    setRejectTarget(emp);
                                    setRejectReason('');
                                    setRejectError('');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-danger/40 text-danger hover:bg-danger hover:text-white text-[12px] font-medium cursor-pointer disabled:opacity-50"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>Tolak</span>
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setSelectedId(emp.id)}
                                className="px-2.5 py-1.5 rounded-md border border-light-outline-variant text-[12px] font-medium text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
                              >
                                Detail
                              </button>
                            )}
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

        {/* Detail Identitas Panel */}
        <aside className="bg-white border border-light-outline-variant/60 rounded-xl p-5 flex flex-col gap-4 sticky top-0">
          {!selected ? (
            <div className="py-10 text-center text-[13px] text-light-on-surface-variant flex flex-col items-center gap-2">
              <User className="w-7 h-7 text-light-outline" />
              <span>Pilih pendaftar untuk melihat detail identitas lengkap.</span>
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3 border-b border-light-outline-variant/50 pb-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-full bg-kemenag-green-tint text-kemenag-green-dark flex items-center justify-center shrink-0">
                    <User className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-headline text-[15px] font-semibold text-light-on-surface truncate">
                      {selected.name}
                    </h2>
                    <span className="font-mono text-[11px] text-light-on-surface-variant">
                      {selected.nip}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] text-light-on-surface-variant">Status Pendaftaran</span>
                {renderStatusBadge(selected)}
              </div>

              <div className="flex flex-col gap-2.5 text-[13px] border-t border-light-outline-variant/40 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-light-on-surface-variant">
                    <Mail className="w-3.5 h-3.5" />
                    Email
                  </span>
                  <span className="text-[12px] text-light-on-surface text-right break-all">
                    {selected.email || '-'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-light-on-surface-variant">
                    <Phone className="w-3.5 h-3.5" />
                    Nomor HP
                  </span>
                  <span className="font-mono text-[12px] text-light-on-surface">
                    {selected.phone}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-light-on-surface-variant">Unit Kerja</span>
                  <span className="text-[12px] font-medium text-light-on-surface text-right">
                    {selected.unit}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-light-on-surface-variant">Peran Ditetapkan</span>
                  <span className="text-[12px] font-semibold text-kemenag-green-dark">
                    Pegawai
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-light-on-surface-variant">Username Login</span>
                  <span className="font-mono text-[12px] text-light-on-surface">
                    @{selected.username || selected.nip}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-light-on-surface-variant">Tanggal Daftar</span>
                  <span className="text-[12px] text-light-on-surface tabular-nums text-right">
                    {formatDateTimeWib(selected.createdAt)}
                  </span>
                </div>
                {selected.verifiedAt && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-light-on-surface-variant">Waktu Verifikasi</span>
                    <span className="text-[12px] text-light-on-surface tabular-nums text-right">
                      {formatDateTimeWib(selected.verifiedAt)}
                    </span>
                  </div>
                )}
                {selected.verifiedByName && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-light-on-surface-variant">Verifikator</span>
                    <span className="text-[12px] font-medium text-light-on-surface text-right">
                      {selected.verifiedByName}
                    </span>
                  </div>
                )}
              </div>

              {selected.accountStatus === 'ditolak' && (
                <div className="p-3 rounded-lg bg-danger/10 border border-danger/25 text-danger text-[12px] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <strong className="block">Alasan Penolakan</strong>
                    <span>{selected.rejectionReason || 'Tidak ada catatan tambahan.'}</span>
                  </div>
                </div>
              )}

              {selected.accountStatus === 'menunggu_verifikasi' && (
                <div className="pt-2 border-t border-light-outline-variant/50 flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={busyId === selected.id}
                    onClick={() => setApproveTarget(selected)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-light-primary text-white hover:bg-kemenag-green-dark text-[13px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Setujui &amp; Aktifkan Akun</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === selected.id}
                    onClick={() => {
                      setRejectTarget(selected);
                      setRejectReason('');
                      setRejectError('');
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-danger/40 text-danger hover:bg-danger hover:text-white text-[13px] font-medium cursor-pointer disabled:opacity-50"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Tolak Pendaftaran</span>
                  </button>
                </div>
              )}
            </>
          )}
        </aside>
      </div>

      {/* Modal Konfirmasi Setujui */}
      <Modal
        open={Boolean(approveTarget)}
        onClose={() => setApproveTarget(null)}
        title="Setujui Pendaftaran Pegawai"
        subtitle={approveTarget ? `${approveTarget.name} (${approveTarget.nip})` : undefined}
        maxWidth="max-w-md"
      >
        <div className="flex flex-col gap-4 text-[13px]">
          <p className="text-light-on-surface-variant leading-relaxed">
            Akun ini akan diaktifkan dengan peran <strong>Pegawai</strong> dan dapat segera masuk
            melalui website maupun aplikasi mobile SIPKD menggunakan NIP, email, atau username yang
            terdaftar.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setApproveTarget(null)}
              className="px-4 py-2 rounded-lg border border-light-outline-variant text-[13px] font-medium cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={Boolean(busyId)}
              onClick={() => void handleConfirmApprove()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-light-primary text-white text-[13px] font-semibold hover:bg-kemenag-green-dark disabled:opacity-60 cursor-pointer"
            >
              {busyId && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Setujui Sekarang</span>
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal Tolak dengan Alasan */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Tolak Pendaftaran Pegawai"
        subtitle={rejectTarget ? `${rejectTarget.name} (${rejectTarget.nip})` : undefined}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleConfirmReject} className="flex flex-col gap-3.5">
          <p className="text-[12px] text-light-on-surface-variant">
            Alasan penolakan akan ditampilkan kepada pendaftar saat memeriksa status pendaftaran atau
            mencoba masuk.
          </p>

          {rejectError && (
            <div
              role="alert"
              className="px-3 py-2 rounded-lg bg-danger/10 border border-danger/25 text-danger text-[12px]"
            >
              {rejectError}
            </div>
          )}

          <label className="flex flex-col gap-1">
            <span className="text-[13px] font-medium text-light-on-surface">
              Alasan Penolakan (wajib diisi)
            </span>
            <textarea
              required
              rows={3}
              minLength={3}
              maxLength={300}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Contoh: NIP tidak sesuai dengan data kepegawaian Kanwil Kemenag Jateng."
              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              className="px-4 py-2 rounded-lg border border-light-outline-variant text-[13px] font-medium cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={Boolean(busyId)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-danger text-white text-[13px] font-semibold hover:opacity-90 disabled:opacity-60 cursor-pointer"
            >
              {busyId && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Tolak Pendaftaran</span>
            </button>
          </div>
        </form>
      </Modal>
    </AdminLayout>
  );
}
