import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Car,
  CheckCircle2,
  LogIn,
  LogOut,
  RefreshCw,
  Shield,
} from 'lucide-react';
import { useSipkd } from '../../context/SipkdContext';
import { SatpamRoute } from '../../types';
import { PlateBadge } from '../ui';

const JAKARTA_DATE_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function SatpamDashboardView({
  onNavigate,
  onStartScan,
}: {
  onNavigate: (r: SatpamRoute) => void;
  onStartScan: (mode: 'keluar' | 'kembali') => void;
}) {
  const {
    user,
    vehicles,
    gateLogs,
    usageTransactions,
    satpamSummary,
    isPreviewMode,
    dataLoading,
    refreshSatpamData,
  } = useSipkd();

  const borrowedVehicles = useMemo(
    () => vehicles.filter((v) => v.status === 'dipinjam'),
    [vehicles]
  );

  // In live mode, backend already scopes gateLogs for Satpam; filter strictly as defense in depth
  const myLogs = useMemo(() => {
    if (!user) return [];
    if (user.role === 'admin' || user.role === 'super_admin') return gateLogs;
    return gateLogs.filter(
      (l) => l.officerId === user.id || (!l.officerId && l.officer === user.name)
    );
  }, [gateLogs, user]);

  // Real DB summary from server; compute locally only in preview mode
  const summary = useMemo(() => {
    if (!isPreviewMode) {
      return {
        keluarToday: satpamSummary.keluarToday,
        kembaliToday: satpamSummary.kembaliToday,
        sedangDiluar: Math.max(satpamSummary.sedangDiluar, borrowedVehicles.length),
        ditolakToday: satpamSummary.ditolakToday,
      };
    }
    const todayWib = JAKARTA_DATE_FMT.format(new Date());
    let keluarToday = 0;
    let kembaliToday = 0;
    let ditolakToday = 0;
    for (const l of gateLogs) {
      const d = new Date(l.scannedAt);
      if (Number.isNaN(d.getTime()) || JAKARTA_DATE_FMT.format(d) !== todayWib) continue;
      if (l.outcome === 'VALID_KELUAR') keluarToday += 1;
      else if (l.outcome === 'VALID_KEMBALI') kembaliToday += 1;
      else if (l.outcome === 'REJECTED') ditolakToday += 1;
    }
    return {
      keluarToday,
      kembaliToday,
      sedangDiluar: borrowedVehicles.length,
      ditolakToday,
    };
  }, [borrowedVehicles.length, gateLogs, isPreviewMode, satpamSummary]);

  const activeTxMap = useMemo(() => {
    const map = new Map<string, (typeof usageTransactions)[number]>();
    usageTransactions
      .filter((t) => t.status === 'berlangsung')
      .forEach((t) => map.set(t.vehicleId, t));
    return map;
  }, [usageTransactions]);

  return (
    <div className="flex flex-col gap-5">
      {/* Banner Sambutan Satpam */}
      <section className="rounded-2xl bg-kemenag-green text-white p-5 sm:p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-[12px] font-medium text-kemenag-gold mb-1">
            <Shield className="w-4 h-4 shrink-0" />
            <span>
              Akun Satpam · {user?.username || user?.nip || 'Petugas Gerbang'}
            </span>
          </div>
          <h1 className="font-display text-[22px] sm:text-[26px] font-bold tracking-tight truncate">
            Selamat Bertugas, {user?.name || 'Petugas'}
          </h1>
          <p className="text-[13px] text-white/85 mt-1">
            {user?.unit || 'Pos Gerbang Utama'} — Setiap pemindaian QR tercatat otomatis pada database.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 lg:shrink-0">
          <button
            type="button"
            onClick={() => onStartScan('keluar')}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white text-kemenag-green-dark text-[13px] font-bold hover:bg-kemenag-gold hover:text-kemenag-green-dark transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Scan Keluar</span>
          </button>
          <button
            type="button"
            onClick={() => onStartScan('kembali')}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-kemenag-green-dark text-white border border-white/25 text-[13px] font-bold hover:bg-white hover:text-kemenag-green-dark transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4 shrink-0" />
            <span>Scan Kembali</span>
          </button>
          {!isPreviewMode && (
            <button
              type="button"
              onClick={() => void refreshSatpamData()}
              disabled={dataLoading}
              aria-label="Muat ulang data dashboard Satpam"
              className="inline-flex items-center justify-center p-3 rounded-xl bg-white/10 text-white border border-white/20 hover:bg-white/20 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${dataLoading ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
      </section>

      {/* Ringkasan KPI Hari Ini (Data Real Database) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-light-outline-variant/60 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-2 shadow-[0_2px_10px_rgba(0,33,14,0.03)]">
          <div className="min-w-0">
            <div className="text-[11px] sm:text-[12px] font-medium text-light-on-surface-variant">
              Keluar Hari Ini
            </div>
            <div className="font-display text-[26px] sm:text-[30px] font-bold text-kemenag-green-dark mt-0.5 tabular-nums">
              {summary.keluarToday}
            </div>
            <div className="text-[11px] text-light-on-surface-variant mt-0.5 truncate">
              Scan valid keluar
            </div>
          </div>
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-kemenag-gold-soft text-[#78590C] flex items-center justify-center shrink-0">
            <LogOut className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-light-outline-variant/60 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-2 shadow-[0_2px_10px_rgba(0,33,14,0.03)]">
          <div className="min-w-0">
            <div className="text-[11px] sm:text-[12px] font-medium text-light-on-surface-variant">
              Kembali Hari Ini
            </div>
            <div className="font-display text-[26px] sm:text-[30px] font-bold text-kemenag-green mt-0.5 tabular-nums">
              {summary.kembaliToday}
            </div>
            <div className="text-[11px] text-light-on-surface-variant mt-0.5 truncate">
              Scan valid kembali
            </div>
          </div>
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-kemenag-green-tint text-kemenag-green-dark flex items-center justify-center shrink-0">
            <LogIn className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-light-outline-variant/60 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-2 shadow-[0_2px_10px_rgba(0,33,14,0.03)]">
          <div className="min-w-0">
            <div className="text-[11px] sm:text-[12px] font-medium text-light-on-surface-variant">
              Masih di Luar
            </div>
            <div className="font-display text-[26px] sm:text-[30px] font-bold text-warning mt-0.5 tabular-nums">
              {summary.sedangDiluar}
            </div>
            <div className="text-[11px] text-light-on-surface-variant mt-0.5 truncate">
              Belum kembali ke pool
            </div>
          </div>
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-warning/15 text-warning flex items-center justify-center shrink-0">
            <Car className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-light-outline-variant/60 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-2 shadow-[0_2px_10px_rgba(0,33,14,0.03)]">
          <div className="min-w-0">
            <div className="text-[11px] sm:text-[12px] font-medium text-light-on-surface-variant">
              Scan Gagal Hari Ini
            </div>
            <div className="font-display text-[26px] sm:text-[30px] font-bold text-danger mt-0.5 tabular-nums">
              {summary.ditolakToday}
            </div>
            <div className="text-[11px] text-light-on-surface-variant mt-0.5 truncate">
              Ditolak validasi server
            </div>
          </div>
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-danger/10 text-danger flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>
      </section>

      {/* Kendaraan Sedang Di Pinjam & Riwayat Scan Terbaru */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <section className="bg-white border border-light-outline-variant/60 rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(0,33,14,0.03)]">
          <div className="px-5 py-4 border-b border-light-outline-variant/50 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-[16px] font-bold text-light-on-surface">
                Kendaraan Masih di Luar
              </h2>
              <p className="text-[12px] text-light-on-surface-variant">
                Unit yang sedang dipinjam dan menunggu scan kembali.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('dipinjam')}
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-kemenag-green hover:text-kemenag-green-dark cursor-pointer whitespace-nowrap"
            >
              <span>Lihat Semua</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-light-outline-variant/40">
            {borrowedVehicles.length === 0 ? (
              <div className="p-8 text-center text-[13px] text-light-on-surface-variant">
                Semua kendaraan saat ini berada di pool.
              </div>
            ) : (
              borrowedVehicles.slice(0, 5).map((v) => {
                const tx = activeTxMap.get(v.id);
                return (
                  <div key={v.id} className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-[14px] text-light-on-surface truncate">
                          {v.name}
                        </span>
                        <PlateBadge plate={v.plate} />
                      </div>
                      <div className="text-[12px] text-light-on-surface-variant mt-1">
                        Peminjam:{' '}
                        <strong className="text-light-on-surface">
                          {tx?.borrower || v.currentBorrower || 'Tidak tercatat'}
                        </strong>
                      </div>
                      <div className="text-[11px] text-light-on-surface-variant mt-0.5">
                        Petugas keluar: {tx?.checkoutOfficerName || '-'} · {v.lastScan}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onStartScan('kembali')}
                      className="px-3 py-2 rounded-lg bg-kemenag-green-tint text-kemenag-green-dark hover:bg-kemenag-green hover:text-white text-[12px] font-semibold transition-colors cursor-pointer shrink-0"
                    >
                      Scan Kembali
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="bg-white border border-light-outline-variant/60 rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(0,33,14,0.03)]">
          <div className="px-5 py-4 border-b border-light-outline-variant/50 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-[16px] font-bold text-light-on-surface">
                Riwayat Scan Terbaru
              </h2>
              <p className="text-[12px] text-light-on-surface-variant">
                Status berhasil atau gagal pemindaian akun Anda.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('riwayat')}
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-kemenag-green hover:text-kemenag-green-dark cursor-pointer whitespace-nowrap"
            >
              <span>Selengkapnya</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-light-outline-variant/40">
            {myLogs.length === 0 ? (
              <div className="p-8 text-center text-[13px] text-light-on-surface-variant">
                Belum ada aktivitas scan pada akun ini.
              </div>
            ) : (
              myLogs.slice(0, 5).map((log) => {
                const isRejected = log.outcome === 'REJECTED';
                const isKeluar = log.outcome === 'VALID_KELUAR';
                return (
                  <div key={log.id} className="p-4 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          isRejected
                            ? 'bg-danger/15 text-danger'
                            : isKeluar
                            ? 'bg-kemenag-gold-soft text-[#78590C]'
                            : 'bg-kemenag-green-tint text-kemenag-green-dark'
                        }`}
                      >
                        {isRejected ? (
                          <AlertTriangle className="w-4 h-4" />
                        ) : isKeluar ? (
                          <LogOut className="w-4 h-4" />
                        ) : (
                          <LogIn className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[13px] font-semibold text-light-on-surface truncate">
                            {log.vehicleName}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              isRejected
                                ? 'bg-danger/15 text-danger'
                                : 'bg-kemenag-green-tint text-kemenag-green-dark'
                            }`}
                          >
                            {!isRejected && <CheckCircle2 className="w-3 h-3" />}
                            {isRejected ? 'Gagal' : 'Berhasil'}
                          </span>
                        </div>
                        <div className="text-[12px] text-light-on-surface-variant truncate mt-0.5">
                          {isRejected
                            ? log.note || 'Scan ditolak oleh validasi server'
                            : `${isKeluar ? 'Keluar' : 'Kembali'} · ${log.borrower}`}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-light-on-surface-variant whitespace-nowrap tabular-nums">
                      {log.timeShort}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
