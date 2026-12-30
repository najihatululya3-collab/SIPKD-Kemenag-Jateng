import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  History,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useSipkd } from '../../context/SipkdContext';
import { PlateBadge } from '../ui';

type OutcomeFilter = 'semua' | 'VALID_KELUAR' | 'VALID_KEMBALI' | 'REJECTED';

export function SatpamRiwayatView() {
  const { user, gateLogs, isPreviewMode, dataLoading, refreshSatpamData } = useSipkd();
  const [filter, setFilter] = useState<OutcomeFilter>('semua');
  const [search, setSearch] = useState('');

  const personalLogs = useMemo(() => {
    if (!user) return [];
    if (user.role === 'admin' || user.role === 'super_admin') return gateLogs;
    return gateLogs.filter(
      (l) => l.officerId === user.id || (!l.officerId && l.officer === user.name)
    );
  }, [gateLogs, user]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return personalLogs.filter((l) => {
      if (filter !== 'semua' && l.outcome !== filter) return false;
      if (!q) return true;
      return (
        l.vehicleName.toLowerCase().includes(q) ||
        l.plate.toLowerCase().includes(q) ||
        l.borrower.toLowerCase().includes(q) ||
        l.qrToken.toLowerCase().includes(q) ||
        l.officer.toLowerCase().includes(q) ||
        (l.note || '').toLowerCase().includes(q)
      );
    });
  }, [personalLogs, filter, search]);

  const tabs: Array<{ id: OutcomeFilter; label: string }> = [
    { id: 'semua', label: 'Semua' },
    { id: 'VALID_KELUAR', label: 'Keluar' },
    { id: 'VALID_KEMBALI', label: 'Kembali' },
    { id: 'REJECTED', label: 'Gagal / Ditolak' },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[22px] sm:text-[24px] font-bold text-light-on-surface">
            Riwayat Scan
          </h1>
          <p className="text-[13px] text-light-on-surface-variant mt-0.5">
            {user?.role === 'admin' || user?.role === 'super_admin'
              ? 'Menampilkan seluruh riwayat pemindaian QR kendaraan.'
              : (
                <>
                  Menampilkan riwayat pemindaian milik akun{' '}
                  <strong className="text-light-on-surface">{user?.name}</strong> (
                  {user?.username}).
                </>
              )}
          </p>
        </div>

        {!isPreviewMode && (
          <button
            type="button"
            onClick={() => void refreshSatpamData()}
            disabled={dataLoading}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-light-outline-variant bg-white text-[12px] font-semibold text-light-on-surface hover:bg-light-surface disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
            <span>Muat Ulang</span>
          </button>
        )}
      </div>

      <section className="bg-white border border-light-outline-variant/60 rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(0,33,14,0.03)]">
        <div className="p-4 border-b border-light-outline-variant/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {tabs.map((item) => {
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-kemenag-green text-white'
                      : 'bg-light-surface text-light-on-surface-variant hover:bg-kemenag-green-tint hover:text-kemenag-green-dark'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kendaraan, plat, alasan..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface text-[13px] focus:bg-white focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary/15"
            />
          </div>
        </div>

        {/* Tampilan Tabel Responsif (Desktop) & Kartu (Mobile) */}
        {filtered.length === 0 ? (
          <div className="p-10 text-center flex flex-col items-center gap-2 text-light-on-surface-variant">
            <History className="w-6 h-6 text-kemenag-green" />
            <div className="text-[13px]">Belum ada riwayat scan yang sesuai filter.</div>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-light-surface-container-low/70 border-b border-light-outline-variant/60 text-[12px] font-medium text-light-on-surface-variant">
                    <th scope="col" className="px-4 py-3 whitespace-nowrap">Waktu Scan</th>
                    <th scope="col" className="px-3 py-3 whitespace-nowrap">Kendaraan &amp; Plat</th>
                    <th scope="col" className="px-3 py-3 whitespace-nowrap">Peminjam</th>
                    <th scope="col" className="px-3 py-3 whitespace-nowrap">Jenis</th>
                    <th scope="col" className="px-3 py-3 whitespace-nowrap">Petugas Satpam</th>
                    <th scope="col" className="px-3 py-3 whitespace-nowrap">Hasil</th>
                    <th scope="col" className="px-4 py-3 whitespace-nowrap">Keterangan / Alasan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant/40 text-[13px]">
                  {filtered.map((log) => {
                    const isRejected = log.outcome === 'REJECTED';
                    const isKeluar = log.outcome === 'VALID_KELUAR';
                    return (
                      <tr
                        key={log.id}
                        className={isRejected ? 'bg-danger/[0.03]' : 'hover:bg-light-surface/60'}
                      >
                        <td className="px-4 py-3.5 align-top font-mono text-[12px] text-light-on-surface whitespace-nowrap tabular-nums">
                          {log.timeFull}
                        </td>
                        <td className="px-3 py-3.5 align-top">
                          <div className="font-semibold text-light-on-surface">
                            {log.vehicleName}
                          </div>
                          <div className="mt-1 flex items-center gap-2 flex-wrap">
                            {log.plate !== '-' ? (
                              <PlateBadge plate={log.plate} />
                            ) : (
                              <span className="font-mono text-[11px] text-danger">
                                {log.qrToken}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3.5 align-top text-light-on-surface">
                          {log.borrower && log.borrower !== '-' ? log.borrower : '-'}
                        </td>
                        <td className="px-3 py-3.5 align-top whitespace-nowrap">
                          {isKeluar ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-kemenag-gold-soft text-[#78590C] text-[11px] font-semibold">
                              <LogOut className="w-3 h-3" />
                              Keluar
                            </span>
                          ) : !isRejected ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-kemenag-green-tint text-kemenag-green-dark text-[11px] font-semibold">
                              <LogIn className="w-3 h-3" />
                              Kembali
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-danger/10 text-danger text-[11px] font-semibold">
                              <AlertTriangle className="w-3 h-3" />
                              Anomali
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 align-top">
                          <div className="font-medium text-light-on-surface">{log.officer}</div>
                          {log.officerUsername && (
                            <div className="font-mono text-[11px] text-light-on-surface-variant">
                              @{log.officerUsername}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3.5 align-top whitespace-nowrap">
                          {isRejected ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-danger text-white text-[11px] font-semibold">
                              Gagal
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-kemenag-green text-white text-[11px] font-semibold">
                              <CheckCircle2 className="w-3 h-3" />
                              Berhasil
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 align-top text-[12px] text-light-on-surface-variant max-w-xs">
                          <span className={isRejected ? 'text-danger font-medium' : ''}>
                            {log.note || '-'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-light-outline-variant/40">
              {filtered.map((log) => {
                const isRejected = log.outcome === 'REJECTED';
                const isKeluar = log.outcome === 'VALID_KELUAR';
                return (
                  <div
                    key={log.id}
                    className={`p-4 flex flex-col gap-2.5 ${isRejected ? 'bg-danger/[0.03]' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-[14px] text-light-on-surface">
                          {log.vehicleName}
                        </div>
                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          {log.plate !== '-' ? (
                            <PlateBadge plate={log.plate} />
                          ) : (
                            <span className="font-mono text-[11px] text-danger font-semibold">
                              {log.qrToken}
                            </span>
                          )}
                          <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                            {log.timeFull}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                          isRejected
                            ? 'bg-danger text-white'
                            : 'bg-kemenag-green text-white'
                        }`}
                      >
                        {!isRejected && <CheckCircle2 className="w-3 h-3" />}
                        {isRejected ? 'Gagal' : 'Berhasil'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 text-[12px] bg-light-surface rounded-xl p-3 border border-light-outline-variant/40">
                      <div>
                        <span className="text-light-on-surface-variant">Jenis: </span>
                        <strong className="text-light-on-surface">
                          {isRejected ? 'Anomali' : isKeluar ? 'Keluar' : 'Kembali'}
                        </strong>
                      </div>
                      <div className="text-right">
                        <span className="text-light-on-surface-variant">Petugas: </span>
                        <strong className="text-light-on-surface">{log.officer}</strong>
                        {log.officerUsername && (
                          <div className="font-mono text-[10px] text-light-on-surface-variant">
                            @{log.officerUsername}
                          </div>
                        )}
                      </div>
                      <div className="col-span-2">
                        <span className="text-light-on-surface-variant">Peminjam: </span>
                        <span className="font-medium text-light-on-surface">
                          {log.borrower && log.borrower !== '-' ? log.borrower : '-'}
                        </span>
                      </div>
                    </div>

                    {log.note && (
                      <div
                        className={`text-[12px] leading-relaxed ${
                          isRejected ? 'text-danger font-medium' : 'text-light-on-surface-variant'
                        }`}
                      >
                        {isRejected ? `Alasan gagal: ${log.note}` : log.note}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
