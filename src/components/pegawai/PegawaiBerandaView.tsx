import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  CalendarPlus,
  Car,
  CheckCircle2,
  Clock,
  Filter,
  Loader2,
  Search,
  Settings2,
  Users,
  XCircle,
} from 'lucide-react';
import { useSipkd } from '../../context/SipkdContext';
import { PegawaiRoute, PegawaiVehicle } from '../../types';
import { PlateBadge, VehicleStatusLabel, VehicleThumb } from '../ui';

type CategoryFilter = 'semua' | 'tersedia' | 'mpv' | 'suv' | 'minibus';

export function PegawaiBerandaView({
  onSelectVehicleForBooking,
}: {
  onNavigate: (route: PegawaiRoute) => void;
  onSelectVehicleForBooking: (
    vehicle: PegawaiVehicle,
    dateRange?: { startDatetime: string; endDatetime: string }
  ) => void;
}) {
  const {
    pegawaiVehicles,
    pegawaiPolicy,
    checkPegawaiAvailability,
    showToast,
  } = useSipkd();

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('semua');
  const [filterStart, setFilterStart] = useState('');
  const [filterEnd, setFilterEnd] = useState('');
  const [checkingDate, setCheckingDate] = useState(false);
  const [dateAvailability, setDateAvailability] = useState<
    Record<string, { available: boolean; reason?: string }> | null
  >(null);
  const [dateFilterActiveLabel, setDateFilterActiveLabel] = useState<string | null>(null);

  const handleCheckDateRange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!filterStart || !filterEnd) {
      showToast('Isi tanggal mulai dan selesai terlebih dahulu.', 'info');
      return;
    }
    const startIso = new Date(filterStart).toISOString();
    const endIso = new Date(filterEnd).toISOString();
    if (new Date(endIso).getTime() <= new Date(startIso).getTime()) {
      showToast('Waktu selesai harus lebih lambat dari waktu mulai.', 'danger');
      return;
    }

    setCheckingDate(true);
    try {
      const res = await checkPegawaiAvailability({
        startDatetime: startIso,
        endDatetime: endIso,
      });
      setDateAvailability(res.availability || null);
      const fmt = new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
      setDateFilterActiveLabel(
        `${fmt.format(new Date(startIso))} – ${fmt.format(new Date(endIso))} WIB`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memeriksa ketersediaan.', 'danger');
    } finally {
      setCheckingDate(false);
    }
  };

  const handleResetDateFilter = () => {
    setFilterStart('');
    setFilterEnd('');
    setDateAvailability(null);
    setDateFilterActiveLabel(null);
  };

  const filteredVehicles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pegawaiVehicles.filter((v) => {
      if (category === 'tersedia') {
        if (dateAvailability) {
          if (!dateAvailability[v.id]?.available) return false;
        } else if (v.status !== 'tersedia') {
          return false;
        }
      } else if (category !== 'semua' && v.category !== category) {
        return false;
      }

      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        v.plate.toLowerCase().includes(q) ||
        v.transmission.toLowerCase().includes(q)
      );
    });
  }, [pegawaiVehicles, category, search, dateAvailability]);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="font-display text-[22px] sm:text-[24px] font-bold text-light-on-surface">
          Daftar &amp; Ketersediaan Kendaraan
        </h1>
        <p className="text-[13px] text-light-on-surface-variant mt-0.5">
          Periksa jadwal terpakai dan periode perawatan sebelum mengajukan peminjaman (minimal{' '}
          {pegawaiPolicy.minLeadDays || 7} hari kalender sebelumnya).
        </p>
      </div>

      {/* Filter & Cek Jadwal */}
      <section className="bg-white border border-light-outline-variant/60 rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama kendaraan atau plat nomor..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-light-outline-variant bg-light-surface/60 text-[13px] focus:bg-white focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {(
              [
                { id: 'semua', label: 'Semua' },
                { id: 'tersedia', label: 'Tersedia' },
                { id: 'mpv', label: 'MPV' },
                { id: 'suv', label: 'SUV' },
                { id: 'minibus', label: 'Minibus' },
              ] as Array<{ id: CategoryFilter; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`px-3.5 py-2 rounded-lg text-[12px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  category === tab.id
                    ? 'bg-kemenag-green text-white'
                    : 'bg-light-surface text-light-on-surface-variant hover:bg-kemenag-green-tint hover:text-kemenag-green-dark'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <form
          onSubmit={handleCheckDateRange}
          className="pt-3 border-t border-light-outline-variant/40 flex flex-col lg:flex-row lg:items-end gap-3"
        >
          <div className="flex items-center gap-2 text-[12px] font-semibold text-kemenag-green-dark lg:pb-2.5 shrink-0">
            <Filter className="w-4 h-4 text-kemenag-green" />
            <span>Cek Ketersediaan Jadwal:</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 flex-1">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-light-on-surface-variant">
                Tanggal &amp; Jam Mulai
              </span>
              <input
                type="datetime-local"
                value={filterStart}
                onChange={(e) => setFilterStart(e.target.value)}
                className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-light-on-surface-variant">
                Tanggal &amp; Jam Selesai
              </span>
              <input
                type="datetime-local"
                value={filterEnd}
                onChange={(e) => setFilterEnd(e.target.value)}
                className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              disabled={checkingDate}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-light-primary text-white text-[13px] font-medium hover:bg-kemenag-green-dark disabled:opacity-60 cursor-pointer"
            >
              {checkingDate ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CalendarClock className="w-4 h-4" />
              )}
              <span>Cek Unit</span>
            </button>
            {dateAvailability && (
              <button
                type="button"
                onClick={handleResetDateFilter}
                className="px-3 py-2 rounded-lg border border-light-outline-variant text-[13px] font-medium text-light-on-surface-variant hover:bg-light-surface cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </form>

        {dateFilterActiveLabel && (
          <div className="px-3 py-2 rounded-lg bg-kemenag-green-tint/70 text-kemenag-green-dark text-[12px]">
            Menampilkan ketersediaan untuk jadwal: <strong>{dateFilterActiveLabel}</strong>
          </div>
        )}
      </section>

      {/* Katalog Kendaraan */}
      <section aria-label="Daftar Kendaraan" className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-[17px] font-bold text-light-on-surface">
            Armada Tersedia ({filteredVehicles.length})
          </h2>
          <span className="text-[12px] text-light-on-surface-variant hidden sm:inline">
            Jam layanan: {pegawaiPolicy.serviceHours}
          </span>
        </div>

        {filteredVehicles.length === 0 ? (
          <div className="bg-white border border-light-outline-variant/60 rounded-2xl p-10 text-center flex flex-col items-center gap-2">
            <Car className="w-8 h-8 text-light-on-surface-variant/50" />
            <p className="text-[14px] font-semibold text-light-on-surface">
              Tidak ada kendaraan yang sesuai filter
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredVehicles.map((vehicle) => {
              const slotCheck = dateAvailability ? dateAvailability[vehicle.id] : null;
              const isMaintenance = vehicle.status === 'perawatan';
              const isUnavailableOnSelectedDate = Boolean(slotCheck && !slotCheck.available);

              return (
                <article
                  key={vehicle.id}
                  className="bg-white border border-light-outline-variant/60 rounded-2xl overflow-hidden flex flex-col shadow-[0_2px_10px_rgba(0,33,14,0.03)] hover:border-kemenag-green/45 transition-colors"
                >
                  <div className="relative h-44 bg-light-surface-container-low">
                    <VehicleThumb
                      src={vehicle.image}
                      alt={vehicle.name}
                      className="w-full h-full rounded-none"
                    />
                    <div className="absolute top-3 left-3">
                      <PlateBadge plate={vehicle.plate} />
                    </div>
                    <div className="absolute top-3 right-3">
                      <VehicleStatusLabel status={vehicle.status} />
                    </div>
                  </div>

                  <div className="p-4 flex-1 flex flex-col gap-3">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-headline text-[16px] font-bold text-light-on-surface leading-snug">
                          {vehicle.name}
                        </h3>
                        <span className="text-[12px] font-mono text-light-on-surface-variant shrink-0">
                          {vehicle.year}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-light-on-surface-variant">
                        <span className="inline-flex items-center gap-1">
                          <Settings2 className="w-3.5 h-3.5 text-kemenag-green" />
                          {vehicle.transmission}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-kemenag-green" />
                          {vehicle.seats} Kursi
                        </span>
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-light-primary">
                          {vehicle.category}
                        </span>
                      </div>
                    </div>

                    {slotCheck && (
                      <div
                        className={`px-3 py-2 rounded-lg text-[12px] font-medium flex items-center gap-2 ${
                          slotCheck.available
                            ? 'bg-success-tint text-kemenag-green-dark'
                            : 'bg-danger/10 text-danger'
                        }`}
                      >
                        {slotCheck.available ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                        ) : (
                          <XCircle className="w-4 h-4 shrink-0" />
                        )}
                        <span className="leading-snug">
                          {slotCheck.reason || (slotCheck.available ? 'Tersedia' : 'Tidak tersedia')}
                        </span>
                      </div>
                    )}

                    {vehicle.upcomingBookings.length > 0 && (
                      <div className="p-2.5 rounded-xl bg-light-surface border border-light-outline-variant/40 flex flex-col gap-1">
                        <span className="text-[11px] font-semibold text-light-on-surface-variant">
                          Jadwal &amp; Perawatan:
                        </span>
                        {vehicle.upcomingBookings.slice(0, 2).map((slot, idx) => (
                          <span
                            key={`${vehicle.id}-slot-${idx}`}
                            className={`text-[11px] flex items-center gap-1.5 ${
                              slot.type === 'maintenance'
                                ? 'text-warning font-medium'
                                : 'text-light-on-surface'
                            }`}
                          >
                            <Clock className="w-3 h-3 shrink-0" />
                            <span className="truncate">{slot.scheduleLabel}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="mt-auto pt-1">
                      <button
                        type="button"
                        disabled={isMaintenance || isUnavailableOnSelectedDate}
                        onClick={() =>
                          onSelectVehicleForBooking(
                            vehicle,
                            filterStart && filterEnd
                              ? { startDatetime: filterStart, endDatetime: filterEnd }
                              : undefined
                          )
                        }
                        className="w-full py-2.5 px-4 rounded-xl bg-light-primary text-white text-[13px] font-semibold hover:bg-kemenag-green-dark disabled:bg-light-surface-container disabled:text-light-on-surface-variant disabled:cursor-not-allowed transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <CalendarPlus className="w-4 h-4" />
                        <span>
                          {isMaintenance
                            ? 'Sedang Perawatan'
                            : isUnavailableOnSelectedDate
                            ? 'Tidak Tersedia'
                            : 'Ajukan Pinjam'}
                        </span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
