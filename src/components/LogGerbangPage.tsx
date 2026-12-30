import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  LogIn,
  LogOut,
  QrCode,
  ScanLine,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { useSipkd } from '../context/SipkdContext';
import { AdminRoute, GateDirection, GateScanResponse } from '../types';
import { AdminLayout } from './AdminLayout';
import { Modal, PlateBadge } from './ui';

export function LogGerbangPage({ onNavigate }: { onNavigate: (route: AdminRoute) => void }) {
  const { gateLogs, vehicles, settings, simulateGateScan } = useSipkd();
  const [search, setSearch] = useState('');
  const [directionFilter, setDirectionFilter] = useState<'all' | GateDirection>('all');
  const [selectedId, setSelectedId] = useState<string>(gateLogs[0]?.id ?? '');

  // Localhost USB QR Scanner Simulator Modal state
  const [simOpen, setSimOpen] = useState(false);
  const [qrInput, setQrInput] = useState('');
  const [simSubmitting, setSimSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState<GateScanResponse | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (simOpen) {
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [simOpen]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return gateLogs.filter((log) => {
      const matchQ =
        !q ||
        log.plate.toLowerCase().includes(q) ||
        log.borrower.toLowerCase().includes(q) ||
        log.vehicleName.toLowerCase().includes(q) ||
        log.qrToken.toLowerCase().includes(q);
      const matchDir = directionFilter === 'all' || log.direction === directionFilter;
      return matchQ && matchDir;
    });
  }, [gateLogs, search, directionFilter]);

  const selected = filtered.find((l) => l.id === selectedId) ?? filtered[0] ?? gateLogs[0] ?? null;

  const triggerSimulate = async (tokenRaw: string) => {
    const token = tokenRaw.trim();
    if (!token || simSubmitting) return;
    setSimSubmitting(true);
    try {
      const result = await simulateGateScan({ qrToken: token });
      setLastResult(result);
      if (result.log?.id) {
        setSelectedId(result.log.id);
      }
    } catch (err) {
      setLastResult({
        status: 'REJECTED',
        title: 'Gagal Memproses Scan',
        message: err instanceof Error ? err.message : 'Terjadi kesalahan saat menghubungi server.',
      });
    } finally {
      setQrInput('');
      setSimSubmitting(false);
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  };

  const handleSimSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void triggerSimulate(qrInput);
  };

  const resultTone = lastResult
    ? lastResult.status === 'VALID_KELUAR' || lastResult.status === 'VALID_KEMBALI'
      ? {
          box: 'bg-[#065F46] text-white border-[#10B981]',
          badge: 'bg-white/20 text-white',
          Icon: CheckCircle2,
        }
      : lastResult.status === 'IGNORED_COOLDOWN'
      ? {
          box: 'bg-[#B45309] text-white border-[#F59E0B]',
          badge: 'bg-white/20 text-white',
          Icon: Clock,
        }
      : {
          box: 'bg-[#B91C1C] text-white border-[#EF4444]',
          badge: 'bg-white/20 text-white',
          Icon: ShieldAlert,
        }
    : null;

  return (
    <AdminLayout
      activeRoute="log-gerbang"
      onNavigate={onNavigate}
      breadcrumb="Riwayat Scan"
      headerTitle="Riwayat Scan Barcode Kendaraan"
      headerMeta="Mencatat waktu keluar/kembali dan akun Satpam pribadi. Scan gagal tidak mengubah status kendaraan."
      headerActions={
        <button
          type="button"
          onClick={() => {
            setLastResult(null);
            setQrInput('');
            setSimOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[10px] bg-light-primary text-white text-[13px] font-medium hover:bg-kemenag-green-dark shadow-sm transition-colors cursor-pointer whitespace-nowrap"
        >
          <ScanLine className="w-4 h-4" />
          <span>Uji Scan Barcode</span>
        </button>
      }
    >
      {/* Search & Filter Bar */}
      <section className="bg-white border border-light-outline-variant/60 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:flex-1 sm:min-w-60">
          <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari plat nomor, nama peminjam, atau token QR..."
            aria-label="Cari log gerbang"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] text-light-on-surface placeholder:text-light-on-surface-variant/70 focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter Arah Gerbang"
          value={directionFilter}
          onChange={(e) => setDirectionFilter(e.target.value as 'all' | GateDirection)}
          className="w-full sm:w-auto pl-3 pr-8 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none cursor-pointer"
        >
          <option value="all">Semua Aktivitas</option>
          <option value="keluar">Check-Out (Keluar)</option>
          <option value="masuk">Check-In (Kembali)</option>
          <option value="anomali">Anomali (Ditolak)</option>
        </select>
      </section>

      {/* Split Grid: Append-Only Table + Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-5 items-start">
        <section className="bg-white border border-light-outline-variant/60 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-light-surface-container-low/70 border-b border-light-outline-variant/60 text-[12px] font-medium text-light-on-surface-variant">
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">Waktu Scan</th>
                  <th scope="col" className="px-3 py-3 whitespace-nowrap">Kendaraan &amp; Plat</th>
                  <th scope="col" className="px-3 py-3 whitespace-nowrap">Peminjam / Keterangan</th>
                  <th scope="col" className="px-3 py-3 whitespace-nowrap">Status Scan</th>
                  <th scope="col" className="px-4 py-3 text-right whitespace-nowrap">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/40 text-[13px]">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-light-on-surface-variant">
                      Tidak ada catatan log gerbang yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filtered.map((log) => {
                    const active = selected?.id === log.id;
                    return (
                      <tr
                        key={log.id}
                        onClick={() => setSelectedId(log.id)}
                        className={`cursor-pointer transition-colors ${
                          active
                            ? 'bg-kemenag-green-tint/40'
                            : log.direction === 'anomali'
                            ? 'bg-danger/[0.03] hover:bg-danger/[0.06]'
                            : 'hover:bg-light-surface/60'
                        }`}
                      >
                        <td className="px-4 py-3.5 align-middle text-[12px] text-light-on-surface tabular-nums whitespace-nowrap">
                          {log.timeShort}
                        </td>
                        <td className="px-3 py-3.5 align-middle">
                          <div className="flex flex-col gap-1">
                            <span className="font-medium text-light-on-surface">
                              {log.vehicleName}
                            </span>
                            {log.plate !== '-' ? (
                              <PlateBadge plate={log.plate} />
                            ) : (
                              <span className="font-mono text-[11px] text-danger">
                                {log.qrToken}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3.5 align-middle text-light-on-surface">
                          {log.borrower}
                        </td>
                        <td className="px-3 py-3.5 align-middle">
                          {log.direction === 'keluar' ? (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-0.5 rounded-full bg-kemenag-gold-soft text-[#78590C] text-[12px] font-medium">
                              <LogOut className="w-3.5 h-3.5" />
                              <span>Keluar</span>
                            </span>
                          ) : log.direction === 'masuk' ? (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-0.5 rounded-full bg-kemenag-green-tint text-kemenag-green-dark text-[12px] font-medium">
                              <LogIn className="w-3.5 h-3.5" />
                              <span>Kembali</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-0.5 rounded-full bg-danger text-white text-[12px] font-medium">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              <span>Anomali Ditolak</span>
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 align-middle text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedId(log.id);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-white text-light-on-surface hover:bg-light-surface-container-low text-[12px] font-medium cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Preview</span>
                          </button>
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
          <div className="flex items-center gap-2 border-b border-light-outline-variant/50 pb-3">
            <QrCode className="w-[18px] h-[18px] text-light-primary" />
            <h2 className="font-headline text-[16px] font-semibold text-light-on-surface">
              Preview Detail Scan
            </h2>
          </div>

          {selected && (
            <>
              <div className="p-3.5 rounded-xl bg-light-surface border border-light-outline-variant/50 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-light-on-surface">
                    {selected.vehicleName}
                  </span>
                  {selected.plate !== '-' && <PlateBadge plate={selected.plate} />}
                </div>
                <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
                  Token QR: {selected.qrToken}
                </span>
              </div>

              <div className="flex flex-col gap-2.5 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-light-on-surface-variant">Waktu Scan</span>
                  <span className="text-light-on-surface tabular-nums text-right">
                    {selected.timeFull}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-light-on-surface-variant">Peminjam</span>
                  <span className="font-medium text-light-on-surface text-right">
                    {selected.borrower}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-light-on-surface-variant">Perangkat Pos</span>
                  <span className="text-light-on-surface text-right">{selected.scannerDevice}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-light-on-surface-variant">Petugas / Sumber</span>
                  <div className="text-right">
                    <div className="text-light-on-surface">{selected.officer}</div>
                    {selected.officerUsername && (
                      <div className="font-mono text-[11px] text-light-on-surface-variant">
                        @{selected.officerUsername}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-light-on-surface-variant">Odometer Tercatat</span>
                  <span className="font-mono text-[12px] text-light-on-surface tabular-nums">
                    {selected.odometer}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-light-on-surface-variant">Kondisi BBM</span>
                  <span className="font-medium text-light-primary">{selected.fuelLevel}</span>
                </div>
              </div>

              {selected.note && (
                <div
                  className={`p-3 rounded-lg text-[12px] leading-relaxed ${
                    selected.direction === 'anomali'
                      ? 'bg-danger/10 text-danger border border-danger/25'
                      : 'bg-light-surface text-light-on-surface-variant border border-light-outline-variant/50'
                  }`}
                >
                  {selected.note}
                </div>
              )}
            </>
          )}
        </aside>
      </div>

      {/* Modal Uji Scan Barcode */}
      <Modal
        open={simOpen}
        onClose={() => setSimOpen(false)}
        title="Uji Scan Barcode"
        subtitle={`Simulasi pemindaian barcode kendaraan · Jeda anti double-scan: ${settings.scanCooldownMinutes} menit`}
        maxWidth="max-w-lg"
      >
        <div className="flex flex-col gap-4">
          <form onSubmit={handleSimSubmit} className="flex flex-col gap-2">
            <label htmlFor="sim-qr-input" className="text-[13px] font-medium text-light-on-surface">
              Pindai atau Ketik Kode Barcode lalu Tekan Enter
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <ScanLine className="w-4 h-4 text-light-primary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="sim-qr-input"
                  ref={inputRef}
                  type="text"
                  autoFocus
                  autoComplete="off"
                  value={qrInput}
                  disabled={simSubmitting}
                  onChange={(e) => setQrInput(e.target.value)}
                  placeholder="Contoh: KMG-6E2A9B17"
                  className="w-full pl-10 pr-3 py-3 rounded-xl border-2 border-light-primary bg-white font-mono text-[15px] font-semibold uppercase tracking-wide text-light-on-surface focus:outline-none focus:ring-4 focus:ring-light-primary/20"
                />
              </div>
              <button
                type="submit"
                disabled={simSubmitting || !qrInput.trim()}
                className="px-4 py-3 rounded-xl bg-light-primary text-white text-[13px] font-semibold hover:bg-kemenag-green-dark disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {simSubmitting ? 'Memproses...' : 'Scan'}
              </button>
            </div>
          </form>

          {/* Kartu Respon Visual Instan Kontras Tinggi */}
          {lastResult && resultTone && (
            <div
              role="status"
              aria-live="assertive"
              className={`p-4 rounded-2xl border-2 shadow-md flex items-start gap-3.5 ${resultTone.box}`}
            >
              <resultTone.Icon className="w-7 h-7 shrink-0 mt-0.5" />
              <div className="flex flex-col gap-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-headline text-[16px] font-bold">{lastResult.title}</span>
                  <span
                    className={`px-2 py-0.5 rounded font-mono text-[11px] font-semibold ${resultTone.badge}`}
                  >
                    {lastResult.status}
                  </span>
                </div>
                <p className="text-[13px] leading-relaxed text-white/95">{lastResult.message}</p>
              </div>
            </div>
          )}

          {/* Tombol Uji Cepat Barcode dari Armada Aktif */}
          <div className="p-3.5 rounded-xl bg-light-surface border border-light-outline-variant/60 flex flex-col gap-2">
            <span className="text-[12px] font-semibold text-light-on-surface">
              Uji Cepat QR Armada Aktif (Klik untuk Langsung Scan):
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {vehicles.slice(0, 3).map((v) => {
                const isMaintenance = v.status === 'perawatan';
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => void triggerSimulate(v.qrToken)}
                    className={`px-3 py-2 rounded-lg bg-white border border-light-outline-variant text-left cursor-pointer ${
                      isMaintenance ? 'hover:border-danger' : 'hover:border-light-primary'
                    }`}
                  >
                    <div
                      className={`font-mono text-[12px] font-bold ${
                        isMaintenance ? 'text-danger' : 'text-kemenag-green'
                      }`}
                    >
                      {v.qrToken}
                    </div>
                    <div className="text-[11px] text-light-on-surface-variant truncate">
                      {v.plate} · {v.name} (
                      {v.status === 'dipinjam'
                        ? 'Di Pinjam'
                        : isMaintenance
                        ? 'Perawatan'
                        : v.isBookedToday
                        ? 'Booking Hari Ini'
                        : 'Tersedia'}
                      )
                    </div>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => void triggerSimulate('QR-TIDAK-TERDAFTAR')}
                className="px-3 py-2 rounded-lg bg-white border border-light-outline-variant hover:border-danger text-left cursor-pointer"
              >
                <div className="font-mono text-[12px] font-bold text-danger">
                  QR-TIDAK-TERDAFTAR
                </div>
                <div className="text-[11px] text-light-on-surface-variant">
                  Barcode Asing · Tidak Terdaftar (Ditolak)
                </div>
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </AdminLayout>
  );
}
