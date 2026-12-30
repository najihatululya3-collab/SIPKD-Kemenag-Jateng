import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Car,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  Lock,
  LogIn,
  LogOut,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useSipkd } from '../context/SipkdContext';
import { apiRequest } from '../lib/api';
import { AdminRoute, UsageTransaction } from '../types';
import { AdminLayout } from './AdminLayout';
import { Modal, PlateBadge } from './ui';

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

function formatTimeWib(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const formatted = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
  return `${formatted} WIB`;
}

export function RiwayatPenggunaanPage({
  onNavigate,
}: {
  onNavigate: (route: AdminRoute) => void;
}) {
  const { vehicles } = useSipkd();

  const [allTransactions, setAllTransactions] = useState<UsageTransaction[]>([]);
  const [transactions, setTransactions] = useState<UsageTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [borrower, setBorrower] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'berlangsung' | 'selesai'>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [detailTx, setDetailTx] = useState<UsageTransaction | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 220);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadAllSummary = useCallback(async () => {
    try {
      const data = await apiRequest<{ usageTransactions: UsageTransaction[] }>(
        '/api/usage-transactions'
      );
      setAllTransactions(data.usageTransactions || []);
    } catch {
      // Filtered request handles visible error reporting
    }
  }, []);

  const loadFiltered = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (vehicleId) params.set('vehicleId', vehicleId);
      if (borrower) params.set('borrower', borrower);
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);

      const query = params.toString();
      const path = query ? `/api/usage-transactions?${query}` : '/api/usage-transactions';
      const data = await apiRequest<{ usageTransactions: UsageTransaction[] }>(path);
      const list = data.usageTransactions || [];
      setTransactions(list);
      if (!query) {
        setAllTransactions(list);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat riwayat penggunaan kendaraan dari server.'
      );
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, vehicleId, borrower, statusFilter, startDate, endDate]);

  useEffect(() => {
    void loadAllSummary();
  }, [loadAllSummary]);

  useEffect(() => {
    void loadFiltered();
  }, [loadFiltered]);

  const borrowerOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const tx of allTransactions) {
      if (tx.borrower) unique.add(tx.borrower);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, 'id-ID'));
  }, [allTransactions]);

  const kpi = useMemo(() => {
    const source = allTransactions;
    const total = source.length;
    const active = source.filter((t) => t.status === 'berlangsung').length;
    const completed = source.filter((t) => t.status === 'selesai').length;
    return { total, active, completed };
  }, [allTransactions]);

  const hasActiveFilter = Boolean(
    search.trim() || vehicleId || borrower || statusFilter !== 'all' || startDate || endDate
  );

  const resetFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setVehicleId('');
    setBorrower('');
    setStatusFilter('all');
    setStartDate('');
    setEndDate('');
  };

  const handleRefresh = () => {
    void loadAllSummary();
    void loadFiltered();
  };

  return (
    <AdminLayout
      activeRoute="riwayat-penggunaan"
      onNavigate={onNavigate}
      breadcrumb="Riwayat Penggunaan"
      headerTitle="Riwayat Penggunaan Kendaraan"
      headerMeta="Arsip transaksi keluar dan kembali kendaraan berdasarkan scan QR Satpam. Bersifat baca-saja (read-only)."
      headerActions={
        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-[10px] border border-light-outline-variant bg-white text-light-on-surface text-[13px] font-medium hover:bg-light-surface-container-low disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Muat Ulang</span>
        </button>
      }
    >
      {/* KPI Ringkas */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="bg-white border border-light-outline-variant/60 rounded-xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-kemenag-green-tint text-kemenag-green flex items-center justify-center shrink-0">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[12px] text-light-on-surface-variant">Total Transaksi</span>
            <span className="font-headline text-[24px] leading-tight font-bold text-light-on-surface tabular-nums">
              {kpi.total}
            </span>
          </div>
        </div>

        <div className="bg-white border border-light-outline-variant/60 rounded-xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-kemenag-gold-soft/80 text-[#78590C] flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[12px] text-light-on-surface-variant">Sedang Berlangsung</span>
            <span className="font-headline text-[24px] leading-tight font-bold text-[#78590C] tabular-nums">
              {kpi.active}
            </span>
          </div>
        </div>

        <div className="bg-white border border-light-outline-variant/60 rounded-xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-kemenag-green-tint text-kemenag-green-dark flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[12px] text-light-on-surface-variant">Penggunaan Selesai</span>
            <span className="font-headline text-[24px] leading-tight font-bold text-kemenag-green-dark tabular-nums">
              {kpi.completed}
            </span>
          </div>
        </div>
      </section>

      {/* Info Read-Only Audit */}
      <div className="px-4 py-2.5 rounded-xl bg-kemenag-green-tint/55 border border-kemenag-green/20 flex items-center gap-2.5 text-[12px] text-kemenag-green-dark">
        <Lock className="w-4 h-4 shrink-0 text-kemenag-green" />
        <span>
          Data waktu keluar, waktu kembali, dan petugas scan tercatat otomatis dari pemindaian QR
          di pos gerbang serta tidak dapat diubah atau dihapus secara manual.
        </span>
      </div>

      {/* Filter Bar */}
      <section className="bg-white border border-light-outline-variant/60 rounded-xl p-4 flex flex-col gap-3">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-3">
          <div className="relative md:col-span-2 xl:col-span-2">
            <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari peminjam, kendaraan, plat, ID, atau tujuan..."
              aria-label="Cari riwayat penggunaan"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] text-light-on-surface placeholder:text-light-on-surface-variant/70 focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter Kendaraan"
            value={vehicleId}
            onChange={(e) => setVehicleId(e.target.value)}
            className="w-full pl-3 pr-8 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none cursor-pointer"
          >
            <option value="">Semua Kendaraan</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.plate} — {v.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Pegawai Peminjam"
            value={borrower}
            onChange={(e) => setBorrower(e.target.value)}
            className="w-full pl-3 pr-8 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none cursor-pointer"
          >
            <option value="">Semua Pegawai</option>
            {borrowerOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Status Transaksi"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | 'berlangsung' | 'selesai')
            }
            className="w-full pl-3 pr-8 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none cursor-pointer"
          >
            <option value="all">Semua Status</option>
            <option value="berlangsung">Berlangsung</option>
            <option value="selesai">Selesai</option>
          </select>

          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Dari tanggal penggunaan"
              title="Dari tanggal"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full min-w-0 px-2.5 py-2 rounded-lg border border-light-outline-variant bg-white text-[12px] text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
            <span className="text-[12px] text-light-on-surface-variant shrink-0">s/d</span>
            <input
              type="date"
              aria-label="Sampai tanggal penggunaan"
              title="Sampai tanggal"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full min-w-0 px-2.5 py-2 rounded-lg border border-light-outline-variant bg-white text-[12px] text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-light-on-surface-variant">
          <span>
            Menampilkan <strong className="text-light-on-surface tabular-nums">{transactions.length}</strong>{' '}
            dari <strong className="text-light-on-surface tabular-nums">{allTransactions.length}</strong>{' '}
            transaksi penggunaan.
          </span>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-light-primary hover:bg-kemenag-green-tint/70 font-medium cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filter</span>
            </button>
          )}
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-danger/10 border border-danger/25 text-danger text-[13px]"
        >
          {error}
        </div>
      )}

      {/* Desktop Table */}
      <section className="hidden md:block bg-white border border-light-outline-variant/60 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-light-surface-container-low/70 border-b border-light-outline-variant/60 text-[12px] font-medium text-light-on-surface-variant">
                <th scope="col" className="px-4 py-3 whitespace-nowrap">Pegawai Peminjam</th>
                <th scope="col" className="px-3 py-3 whitespace-nowrap">Kendaraan &amp; Plat</th>
                <th scope="col" className="px-3 py-3 whitespace-nowrap">Tanggal Penggunaan</th>
                <th scope="col" className="px-3 py-3 whitespace-nowrap">Keluar &amp; Satpam</th>
                <th scope="col" className="px-3 py-3 whitespace-nowrap">Kembali &amp; Satpam</th>
                <th scope="col" className="px-3 py-3 whitespace-nowrap">Status</th>
                <th scope="col" className="px-4 py-3 text-right whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant/40 text-[13px]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-light-on-surface-variant">
                    Memuat data riwayat penggunaan kendaraan...
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-light-on-surface-variant">
                    Tidak ada riwayat penggunaan kendaraan yang sesuai filter.
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => (
                  <tr
                    key={tx.id}
                    onClick={() => setDetailTx(tx)}
                    className="hover:bg-light-surface/70 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3.5 align-top">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-semibold text-light-on-surface">{tx.borrower}</span>
                        {(tx.borrowerBidang || tx.borrowerNip) && (
                          <span className="text-[11px] text-light-on-surface-variant">
                            {tx.borrowerBidang || '-'}
                            {tx.borrowerNip ? ` · ${tx.borrowerNip}` : ''}
                          </span>
                        )}
                        <span className="font-mono text-[11px] text-light-on-surface-variant/80">
                          {tx.id}
                        </span>
                      </div>
                    </td>

                    <td className="px-3 py-3.5 align-top">
                      <div className="flex flex-col gap-1">
                        <span className="font-medium text-light-on-surface">{tx.vehicleName}</span>
                        <PlateBadge plate={tx.plate} />
                      </div>
                    </td>

                    <td className="px-3 py-3.5 align-top">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-light-on-surface font-medium tabular-nums whitespace-nowrap">
                          {formatDateWib(tx.checkoutAt)}
                        </span>
                        {tx.destination && (
                          <span className="text-[11px] text-light-on-surface-variant line-clamp-1 max-w-[190px]">
                            {tx.destination}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-3 py-3.5 align-top">
                      <div className="flex flex-col gap-0.5">
                        <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#78590C] tabular-nums whitespace-nowrap">
                          <LogOut className="w-3.5 h-3.5 shrink-0" />
                          <span>{formatTimeWib(tx.checkoutAt)}</span>
                        </span>
                        <span className="text-[12px] text-light-on-surface">
                          {tx.checkoutOfficerName}
                        </span>
                        {tx.checkoutOfficerUsername && (
                          <span className="font-mono text-[11px] text-light-on-surface-variant">
                            @{tx.checkoutOfficerUsername}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-3 py-3.5 align-top">
                      {tx.checkinAt ? (
                        <div className="flex flex-col gap-0.5">
                          <span className="inline-flex items-center gap-1 text-[12px] font-medium text-kemenag-green-dark tabular-nums whitespace-nowrap">
                            <LogIn className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {formatDateWib(tx.checkinAt) === formatDateWib(tx.checkoutAt)
                                ? formatTimeWib(tx.checkinAt)
                                : formatDateTimeWib(tx.checkinAt)}
                            </span>
                          </span>
                          <span className="text-[12px] text-light-on-surface">
                            {tx.checkinOfficerName || '-'}
                          </span>
                          {tx.checkinOfficerUsername && (
                            <span className="font-mono text-[11px] text-light-on-surface-variant">
                              @{tx.checkinOfficerUsername}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[12px] italic text-light-on-surface-variant">
                          Belum kembali
                        </span>
                      )}
                    </td>

                    <td className="px-3 py-3.5 align-top">
                      {tx.status === 'berlangsung' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-kemenag-gold-soft text-[#78590C] text-[12px] font-medium whitespace-nowrap">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Berlangsung</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-kemenag-green-tint text-kemenag-green-dark text-[12px] font-medium whitespace-nowrap">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Selesai</span>
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 align-top text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDetailTx(tx);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-white text-light-on-surface hover:bg-light-surface-container-low text-[12px] font-medium cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Detail</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Mobile Cards */}
      <section className="md:hidden flex flex-col gap-3">
        {loading ? (
          <div className="bg-white border border-light-outline-variant/60 rounded-xl p-6 text-center text-[13px] text-light-on-surface-variant">
            Memuat data riwayat penggunaan kendaraan...
          </div>
        ) : transactions.length === 0 ? (
          <div className="bg-white border border-light-outline-variant/60 rounded-xl p-6 text-center text-[13px] text-light-on-surface-variant">
            Tidak ada riwayat penggunaan kendaraan yang sesuai filter.
          </div>
        ) : (
          transactions.map((tx) => (
            <article
              key={tx.id}
              onClick={() => setDetailTx(tx)}
              className="bg-white border border-light-outline-variant/60 rounded-xl p-4 flex flex-col gap-3 cursor-pointer active:bg-light-surface/80"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="font-semibold text-[14px] text-light-on-surface truncate">
                    {tx.borrower}
                  </span>
                  <span className="font-mono text-[11px] text-light-on-surface-variant">
                    {tx.id} · {formatDateWib(tx.checkoutAt)}
                  </span>
                </div>
                {tx.status === 'berlangsung' ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-kemenag-gold-soft text-[#78590C] text-[11px] font-semibold shrink-0">
                    <Clock className="w-3 h-3" />
                    <span>Berlangsung</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-kemenag-green-tint text-kemenag-green-dark text-[11px] font-semibold shrink-0">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Selesai</span>
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-light-surface border border-light-outline-variant/40">
                <span className="text-[13px] font-medium text-light-on-surface truncate">
                  {tx.vehicleName}
                </span>
                <PlateBadge plate={tx.plate} />
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-[12px]">
                <div className="flex flex-col gap-0.5">
                  <span className="text-[11px] text-light-on-surface-variant">Waktu Keluar</span>
                  <span className="font-medium text-[#78590C] tabular-nums">
                    {formatTimeWib(tx.checkoutAt)}
                  </span>
                  <span className="text-light-on-surface truncate">{tx.checkoutOfficerName}</span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-[11px] text-light-on-surface-variant">Waktu Kembali</span>
                  <span className="font-medium text-kemenag-green-dark tabular-nums">
                    {tx.checkinAt ? formatTimeWib(tx.checkinAt) : 'Belum kembali'}
                  </span>
                  <span className="text-light-on-surface truncate">
                    {tx.checkinOfficerName || '-'}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-light-outline-variant/40 flex justify-end">
                <span className="inline-flex items-center gap-1 text-[12px] font-medium text-light-primary">
                  <Eye className="w-3.5 h-3.5" />
                  <span>Lihat Detail</span>
                </span>
              </div>
            </article>
          ))
        )}
      </section>

      {/* Modal Detail Transaksi (Read-Only) */}
      <Modal
        open={Boolean(detailTx)}
        onClose={() => setDetailTx(null)}
        title="Detail Transaksi Penggunaan"
        subtitle={detailTx ? `ID Transaksi: ${detailTx.id} · Mode Baca-Saja` : undefined}
        maxWidth="max-w-xl"
      >
        {detailTx && (
          <div className="flex flex-col gap-4">
            <div className="p-3.5 rounded-xl bg-light-surface border border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-kemenag-green-tint text-kemenag-green flex items-center justify-center shrink-0">
                  <Car className="w-5 h-5" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-headline text-[15px] font-bold text-light-on-surface truncate">
                    {detailTx.vehicleName}
                  </span>
                  <PlateBadge plate={detailTx.plate} />
                </div>
              </div>

              {detailTx.status === 'berlangsung' ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-kemenag-gold-soft text-[#78590C] text-[12px] font-semibold">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Sedang Berlangsung</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-kemenag-green-tint text-kemenag-green-dark text-[12px] font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Selesai</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
              <div className="p-3 rounded-xl border border-light-outline-variant/50 flex flex-col gap-1">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-light-on-surface-variant">
                  <User className="w-3.5 h-3.5" />
                  <span>Pegawai Peminjam</span>
                </span>
                <span className="font-semibold text-light-on-surface">{detailTx.borrower}</span>
                {detailTx.borrowerNip && (
                  <span className="font-mono text-[11px] text-light-on-surface-variant">
                    NIP: {detailTx.borrowerNip}
                  </span>
                )}
                {detailTx.borrowerBidang && (
                  <span className="text-[12px] text-light-on-surface-variant">
                    {detailTx.borrowerBidang}
                  </span>
                )}
              </div>

              <div className="p-3 rounded-xl border border-light-outline-variant/50 flex flex-col gap-1">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-light-on-surface-variant">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Pengajuan Terkait</span>
                </span>
                <span className="font-mono text-[12px] font-semibold text-light-on-surface">
                  {detailTx.loanRequestId || 'Tanpa nomor pengajuan'}
                </span>
                {detailTx.scheduleLabel && (
                  <span className="text-[12px] text-light-on-surface-variant">
                    {detailTx.scheduleLabel}
                  </span>
                )}
                {detailTx.destination && (
                  <span className="text-[12px] text-light-on-surface">
                    Tujuan: {detailTx.destination}
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
              <div className="p-3.5 rounded-xl bg-kemenag-gold-soft/35 border border-kemenag-gold/40 flex flex-col gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#78590C]">
                  <LogOut className="w-4 h-4" />
                  <span>Scan Keluar</span>
                </span>
                <span className="font-semibold text-light-on-surface tabular-nums">
                  {formatDateTimeWib(detailTx.checkoutAt)}
                </span>
                <div className="pt-1 border-t border-kemenag-gold/30 flex flex-col">
                  <span className="text-[11px] text-light-on-surface-variant">Satpam Pencatat</span>
                  <span className="text-[13px] font-medium text-light-on-surface">
                    {detailTx.checkoutOfficerName}
                  </span>
                  {detailTx.checkoutOfficerUsername && (
                    <span className="font-mono text-[11px] text-light-on-surface-variant">
                      @{detailTx.checkoutOfficerUsername}
                    </span>
                  )}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-kemenag-green-tint/45 border border-kemenag-green/25 flex flex-col gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-kemenag-green-dark">
                  <LogIn className="w-4 h-4" />
                  <span>Scan Kembali</span>
                </span>
                <span className="font-semibold text-light-on-surface tabular-nums">
                  {detailTx.checkinAt ? formatDateTimeWib(detailTx.checkinAt) : 'Belum kembali'}
                </span>
                <div className="pt-1 border-t border-kemenag-green/20 flex flex-col">
                  <span className="text-[11px] text-light-on-surface-variant">Satpam Pencatat</span>
                  <span className="text-[13px] font-medium text-light-on-surface">
                    {detailTx.checkinOfficerName || '-'}
                  </span>
                  {detailTx.checkinOfficerUsername && (
                    <span className="font-mono text-[11px] text-light-on-surface-variant">
                      @{detailTx.checkinOfficerUsername}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="px-3.5 py-2.5 rounded-lg bg-light-surface border border-light-outline-variant/60 flex items-start gap-2 text-[12px] text-light-on-surface-variant">
              <ShieldCheck className="w-4 h-4 text-kemenag-green shrink-0 mt-0.5" />
              <span>
                Catatan audit: seluruh stempel waktu dan identitas Satpam berasal langsung dari
                pemindaian QR Code di server dan tidak dapat disunting atau dihapus oleh pengguna
                mana pun.
              </span>
            </div>
          </div>
        )}
      </Modal>
    </AdminLayout>
  );
}
