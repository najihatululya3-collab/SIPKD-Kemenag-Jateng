import React, { useState } from 'react';
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  ClipboardClock,
  Navigation,
  Plus,
  ScanBarcode,
  ShieldCheck,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { useSipkd } from '../context/SipkdContext';
import { AdminRoute, LoanRequest, normalizeRole } from '../types';
import { AdminLayout } from './AdminLayout';
import { Modal, PlateBadge, RequestStatusLabel } from './ui';
import { QuickLoanModal } from './QuickLoanModal';

export function DashboardPage({ onNavigate }: { onNavigate: (route: AdminRoute) => void }) {
  const {
    user,
    vehicles,
    requests,
    gateLogs,
    usageTransactions,
    maintenanceRecords,
    employees,
    pendingRegistrationsCount,
    approveRequest,
    rejectRequest,
  } = useSipkd();
  const [quickLoanOpen, setQuickLoanOpen] = useState(false);
  const [detailReqId, setDetailReqId] = useState<string | null>(null);
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const isSuperAdmin = normalizeRole(user?.role || 'admin') === 'super_admin';

  const detailReq: LoanRequest | null = detailReqId
    ? requests.find((r) => r.id === detailReqId) ?? null
    : null;

  const activeVehicles = vehicles.filter((v) => v.active !== false);
  const inactiveCount = vehicles.length - activeVehicles.length;
  const totalArmada = activeVehicles.length;
  const availableCount = activeVehicles.filter((v) => v.status === 'tersedia').length;
  const bookedTodayCount = activeVehicles.filter((v) => v.isBookedToday).length;
  const borrowedVehicles = activeVehicles.filter((v) => v.status === 'dipinjam');
  const borrowedCount = borrowedVehicles.length;
  const maintenanceVehicles = activeVehicles.filter((v) => v.status === 'perawatan');
  const maintenanceCount = maintenanceVehicles.length;
  const pendingCount = requests.filter((r) => r.status === 'menunggu').length;
  const anomalyCount = gateLogs.filter((l) => l.direction === 'anomali').length;

  const recentRequests = requests.slice(0, 6);
  const recentLogs = gateLogs.slice(0, 5);

  const adminCount = employees.filter((e) => normalizeRole(e.role) === 'admin').length;
  const pegawaiCount = employees.filter((e) => normalizeRole(e.role) === 'pegawai').length;
  const satpamCount = employees.filter((e) => normalizeRole(e.role) === 'satpam').length;
  const superAdminCount = employees.filter((e) => normalizeRole(e.role) === 'super_admin').length;
  const inactiveAccountCount = employees.filter((e) => e.active === false).length;

  const approvedRequestsCount = requests.filter((r) => r.status === 'disetujui').length;
  const rejectedRequestsCount = requests.filter((r) => r.status === 'ditolak').length;
  const activeUsageCount = usageTransactions.filter((t) => t.status === 'berlangsung').length;
  const completedUsageCount = usageTransactions.filter((t) => t.status === 'selesai').length;
  const ongoingMaintCount = maintenanceRecords.filter((m) => m.status === 'berlangsung').length;
  const scheduledMaintCount = maintenanceRecords.filter((m) => m.status === 'terjadwal').length;
  const completedMaintCount = maintenanceRecords.filter((m) => m.status === 'selesai').length;

  return (
    <AdminLayout
      activeRoute="dashboard"
      onNavigate={onNavigate}
      headerTitle={isSuperAdmin ? 'Dashboard Super Admin' : 'Dashboard Admin'}
      headerMeta={
        isSuperAdmin
          ? 'Kelola penuh armada, pengajuan, perawatan, scan, dan akun pengguna'
          : 'Pengelolaan kendaraan, barcode, perawatan, pengajuan, dan laporan'
      }
      headerActions={
        <button
          type="button"
          onClick={() => setQuickLoanOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[10px] bg-light-primary text-white text-[13px] font-medium shadow-sm hover:bg-kemenag-green-dark transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Catat Peminjaman</span>
        </button>
      }
    >
      {/* Ringkasan Eksklusif Super Admin (Akun & Rekap Aktivitas Sistem) */}
      {isSuperAdmin && (
        <section
          aria-label="Ringkasan Akun dan Aktivitas Sistem"
          className="bg-white border border-kemenag-green/25 rounded-2xl p-4 sm:p-5 flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-[15px] sm:text-[16px] font-semibold text-light-on-surface">
                Ringkasan Sistem &amp; Akun Pengguna
              </h2>
              <p className="text-[12px] text-light-on-surface-variant">
                Rekapitulasi seluruh akun dan aktivitas SIPKD berdasarkan data database.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('verifikasi-pegawai')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-kemenag-gold-soft/80 text-[#78590C] hover:bg-kemenag-gold/40 text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Verifikasi Pendaftar ({pendingRegistrationsCount})</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('pengguna')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-kemenag-green-tint text-kemenag-green-dark hover:bg-kemenag-green hover:text-white text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Kelola Akun</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-light-surface border border-light-outline-variant/50 flex items-center justify-between gap-2">
              <div>
                <span className="text-[11px] text-light-on-surface-variant">Total Akun</span>
                <div className="font-headline text-[20px] font-bold text-light-on-surface tabular-nums">
                  {employees.length}
                </div>
                <span className="text-[11px] text-light-on-surface-variant tabular-nums">
                  {superAdminCount} Super · {inactiveAccountCount} nonaktif
                </span>
              </div>
              <Users className="w-5 h-5 text-kemenag-green shrink-0" />
            </div>

            <div className="p-3 rounded-xl bg-light-surface border border-light-outline-variant/50 flex items-center justify-between gap-2">
              <div>
                <span className="text-[11px] text-light-on-surface-variant">Total Admin</span>
                <div className="font-headline text-[20px] font-bold text-[#78590C] tabular-nums">
                  {adminCount}
                </div>
                <span className="text-[11px] text-light-on-surface-variant">Operasional</span>
              </div>
              <ShieldCheck className="w-5 h-5 text-kemenag-gold shrink-0" />
            </div>

            <div className="p-3 rounded-xl bg-light-surface border border-light-outline-variant/50 flex items-center justify-between gap-2">
              <div>
                <span className="text-[11px] text-light-on-surface-variant">Total Pegawai</span>
                <div className="font-headline text-[20px] font-bold text-kemenag-green-dark tabular-nums">
                  {pegawaiCount}
                </div>
                <span className="text-[11px] text-light-on-surface-variant">Peminjam ASN</span>
              </div>
              <UserCheck className="w-5 h-5 text-kemenag-green shrink-0" />
            </div>

            <div className="p-3 rounded-xl bg-light-surface border border-light-outline-variant/50 flex items-center justify-between gap-2">
              <div>
                <span className="text-[11px] text-light-on-surface-variant">Total Satpam</span>
                <div className="font-headline text-[20px] font-bold text-light-on-surface tabular-nums">
                  {satpamCount}
                </div>
                <span className="text-[11px] text-light-on-surface-variant">Akun individu</span>
              </div>
              <ScanBarcode className="w-5 h-5 text-light-primary shrink-0" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[12px]">
            <button
              type="button"
              onClick={() => onNavigate('pengajuan')}
              className="p-3 rounded-xl border border-light-outline-variant/50 hover:border-kemenag-green/40 text-left flex flex-col gap-0.5 cursor-pointer transition-colors"
            >
              <span className="font-semibold text-light-on-surface">Ringkasan Pengajuan</span>
              <span className="text-light-on-surface-variant tabular-nums">
                {requests.length} total · {pendingCount} menunggu · {approvedRequestsCount} disetujui ·{' '}
                {rejectedRequestsCount} ditolak
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('riwayat-penggunaan')}
              className="p-3 rounded-xl border border-light-outline-variant/50 hover:border-kemenag-green/40 text-left flex flex-col gap-0.5 cursor-pointer transition-colors"
            >
              <span className="font-semibold text-light-on-surface">Ringkasan Penggunaan</span>
              <span className="text-light-on-surface-variant tabular-nums">
                {usageTransactions.length} total · {activeUsageCount} berlangsung ·{' '}
                {completedUsageCount} selesai
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('perawatan')}
              className="p-3 rounded-xl border border-light-outline-variant/50 hover:border-kemenag-green/40 text-left flex flex-col gap-0.5 cursor-pointer transition-colors"
            >
              <span className="font-semibold text-light-on-surface">Ringkasan Perawatan</span>
              <span className="text-light-on-surface-variant tabular-nums">
                {maintenanceRecords.length} total · {ongoingMaintCount} berlangsung ·{' '}
                {scheduledMaintCount} terjadwal · {completedMaintCount} selesai
              </span>
            </button>
          </div>
        </section>
      )}

      {/* 5 Kartu Statistik KPI Utama (100% dari Database) */}
      <section
        aria-label="Ringkasan Statistik Armada"
        className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3.5 items-stretch"
      >
        <article
          onClick={() => onNavigate('armada')}
          className="bg-white border border-light-outline-variant/60 hover:border-kemenag-green/40 rounded-2xl p-4 flex items-start justify-between gap-2.5 cursor-pointer transition-colors"
        >
          <div className="flex flex-col gap-1 min-w-0">
            <span className="text-[12px] font-medium text-light-on-surface-variant">
              Total Kendaraan
            </span>
            <span className="font-headline text-[24px] font-bold text-light-on-surface tabular-nums leading-tight">
              {totalArmada}
            </span>
            <span className="text-[11px] text-light-on-surface-variant tabular-nums">
              {inactiveCount > 0 ? `${inactiveCount} unit nonaktif` : 'Armada aktif'}
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-light-surface-container-low text-light-on-surface flex items-center justify-center shrink-0">
            <Car className="w-5 h-5" />
          </div>
        </article>

        <article
          onClick={() => onNavigate('armada')}
          className="bg-white border border-light-outline-variant/60 hover:border-kemenag-green/40 rounded-2xl p-4 flex items-start justify-between gap-2.5 cursor-pointer transition-colors"
        >
          <div className="flex flex-col gap-1 min-w-0">
            <span className="text-[12px] font-medium text-light-on-surface-variant">
              Tersedia
            </span>
            <span className="font-headline text-[24px] font-bold text-kemenag-green-dark tabular-nums leading-tight">
              {availableCount}
            </span>
            <span className="text-[11px] text-light-on-surface-variant tabular-nums">
              {bookedTodayCount > 0 ? `${bookedTodayCount} ada booking hari ini` : 'Siap digunakan'}
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-kemenag-green-tint text-light-primary flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </article>

        <article
          onClick={() => onNavigate('armada')}
          className="bg-white border border-light-outline-variant/60 hover:border-kemenag-gold/60 rounded-2xl p-4 flex items-start justify-between gap-2.5 cursor-pointer transition-colors"
        >
          <div className="flex flex-col gap-1 min-w-0">
            <span className="text-[12px] font-medium text-light-on-surface-variant">
              Sedang Dipinjam
            </span>
            <span className="font-headline text-[24px] font-bold text-[#78590C] tabular-nums leading-tight">
              {borrowedCount}
            </span>
            <span className="text-[11px] text-light-on-surface-variant">
              Sedang di luar pool
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-kemenag-gold-soft text-kemenag-gold flex items-center justify-center shrink-0">
            <Navigation className="w-5 h-5" />
          </div>
        </article>

        <article
          onClick={() => onNavigate('armada')}
          className="bg-white border border-light-outline-variant/60 hover:border-light-outline rounded-2xl p-4 flex items-start justify-between gap-2.5 cursor-pointer transition-colors"
        >
          <div className="flex flex-col gap-1 min-w-0">
            <span className="text-[12px] font-medium text-light-on-surface-variant">
              Dalam Perawatan
            </span>
            <span className="font-headline text-[24px] font-bold text-light-on-surface tabular-nums leading-tight">
              {maintenanceCount}
            </span>
            <span className="text-[11px] text-light-on-surface-variant">
              Tidak dapat dipesan
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-light-surface-container text-light-on-surface-variant flex items-center justify-center shrink-0">
            <Wrench className="w-5 h-5" />
          </div>
        </article>

        <article
          onClick={() => onNavigate('pengajuan')}
          className="bg-white border border-light-outline-variant/60 hover:border-warning/50 rounded-2xl p-4 flex items-start justify-between gap-2.5 cursor-pointer transition-colors col-span-2 md:col-span-1"
        >
          <div className="flex flex-col gap-1 min-w-0">
            <span className="text-[12px] font-medium text-light-on-surface-variant">
              Menunggu Persetujuan
            </span>
            <span className="font-headline text-[24px] font-bold text-[#9A3412] tabular-nums leading-tight">
              {pendingCount}
            </span>
            <span className="text-[11px] text-light-on-surface-variant">
              Perlu verifikasi Admin
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-warning-tint text-warning flex items-center justify-center shrink-0">
            <ClipboardClock className="w-5 h-5" />
          </div>
        </article>
      </section>

      {/* Grid Utama 2 Kolom: Riwayat Peminjaman Terbaru + Kendaraan Sedang Digunakan */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-4 items-start">
        <section
          aria-label="Riwayat Peminjaman Terbaru"
          className="min-w-0 bg-white border border-light-outline-variant/60 rounded-2xl overflow-hidden"
        >
          <header className="px-5 py-4 border-b border-light-outline-variant/50 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="font-headline text-[16px] font-semibold text-light-on-surface">
                Riwayat Peminjaman Terbaru
              </h2>
              <span className="text-[12px] font-medium text-light-on-surface-variant tabular-nums">
                · {pendingCount} menunggu
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('pengajuan')}
              className="text-[13px] font-medium text-light-primary hover:underline cursor-pointer whitespace-nowrap"
            >
              Lihat Semua
            </button>
          </header>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-light-surface-container-low/70 border-b border-light-outline-variant/60 text-[12px] font-medium text-light-on-surface-variant">
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">Pegawai &amp; Bidang</th>
                  <th scope="col" className="px-3 py-3 whitespace-nowrap">Kendaraan</th>
                  <th scope="col" className="px-3 py-3 whitespace-nowrap">Jadwal &amp; Tujuan</th>
                  <th scope="col" className="px-3 py-3 whitespace-nowrap">Status</th>
                  <th scope="col" className="px-4 py-3 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/40 text-[13px]">
                {recentRequests.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-light-on-surface-variant">
                      Belum ada pengajuan peminjaman di database.
                    </td>
                  </tr>
                ) : (
                  recentRequests.map((req) => (
                    <tr key={req.id} className="hover:bg-light-surface/60 transition-colors">
                      <td className="px-4 py-3.5 align-top">
                        <div className="flex flex-col">
                          <span className="font-medium text-light-on-surface">{req.employeeName}</span>
                          <span className="text-[12px] text-light-on-surface-variant">{req.bidang}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 align-top">
                        <div className="flex flex-col gap-1">
                          <span className="text-light-on-surface">{req.vehicleName}</span>
                          <PlateBadge plate={req.plate} />
                        </div>
                      </td>
                      <td className="px-3 py-3.5 align-top">
                        <div className="flex flex-col max-w-[240px]">
                          <span className="text-light-on-surface truncate">{req.destination}</span>
                          <span className="text-[12px] text-light-on-surface-variant tabular-nums">
                            {req.scheduleLabel}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 align-top">
                        <RequestStatusLabel status={req.status} />
                      </td>
                      <td className="px-4 py-3.5 align-top text-right">
                        {req.status === 'menunggu' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void approveRequest(req.id)}
                              className="px-2.5 py-1.5 rounded-md bg-light-primary text-white text-[12px] font-medium hover:bg-kemenag-green-dark transition-colors cursor-pointer whitespace-nowrap"
                            >
                              Setujui
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectTargetId(req.id);
                                setRejectReason('');
                              }}
                              className="px-2.5 py-1.5 rounded-md border border-danger text-danger bg-white text-[12px] font-medium hover:bg-danger hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                            >
                              Tolak
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setDetailReqId(req.id)}
                            className="text-[12px] font-medium text-light-primary hover:underline cursor-pointer whitespace-nowrap"
                          >
                            Detail
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Panel Kanan: Daftar Kendaraan yang Sedang Digunakan */}
        <section
          aria-label="Kendaraan Sedang Digunakan"
          className="min-w-0 bg-white border border-light-outline-variant/60 rounded-2xl flex flex-col"
        >
          <header className="px-5 py-4 border-b border-light-outline-variant/50 flex items-center justify-between gap-2">
            <div className="flex flex-col gap-0.5">
              <h2 className="font-headline text-[16px] font-semibold text-light-on-surface">
                Kendaraan Sedang Digunakan
              </h2>
              <span className="text-[12px] text-light-on-surface-variant tabular-nums">
                {borrowedCount} unit berstatus Di Pinjam
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('armada')}
              className="text-[12px] font-medium text-light-primary hover:underline cursor-pointer whitespace-nowrap"
            >
              Data Armada
            </button>
          </header>

          <div className="divide-y divide-light-outline-variant/40 px-5 py-2">
            {borrowedVehicles.length === 0 ? (
              <div className="py-8 text-center flex flex-col items-center gap-2 text-light-on-surface-variant">
                <CheckCircle2 className="w-6 h-6 text-kemenag-green" />
                <p className="text-[13px]">Tidak ada kendaraan yang sedang digunakan saat ini.</p>
              </div>
            ) : (
              borrowedVehicles.map((v) => {
                const matchedLoan = requests.find(
                  (r) =>
                    r.vehicleId === v.id &&
                    (r.id === v.currentLoanId || r.status === 'disetujui')
                );
                const borrower = v.currentBorrower || matchedLoan?.employeeName || 'Peminjaman Aktif';
                const destination = v.currentDestination || matchedLoan?.destination || v.note || 'Dinas luar kantor';
                const schedule = v.currentScheduleLabel || matchedLoan?.scheduleLabel || v.lastScan;

                return (
                  <div key={v.id} className="py-3.5 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[11px] text-light-on-surface-variant">
                          {v.vehicleCode || '-'}
                        </span>
                        <span className="text-[13px] font-semibold text-light-on-surface truncate">
                          {v.name}
                        </span>
                      </div>
                      <PlateBadge plate={v.plate} />
                    </div>
                    <p className="text-[12px] font-medium text-light-on-surface">
                      {borrower}
                    </p>
                    <p className="text-[12px] text-light-on-surface-variant truncate">
                      {destination}
                    </p>
                    <span className="text-[11px] font-mono text-light-on-surface-variant tabular-nums">
                      {schedule}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Baris Bawah: Unit Dalam Perawatan (Real DB) & Riwayat Scan Terbaru (Real DB) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
        <section
          aria-label="Kendaraan Dalam Perawatan"
          className="bg-white border border-light-outline-variant/60 rounded-2xl p-5 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-headline text-[16px] font-semibold text-light-on-surface">
              Kendaraan Dalam Perawatan
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('armada')}
              className="text-[13px] font-medium text-light-primary hover:underline cursor-pointer whitespace-nowrap"
            >
              Kelola Armada
            </button>
          </div>

          {maintenanceVehicles.length === 0 ? (
            <div className="flex items-center gap-2 text-[13px] text-light-on-surface-variant py-3">
              <CheckCircle2 className="w-4 h-4 text-kemenag-green shrink-0" />
              <span>Tidak ada kendaraan yang sedang dalam status perawatan.</span>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {maintenanceVehicles.map((v) => (
                <div
                  key={v.id}
                  className="p-3.5 rounded-xl bg-light-surface border border-light-outline-variant/50 flex items-start justify-between gap-3"
                >
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[11px] text-light-on-surface-variant">
                        {v.vehicleCode || '-'}
                      </span>
                      <span className="text-[13px] font-semibold text-light-on-surface">
                        {v.name}
                      </span>
                    </div>
                    <span className="text-[12px] text-light-on-surface-variant">
                      {v.note || 'Dalam status perawatan/servis'}
                    </span>
                    <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                      Odometer: {v.odometer.toLocaleString('id-ID')} km
                    </span>
                  </div>
                  <PlateBadge plate={v.plate} />
                </div>
              ))}
            </div>
          )}

          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('pengguna')}
              className="mt-1 p-3 rounded-xl bg-kemenag-green-tint/40 border border-kemenag-green/20 flex items-center justify-between gap-3 text-left hover:bg-kemenag-green-tint/70 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <Users className="w-4 h-4 text-light-primary shrink-0" />
                <div className="flex flex-col">
                  <span className="text-[12px] font-semibold text-kemenag-green-dark">
                    {employees.length} Akun Terdaftar
                  </span>
                  <span className="text-[11px] text-light-on-surface-variant tabular-nums">
                    {adminCount} Admin · {pegawaiCount} Pegawai · {satpamCount} Satpam
                  </span>
                </div>
              </div>
              <span className="text-[12px] font-medium text-light-primary">Kelola</span>
            </button>
          )}
        </section>

        <section
          aria-label="Riwayat Scan Terbaru"
          className="bg-white border border-light-outline-variant/60 rounded-2xl p-5 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-headline text-[16px] font-semibold text-light-on-surface">
              Riwayat Scan Gerbang Terbaru
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('log-gerbang')}
              className="text-[13px] font-medium text-light-primary hover:underline cursor-pointer whitespace-nowrap"
            >
              Semua Log
            </button>
          </div>

          {anomalyCount > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('log-gerbang')}
              className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-left flex items-start gap-2.5 hover:bg-danger/15 transition-colors cursor-pointer"
            >
              <AlertTriangle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
              <div className="flex flex-col gap-0.5">
                <span className="text-[12px] font-semibold text-danger">
                  {anomalyCount} Scan Ditolak / Anomali Tercatat
                </span>
                <span className="text-[11px] text-light-on-surface-variant">
                  Tinjau riwayat pemindaian untuk memastikan keamanan armada.
                </span>
              </div>
            </button>
          )}

          <div className="divide-y divide-light-outline-variant/40">
            {recentLogs.length === 0 ? (
              <p className="py-4 text-[13px] text-light-on-surface-variant">
                Belum ada aktivitas scan barcode di database.
              </p>
            ) : (
              recentLogs.map((log) => {
                const isAnomaly = log.direction === 'anomali';
                const labelText = isAnomaly
                  ? 'Gagal'
                  : log.direction === 'keluar'
                  ? 'Keluar'
                  : 'Kembali';
                const labelTone = isAnomaly
                  ? 'text-danger'
                  : log.direction === 'keluar'
                  ? 'text-[#8B6508]'
                  : 'text-kemenag-green-dark';

                return (
                  <div key={log.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-1.5 text-[13px]">
                        <span className="font-mono font-semibold text-light-on-surface tabular-nums">
                          {log.plate}
                        </span>
                        <span className="text-light-on-surface-variant truncate">
                          · {log.vehicleName}
                        </span>
                      </div>
                      <span className="text-[11px] text-light-on-surface-variant">
                        {log.officer} · {log.timeShort}
                      </span>
                    </div>
                    <span className={`text-[12px] font-semibold whitespace-nowrap ${labelTone}`}>
                      {labelText}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      <QuickLoanModal open={quickLoanOpen} onClose={() => setQuickLoanOpen(false)} />

      {/* Modal Detail Pengajuan (Tanpa Surat / Upload / TTD) */}
      <Modal
        open={Boolean(detailReq)}
        onClose={() => setDetailReqId(null)}
        title={`Detail Pengajuan · #${detailReq?.id ?? ''}`}
        subtitle={detailReq ? `${detailReq.employeeName} · ${detailReq.bidang}` : undefined}
        maxWidth="max-w-lg"
      >
        {detailReq && (
          <div className="flex flex-col gap-4 text-[13px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-light-on-surface-variant">Status</span>
              <RequestStatusLabel status={detailReq.status} />
            </div>

            <div className="p-3.5 rounded-xl bg-light-surface border border-light-outline-variant/50 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-light-on-surface">
                  {detailReq.vehicleName}
                </span>
                <PlateBadge plate={detailReq.plate} />
              </div>
              <span className="text-[12px] text-light-on-surface-variant tabular-nums">
                {detailReq.scheduleLabel}
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex justify-between gap-3">
                <span className="text-light-on-surface-variant">Tujuan</span>
                <span className="font-medium text-light-on-surface text-right">
                  {detailReq.destination}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-light-on-surface-variant">Keperluan</span>
                <span className="text-light-on-surface text-right max-w-[260px]">
                  {detailReq.keperluan || detailReq.destination}
                </span>
              </div>
              {detailReq.status === 'ditolak' && (detailReq.rejectionReason || detailReq.adminNote) ? (
                <div className="p-3 rounded-lg bg-danger/10 border border-danger/25 text-danger text-[12px]">
                  <strong>Alasan Penolakan:</strong> {detailReq.rejectionReason || detailReq.adminNote}
                </div>
              ) : detailReq.adminNote ? (
                <div className="p-3 rounded-lg bg-kemenag-green-tint/50 text-kemenag-green-dark text-[12px]">
                  <strong>Catatan Admin:</strong> {detailReq.adminNote}
                </div>
              ) : null}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              {detailReq.status === 'menunggu' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setRejectTargetId(detailReq.id);
                      setRejectReason('');
                    }}
                    className="px-4 py-2 rounded-lg border border-danger text-danger font-medium hover:bg-danger hover:text-white cursor-pointer"
                  >
                    Tolak
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await approveRequest(detailReq.id);
                      if (ok) setDetailReqId(null);
                    }}
                    className="px-4 py-2 rounded-lg bg-light-primary text-white font-medium hover:bg-kemenag-green-dark cursor-pointer"
                  >
                    Setujui
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setDetailReqId(null)}
                className="px-4 py-2 rounded-lg border border-light-outline-variant text-light-on-surface font-medium hover:bg-light-surface cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(rejectTargetId)}
        onClose={() => setRejectTargetId(null)}
        title={`Tolak Pengajuan #${rejectTargetId ?? ''}`}
        subtitle="Alasan penolakan wajib diisi dan akan tampil di riwayat peminjaman Pegawai"
        maxWidth="max-w-md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!rejectTargetId || rejectReason.trim().length < 3) return;
            const ok = await rejectRequest(rejectTargetId, rejectReason.trim());
            if (ok) {
              setRejectTargetId(null);
              setRejectReason('');
              setDetailReqId(null);
            }
          }}
          className="flex flex-col gap-4"
        >
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-light-on-surface">
              Alasan Penolakan <span className="text-danger">*</span>
            </span>
            <textarea
              required
              minLength={3}
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Contoh: Kendaraan sedang digunakan agenda dinas lain atau perawatan."
              className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </label>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectTargetId(null)}
              className="px-4 py-2 rounded-lg border border-light-outline-variant text-[13px] font-medium cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={rejectReason.trim().length < 3}
              className="px-4 py-2 rounded-lg bg-danger text-white text-[13px] font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              Konfirmasi Tolak
            </button>
          </div>
        </form>
      </Modal>
    </AdminLayout>
  );
}
