import React, { useMemo, useState } from 'react';
import { Car, Clock, Search, UserCheck } from 'lucide-react';
import { useSipkd } from '../../context/SipkdContext';
import { PlateBadge, VehicleStatusLabel } from '../ui';

function formatTimeId(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function SatpamDipinjamView({
  onScanKembali,
}: {
  onScanKembali: () => void;
}) {
  const { vehicles, requests, usageTransactions } = useSipkd();
  const [search, setSearch] = useState('');

  const items = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vehicles
      .filter((v) => v.status === 'dipinjam')
      .map((v) => {
        const tx = usageTransactions.find(
          (t) => t.vehicleId === v.id && t.status === 'berlangsung'
        );
        const req = tx?.loanRequestId
          ? requests.find((r) => r.id === tx.loanRequestId)
          : requests.find((r) => r.vehicleId === v.id && r.status === 'disetujui');
        return { vehicle: v, tx, req };
      })
      .filter(({ vehicle, tx, req }) => {
        if (!q) return true;
        return (
          vehicle.name.toLowerCase().includes(q) ||
          vehicle.plate.toLowerCase().includes(q) ||
          (tx?.borrower || '').toLowerCase().includes(q) ||
          (req?.destination || '').toLowerCase().includes(q)
        );
      });
  }, [vehicles, requests, usageTransactions, search]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[22px] sm:text-[24px] font-bold text-light-on-surface">
            Kendaraan Sedang Di Pinjam
          </h1>
          <p className="text-[13px] text-light-on-surface-variant mt-0.5">
            Daftar kendaraan yang telah scan keluar dan belum kembali ke pos gerbang.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari unit, plat, peminjam..."
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary/15"
          />
        </div>
      </div>

      {items.length === 0 ? (
        <section className="bg-white border border-light-outline-variant/60 rounded-2xl p-10 text-center flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-kemenag-green-tint text-kemenag-green flex items-center justify-center">
            <Car className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-headline text-[16px] font-bold text-light-on-surface">
              Semua Kendaraan Ada di Pool
            </h2>
            <p className="text-[13px] text-light-on-surface-variant mt-0.5">
              Tidak ada kendaraan berstatus Di Pinjam yang cocok dengan pencarian Anda.
            </p>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map(({ vehicle, tx, req }) => (
            <article
              key={vehicle.id}
              className="bg-white border border-light-outline-variant/60 rounded-2xl p-5 flex flex-col gap-4 shadow-[0_2px_10px_rgba(0,33,14,0.03)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-headline text-[16px] font-bold text-light-on-surface truncate">
                    {vehicle.name}
                  </h2>
                  <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                    <PlateBadge plate={vehicle.plate} />
                    <span className="font-mono text-[11px] text-light-on-surface-variant">
                      {vehicle.qrToken}
                    </span>
                  </div>
                </div>
                <VehicleStatusLabel status={vehicle.status} />
              </div>

              <div className="grid grid-cols-1 gap-2 p-3.5 rounded-xl bg-light-surface border border-light-outline-variant/40 text-[12px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-light-on-surface-variant">Peminjam</span>
                  <span className="font-semibold text-light-on-surface text-right">
                    {tx?.borrower || req?.employeeName || '-'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-light-on-surface-variant">Tujuan</span>
                  <span className="text-light-on-surface text-right">
                    {req?.destination || vehicle.note || '-'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-light-on-surface-variant">
                    <Clock className="w-3.5 h-3.5 text-kemenag-green" />
                    Waktu Keluar
                  </span>
                  <span className="font-mono text-light-on-surface tabular-nums text-right">
                    {tx ? `${formatTimeId(tx.checkoutAt)} WIB` : vehicle.lastScan}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-light-on-surface-variant">
                    <UserCheck className="w-3.5 h-3.5 text-kemenag-green" />
                    Petugas Scan Keluar
                  </span>
                  <span className="text-light-on-surface text-right">
                    {tx?.checkoutOfficerName || '-'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onScanKembali}
                className="w-full py-2.5 px-4 rounded-xl bg-kemenag-green text-white text-[13px] font-semibold hover:bg-kemenag-green-dark transition-colors cursor-pointer"
              >
                Scan Barcode Kembali
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
