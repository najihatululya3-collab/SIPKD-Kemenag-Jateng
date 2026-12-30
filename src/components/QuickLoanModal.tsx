import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useSipkd } from '../context/SipkdContext';
import { Modal } from './ui';

function toDateInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function QuickLoanModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { vehicles, employees, createLoanRequest } = useSipkd();
  const activeVehicles = vehicles.filter((v) => v.active !== false);
  const selectableVehicles = activeVehicles.filter((v) => v.status !== 'perawatan');
  const defaultVehicle =
    selectableVehicles.find((v) => v.status === 'tersedia') ?? selectableVehicles[0] ?? activeVehicles[0];

  const defaultDateStr = (() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return toDateInputValue(d);
  })();

  const [employeeId, setEmployeeId] = useState(employees[0]?.id ?? '');
  const [manualName, setManualName] = useState('');
  const [manualNip, setManualNip] = useState('');
  const [manualBidang, setManualBidang] = useState('Subbag Umum & BMN');
  const [vehicleId, setVehicleId] = useState(defaultVehicle?.id ?? '');
  const [destination, setDestination] = useState('');
  const [keperluan, setKeperluan] = useState('');
  const [startDate, setStartDate] = useState(defaultDateStr);
  const [startTime, setStartTime] = useState('08:00');
  const [endDate, setEndDate] = useState(defaultDateStr);
  const [endTime, setEndTime] = useState('16:00');
  const [needsDriver, setNeedsDriver] = useState(false);
  const [driverName, setDriverName] = useState('');
  const [autoApprove, setAutoApprove] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (!employeeId && employees[0]) setEmployeeId(employees[0].id);
    if (!vehicleId && defaultVehicle) setVehicleId(defaultVehicle.id);
    setError('');
  }, [open, employees, defaultVehicle, employeeId, vehicleId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((item) => item.id === employeeId) ?? employees[0];
    const borrowerName = emp ? emp.name : manualName.trim();
    const borrowerNip = emp ? emp.nip : manualNip.trim() || '198801012015031001';
    const borrowerBidang = emp ? emp.unit : manualBidang.trim() || 'Subbag Umum & BMN';
    const targetVehId = vehicleId || defaultVehicle?.id;
    if (!borrowerName || !targetVehId || destination.trim().length < 3) {
      setError('Mohon lengkapi nama peminjam, kendaraan, dan tujuan peminjaman.');
      return;
    }
    if (keperluan.trim().length < 5) {
      setError('Keperluan peminjaman wajib diisi minimal 5 karakter.');
      return;
    }
    const startObj = new Date(`${startDate}T${startTime}:00`);
    const endObj = new Date(`${endDate}T${endTime}:00`);
    if (Number.isNaN(startObj.getTime()) || Number.isNaN(endObj.getTime())) {
      setError('Tanggal dan waktu mulai maupun selesai tidak valid.');
      return;
    }
    if (endObj.getTime() <= startObj.getTime()) {
      setError('Tanggal & waktu pengembalian harus setelah tanggal & waktu mulai.');
      return;
    }

    setError('');
    setSubmitting(true);
    const res = await createLoanRequest({
      employeeName: borrowerName,
      nip: borrowerNip,
      bidang: borrowerBidang,
      vehicleId: targetVehId,
      destination: destination.trim(),
      keperluan: keperluan.trim(),
      startDatetime: startObj.toISOString(),
      endDatetime: endObj.toISOString(),
      needsDriver: needsDriver || Boolean(driverName.trim()),
      driverName: needsDriver ? driverName.trim() || undefined : undefined,
      autoApprove,
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || 'Gagal menyimpan peminjaman.');
      return;
    }

    setDestination('');
    setKeperluan('');
    setNeedsDriver(false);
    setDriverName('');
    setManualName('');
    setManualNip('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Catat Peminjaman Kendaraan"
      subtitle="Formulir online tanpa unggah surat — otomatis memeriksa bentrok jadwal & perawatan"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {employees.length > 0 ? (
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-light-on-surface">Pegawai Peminjam</span>
            <select
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="px-3 py-2.5 rounded-lg border border-light-outline-variant bg-white text-[14px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} — {emp.unit}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-[13px] font-medium text-light-on-surface">Nama Pegawai Peminjam</span>
              <input
                type="text"
                required
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="Nama lengkap peminjam"
                className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-light-on-surface">NIP (Opsional)</span>
              <input
                type="text"
                value={manualNip}
                onChange={(e) => setManualNip(e.target.value)}
                placeholder="1988xxxxxxxx"
                className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] font-mono focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-light-on-surface">Bidang / Unit</span>
              <input
                type="text"
                value={manualBidang}
                onChange={(e) => setManualBidang(e.target.value)}
                placeholder="Subbag Umum & BMN"
                className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              />
            </label>
          </div>
        )}

        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-light-on-surface">Kendaraan yang Dipilih</span>
          <select
            value={vehicleId || defaultVehicle?.id || ''}
            onChange={(e) => setVehicleId(e.target.value)}
            className="px-3 py-2.5 rounded-lg border border-light-outline-variant bg-white text-[14px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
          >
            {activeVehicles.map((veh) => (
              <option key={veh.id} value={veh.id} disabled={veh.status === 'perawatan'}>
                {veh.vehicleCode ? `[${veh.vehicleCode}] ` : ''}
                {veh.name} ({veh.plate}) —{' '}
                {veh.status === 'perawatan'
                  ? 'PERAWATAN'
                  : veh.status === 'dipinjam'
                  ? 'DI PINJAM'
                  : veh.isBookedToday
                  ? 'TERSEDIA (ADA BOOKING)'
                  : 'TERSEDIA'}
              </option>
            ))}
          </select>
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-light-on-surface">Tanggal Mulai</span>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => {
                const val = e.target.value;
                setStartDate(val);
                if (endDate && val > endDate) setEndDate(val);
              }}
              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] tabular-nums focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-light-on-surface">Waktu Mulai</span>
            <input
              type="time"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] tabular-nums focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-light-on-surface">Tanggal Selesai</span>
            <input
              type="date"
              required
              min={startDate}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] tabular-nums focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-light-on-surface">Waktu Selesai</span>
            <input
              type="time"
              required
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] tabular-nums focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </label>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-light-on-surface">Tujuan</span>
          <input
            type="text"
            required
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            placeholder="Contoh: Kankemenag Kab. Demak"
            className="px-3 py-2.5 rounded-lg border border-light-outline-variant bg-white text-[14px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-light-on-surface">Keperluan</span>
          <textarea
            rows={2}
            required
            minLength={5}
            value={keperluan}
            onChange={(e) => setKeperluan(e.target.value)}
            placeholder="Contoh: Rapat koordinasi dan monitoring program."
            className="px-3 py-2.5 rounded-lg border border-light-outline-variant bg-white text-[14px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
          />
        </label>

        <div className="flex flex-col gap-2.5 p-3 rounded-lg bg-light-surface border border-light-outline-variant/50">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={needsDriver}
              onChange={(e) => {
                const checked = e.target.checked;
                setNeedsDriver(checked);
                if (!checked) setDriverName('');
              }}
              className="w-4 h-4 rounded accent-kemenag-green cursor-pointer"
            />
            <span className="text-[13px] font-medium text-light-on-surface">
              Memerlukan sopir (opsional)
            </span>
          </label>
          {needsDriver && (
            <input
              type="text"
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
              placeholder="Nama sopir (opsional, dapat diisi nanti)"
              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          )}
        </div>

        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={autoApprove}
            onChange={(e) => setAutoApprove(e.target.checked)}
            className="w-4 h-4 rounded accent-kemenag-green cursor-pointer"
          />
          <span className="text-[13px] text-light-on-surface">
            Setujui langsung setelah disimpan
          </span>
        </label>

        {error && (
          <div className="p-3 rounded-lg bg-danger/10 border border-danger/30 text-[13px] text-danger">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-light-outline-variant text-[13px] font-medium text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-light-primary text-white text-[13px] font-medium hover:bg-kemenag-green-dark disabled:opacity-60 cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{autoApprove ? 'Simpan & Setujui' : 'Simpan Pengajuan'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
