import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Info,
  Loader2,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { useSipkd } from '../../context/SipkdContext';
import { PegawaiRoute } from '../../types';

const WIB_DATE_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const WIB_TIME_FMT = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function toDateInputValue(date: Date): string {
  return WIB_DATE_FMT.format(date);
}

function toTimeInputValue(date: Date): string {
  return WIB_TIME_FMT.format(date).replace('.', ':');
}

function getWibDatePlusDays(days: number): string {
  const todayWib = WIB_DATE_FMT.format(new Date());
  const d = new Date(`${todayWib}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + Math.max(0, Math.round(days)));
  return d.toISOString().slice(0, 10);
}

function combineDateAndTime(dateStr: string, timeStr: string): Date | null {
  if (!dateStr || !timeStr) return null;
  // Interpret form input strictly in WIB (+07:00) so client & server H-7 rules always match
  const combined = new Date(`${dateStr}T${timeStr}:00+07:00`);
  if (Number.isNaN(combined.getTime())) return null;
  return combined;
}

export function PegawaiAjukanView({
  preselectedVehicleId,
  preselectedDates,
  onSuccessNavigate,
}: {
  preselectedVehicleId?: string | null;
  preselectedDates?: { startDatetime: string; endDatetime: string } | null;
  onSuccessNavigate: (route: PegawaiRoute) => void;
}) {
  const {
    pegawaiVehicles,
    pegawaiPolicy,
    checkPegawaiAvailability,
    submitPegawaiRequest,
  } = useSipkd();

  const minLeadDays = pegawaiPolicy.minLeadDays || 7;

  const selectableVehicles = useMemo(
    () => pegawaiVehicles.filter((v) => v.status !== 'perawatan'),
    [pegawaiVehicles]
  );

  const minDateInputValue = useMemo(() => getWibDatePlusDays(minLeadDays), [minLeadDays]);

  const [vehicleId, setVehicleId] = useState<string>(
    preselectedVehicleId || selectableVehicles[0]?.id || ''
  );
  const [startDate, setStartDate] = useState<string>(() => {
    if (preselectedDates?.startDatetime) {
      const d = new Date(preselectedDates.startDatetime);
      if (!Number.isNaN(d.getTime())) return toDateInputValue(d);
    }
    return minDateInputValue;
  });
  const [startTime, setStartTime] = useState<string>(() => {
    if (preselectedDates?.startDatetime) {
      const d = new Date(preselectedDates.startDatetime);
      if (!Number.isNaN(d.getTime())) return toTimeInputValue(d);
    }
    return '08:00';
  });
  const [endDate, setEndDate] = useState<string>(() => {
    if (preselectedDates?.endDatetime) {
      const d = new Date(preselectedDates.endDatetime);
      if (!Number.isNaN(d.getTime())) return toDateInputValue(d);
    }
    return minDateInputValue;
  });
  const [endTime, setEndTime] = useState<string>(() => {
    if (preselectedDates?.endDatetime) {
      const d = new Date(preselectedDates.endDatetime);
      if (!Number.isNaN(d.getTime())) return toTimeInputValue(d);
    }
    return '16:00';
  });
  const [destination, setDestination] = useState('');
  const [keperluan, setKeperluan] = useState('');
  const [needsDriver, setNeedsDriver] = useState(false);

  const [checking, setChecking] = useState(false);
  const [availabilityState, setAvailabilityState] = useState<{
    checked: boolean;
    available: boolean;
    message: string;
  }>({ checked: false, available: true, message: '' });

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (preselectedVehicleId) {
      setVehicleId(preselectedVehicleId);
    } else if (!vehicleId && selectableVehicles[0]) {
      setVehicleId(selectableVehicles[0].id);
    }
  }, [preselectedVehicleId, selectableVehicles, vehicleId]);

  useEffect(() => {
    if (preselectedDates?.startDatetime) {
      const d = new Date(preselectedDates.startDatetime);
      if (!Number.isNaN(d.getTime())) {
        setStartDate(toDateInputValue(d));
        setStartTime(toTimeInputValue(d));
      }
    }
    if (preselectedDates?.endDatetime) {
      const d = new Date(preselectedDates.endDatetime);
      if (!Number.isNaN(d.getTime())) {
        setEndDate(toDateInputValue(d));
        setEndTime(toTimeInputValue(d));
      }
    }
  }, [preselectedDates]);

  useEffect(() => {
    const startObj = combineDateAndTime(startDate, startTime);
    const endObj = combineDateAndTime(endDate, endTime);
    if (!vehicleId || !startObj || !endObj) {
      setAvailabilityState({ checked: false, available: true, message: '' });
      return;
    }

    if (endObj.getTime() <= startObj.getTime()) {
      setAvailabilityState({
        checked: true,
        available: false,
        message: 'Tanggal & waktu pengembalian harus setelah tanggal & waktu mulai peminjaman.',
      });
      return;
    }

    let cancelled = false;
    setChecking(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await checkPegawaiAvailability({
          vehicleId,
          startDatetime: startObj.toISOString(),
          endDatetime: endObj.toISOString(),
        });
        if (cancelled) return;
        setAvailabilityState({
          checked: true,
          available: Boolean(res.available),
          message:
            res.reason ||
            (res.available
              ? 'Kendaraan tersedia untuk jadwal yang dipilih.'
              : 'Kendaraan tidak tersedia pada rentang jadwal ini.'),
        });
      } catch (err) {
        if (cancelled) return;
        setAvailabilityState({
          checked: true,
          available: false,
          message: err instanceof Error ? err.message : 'Gagal memeriksa ketersediaan.',
        });
      } finally {
        if (!cancelled) setChecking(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [vehicleId, startDate, startTime, endDate, endTime, checkPegawaiAvailability]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const startObj = combineDateAndTime(startDate, startTime);
    const endObj = combineDateAndTime(endDate, endTime);
    if (!vehicleId || !startObj || !endObj) {
      setFormError('Pilih kendaraan serta lengkapi tanggal dan waktu mulai maupun selesai.');
      return;
    }
    const chosenVehicle = pegawaiVehicles.find((v) => v.id === vehicleId);
    if (chosenVehicle?.status === 'perawatan') {
      setFormError('Kendaraan yang sedang dalam masa perawatan tidak dapat dipilih.');
      return;
    }
    if (endObj.getTime() <= startObj.getTime()) {
      setFormError('Tanggal & waktu pengembalian harus setelah tanggal & waktu mulai peminjaman.');
      return;
    }
    if (destination.trim().length < 3) {
      setFormError('Tujuan peminjaman wajib diisi minimal 3 karakter.');
      return;
    }
    if (keperluan.trim().length < 5) {
      setFormError('Keperluan peminjaman wajib diisi minimal 5 karakter.');
      return;
    }
    if (availabilityState.checked && !availabilityState.available) {
      setFormError(availabilityState.message || 'Jadwal tidak tersedia.');
      return;
    }

    setSubmitting(true);
    const res = await submitPegawaiRequest({
      vehicleId,
      startDatetime: startObj.toISOString(),
      endDatetime: endObj.toISOString(),
      destination: destination.trim(),
      keperluan: keperluan.trim(),
      needsDriver,
    });
    setSubmitting(false);

    if (res.ok) {
      onSuccessNavigate('riwayat');
    } else if (res.error) {
      setFormError(res.error);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="font-display text-[22px] sm:text-[24px] font-bold text-light-on-surface">
          Ajukan Peminjaman Kendaraan
        </h1>
        <p className="text-[13px] text-light-on-surface-variant mt-0.5">
          Cukup isi formulir online di bawah ini — tanpa unggah surat maupun tanda tangan digital.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-5 items-start">
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-light-outline-variant/60 rounded-2xl p-5 sm:p-6 flex flex-col gap-4 shadow-[0_2px_10px_rgba(0,33,14,0.03)]"
        >
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-light-on-surface">
              Kendaraan yang Dipilih <span className="text-danger">*</span>
            </span>
            <select
              required
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-light-outline-variant bg-white text-[14px] text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            >
              {pegawaiVehicles.map((v) => (
                <option key={v.id} value={v.id} disabled={v.status === 'perawatan'}>
                  {v.name} ({v.plate}) · {v.transmission} · {v.seats} Kursi
                  {v.status === 'perawatan' ? ' [Sedang Perawatan]' : ''}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-light-on-surface">
                Tanggal Mulai Peminjaman <span className="text-danger">*</span>
              </span>
              <input
                type="date"
                required
                min={minDateInputValue}
                value={startDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setStartDate(val);
                  if (endDate && val > endDate) setEndDate(val);
                }}
                className="px-3.5 py-2.5 rounded-xl border border-light-outline-variant bg-white text-[13px] tabular-nums focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-light-on-surface">
                Waktu Mulai Peminjaman <span className="text-danger">*</span>
              </span>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl border border-light-outline-variant bg-white text-[13px] tabular-nums focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-light-on-surface">
                Tanggal Selesai Peminjaman <span className="text-danger">*</span>
              </span>
              <input
                type="date"
                required
                min={startDate || minDateInputValue}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl border border-light-outline-variant bg-white text-[13px] tabular-nums focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-light-on-surface">
                Waktu Selesai Peminjaman <span className="text-danger">*</span>
              </span>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl border border-light-outline-variant bg-white text-[13px] tabular-nums focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              />
            </label>
          </div>

          {checking ? (
            <div className="px-3.5 py-2.5 rounded-xl bg-light-surface text-[12px] text-light-on-surface-variant flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-light-primary" />
              <span>Memeriksa ketersediaan jadwal &amp; perawatan...</span>
            </div>
          ) : availabilityState.checked ? (
            <div
              className={`px-3.5 py-2.5 rounded-xl text-[13px] font-medium flex items-center gap-2 border ${
                availabilityState.available
                  ? 'bg-success-tint border-success/30 text-kemenag-green-dark'
                  : 'bg-danger/10 border-danger/30 text-danger'
              }`}
            >
              {availabilityState.available ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{availabilityState.message}</span>
            </div>
          ) : null}

          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-light-on-surface">
              Tujuan <span className="text-danger">*</span>
            </span>
            <input
              type="text"
              required
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="Contoh: Kankemenag Kab. Magelang"
              className="px-3.5 py-2.5 rounded-xl border border-light-outline-variant bg-white text-[14px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-light-on-surface">
              Keperluan <span className="text-danger">*</span>
            </span>
            <textarea
              required
              minLength={5}
              rows={3}
              value={keperluan}
              onChange={(e) => setKeperluan(e.target.value)}
              placeholder="Jelaskan keperluan perjalanan dinas secara ringkas..."
              className="px-3.5 py-2.5 rounded-xl border border-light-outline-variant bg-white text-[14px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </label>

          <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-light-surface border border-light-outline-variant/60 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={needsDriver}
              onChange={(e) => setNeedsDriver(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded accent-kemenag-green cursor-pointer"
            />
            <span className="flex flex-col">
              <span className="text-[13px] font-semibold text-light-on-surface">
                Memerlukan Sopir (Opsional)
              </span>
              <span className="text-[12px] text-light-on-surface-variant">
                Biarkan tidak dicentang bila kendaraan dikemudikan sendiri oleh peminjam.
              </span>
            </span>
          </label>

          {formError && (
            <div className="p-3 rounded-xl bg-danger/10 border border-danger/25 text-[13px] text-danger flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <div className="pt-1 flex flex-col sm:flex-row sm:justify-end gap-2.5">
            <button
              type="button"
              onClick={() => onSuccessNavigate('kendaraan')}
              className="px-4 py-2.5 rounded-xl border border-light-outline-variant text-[13px] font-semibold text-light-on-surface hover:bg-light-surface cursor-pointer"
            >
              Kembali ke Daftar Kendaraan
            </button>
            <button
              type="submit"
              disabled={
                submitting ||
                checking ||
                (availabilityState.checked && !availabilityState.available)
              }
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-light-primary text-white text-[14px] font-semibold hover:bg-kemenag-green-dark disabled:opacity-55 cursor-pointer shadow-xs"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>{submitting ? 'Mengirim...' : 'Kirim Pengajuan'}</span>
            </button>
          </div>
        </form>

        <aside className="bg-white border border-light-outline-variant/60 rounded-2xl p-5 flex flex-col gap-4 lg:sticky lg:top-20">
          <div className="flex items-center gap-2 text-kemenag-green-dark">
            <ShieldCheck className="w-5 h-5 text-kemenag-green" />
            <h2 className="font-headline text-[15px] font-bold">Ketentuan Peminjaman</h2>
          </div>

          <ul className="flex flex-col gap-2.5 text-[13px] text-light-on-surface-variant">
            <li className="flex items-start gap-2">
              <CalendarClock className="w-4 h-4 text-kemenag-green shrink-0 mt-0.5" />
              <span>
                Pengajuan minimal <strong>{minLeadDays} hari kalender</strong> sebelum tanggal mulai.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Info className="w-4 h-4 text-kemenag-green shrink-0 mt-0.5" />
              <span>Jadwal tidak boleh bertabrakan dengan peminjaman lain.</span>
            </li>
            <li className="flex items-start gap-2">
              <Info className="w-4 h-4 text-kemenag-green shrink-0 mt-0.5" />
              <span>Kendaraan dalam periode perawatan tidak dapat dipesan.</span>
            </li>
          </ul>

          <div className="p-3.5 rounded-xl bg-kemenag-green-tint/45 border border-kemenag-green/20 text-[12px] text-kemenag-green-dark leading-relaxed">
            Status pengajuan: <strong>Menunggu Persetujuan</strong> → <strong>Disetujui</strong>{' '}
            atau <strong>Ditolak</strong> → <strong>Selesai</strong> setelah scan kembali oleh
            Satpam.
          </div>
        </aside>
      </div>
    </div>
  );
}
