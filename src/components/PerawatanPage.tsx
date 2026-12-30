import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  Pencil,
  Plus,
  Search,
  Wrench,
} from 'lucide-react';
import { useSipkd } from '../context/SipkdContext';
import {
  AdminRoute,
  MaintenanceConflict,
  MaintenanceRecord,
  MaintenanceStatus,
} from '../types';
import { AdminLayout } from './AdminLayout';
import { MaintenanceStatusLabel, Modal, PlateBadge } from './ui';

type FilterTab = 'semua' | MaintenanceStatus;

function formatDateId(iso: string | null | undefined): string {
  if (!iso) return '-';
  const date = new Date(iso.length === 10 ? `${iso}T00:00:00+07:00` : iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(date);
}

function formatDateTimeWib(iso: string | null | undefined): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  })
    .format(date)
    .replace('.', ':')} WIB`;
}

function defaultDateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function PerawatanPage({ onNavigate }: { onNavigate: (r: AdminRoute) => void }) {
  const {
    vehicles,
    maintenanceRecords,
    addMaintenance,
    updateMaintenance,
    updateMaintenanceStatus,
  } = useSipkd();

  const [tab, setTab] = useState<FilterTab>('semua');
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<MaintenanceRecord | null>(null);
  const [detailRecord, setDetailRecord] = useState<MaintenanceRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [vehicleId, setVehicleId] = useState(vehicles[0]?.id || '');
  const [jenis, setJenis] = useState('');
  const [bengkel, setBengkel] = useState('');
  const [startDate, setStartDate] = useState(() => defaultDateOffset(0));
  const [endDate, setEndDate] = useState(() => defaultDateOffset(2));
  const [biayaEstimasi, setBiayaEstimasi] = useState('');
  const [status, setStatus] = useState<MaintenanceStatus>('berlangsung');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState('');
  const [conflictWarning, setConflictWarning] = useState<{
    message: string;
    conflicts: MaintenanceConflict[];
  } | null>(null);

  const counts = useMemo(() => {
    const berlangsung = maintenanceRecords.filter((m) => m.status === 'berlangsung').length;
    const terjadwal = maintenanceRecords.filter((m) => m.status === 'terjadwal').length;
    const selesai = maintenanceRecords.filter((m) => m.status === 'selesai').length;
    return { semua: maintenanceRecords.length, berlangsung, terjadwal, selesai };
  }, [maintenanceRecords]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return maintenanceRecords.filter((m) => {
      if (tab !== 'semua' && m.status !== tab) return false;
      if (!q) return true;
      return (
        m.id.toLowerCase().includes(q) ||
        m.vehicleName.toLowerCase().includes(q) ||
        m.plate.toLowerCase().includes(q) ||
        m.jenis.toLowerCase().includes(q) ||
        m.bengkel.toLowerCase().includes(q) ||
        (m.createdByName || '').toLowerCase().includes(q)
      );
    });
  }, [maintenanceRecords, search, tab]);

  const handleOpenAdd = () => {
    const firstSelectable = vehicles.find((v) => v.status !== 'dipinjam') || vehicles[0];
    setEditingRecord(null);
    setVehicleId(firstSelectable?.id || '');
    setJenis('');
    setBengkel('');
    setStartDate(defaultDateOffset(0));
    setEndDate(defaultDateOffset(2));
    setBiayaEstimasi('');
    setStatus('berlangsung');
    setNote('');
    setFormError('');
    setConflictWarning(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (record: MaintenanceRecord) => {
    setEditingRecord(record);
    setVehicleId(record.vehicleId);
    setJenis(record.jenis);
    setBengkel(record.bengkel === '-' ? '' : record.bengkel);
    setStartDate(record.startDate);
    setEndDate(record.endDate);
    setBiayaEstimasi(record.biayaEstimasi || '');
    setStatus(record.status);
    setNote(record.note || '');
    setFormError('');
    setConflictWarning(null);
    setFormOpen(true);
  };

  const submitForm = async (forceProceed: boolean) => {
    setFormError('');
    if (!jenis.trim() || !startDate || !endDate) {
      setFormError('Jenis perawatan, tanggal mulai, dan perkiraan tanggal selesai wajib diisi.');
      return;
    }
    if (!editingRecord && !vehicleId) {
      setFormError('Pilih kendaraan terlebih dahulu.');
      return;
    }
    if (endDate < startDate) {
      setFormError('Perkiraan tanggal selesai harus sama dengan atau setelah tanggal mulai.');
      return;
    }

    setSubmitting(true);
    const res = editingRecord
      ? await updateMaintenance(editingRecord.id, {
          jenis: jenis.trim(),
          bengkel: bengkel.trim() || '-',
          startDate,
          endDate,
          biayaEstimasi: biayaEstimasi.trim() || undefined,
          status,
          note: note.trim() || undefined,
          forceProceed,
        })
      : await addMaintenance({
          vehicleId,
          jenis: jenis.trim(),
          bengkel: bengkel.trim() || '-',
          startDate,
          endDate,
          biayaEstimasi: biayaEstimasi.trim() || undefined,
          status,
          note: note.trim() || undefined,
          forceProceed,
        });
    setSubmitting(false);

    if (res.ok) {
      setConflictWarning(null);
      setFormOpen(false);
    } else if (res.requiresConfirmation && res.conflicts) {
      setConflictWarning({
        message:
          res.error ||
          'Terdapat jadwal peminjaman disetujui yang bertabrakan dengan rentang perawatan ini.',
        conflicts: res.conflicts,
      });
    } else if (res.error) {
      setConflictWarning(null);
      setFormError(res.error);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitForm(false);
  };

  const handleTransition = async (id: string, nextStatus: MaintenanceStatus) => {
    setUpdatingId(id);
    await updateMaintenanceStatus(id, nextStatus);
    setUpdatingId(null);
  };

  const selectedVehicle = vehicles.find((v) => v.id === vehicleId);

  const tabs: Array<{ id: FilterTab; label: string; count: number }> = [
    { id: 'semua', label: 'Semua', count: counts.semua },
    { id: 'berlangsung', label: 'Berlangsung', count: counts.berlangsung },
    { id: 'terjadwal', label: 'Terjadwal', count: counts.terjadwal },
    { id: 'selesai', label: 'Selesai', count: counts.selesai },
  ];

  return (
    <AdminLayout
      activeRoute="perawatan"
      onNavigate={onNavigate}
      headerTitle="Perawatan Kendaraan"
      headerMeta="Kelola catatan servis, blokir otomatis peminjaman, dan riwayat perawatan permanen di database"
      breadcrumb="Perawatan Kendaraan"
      headerActions={
        <button
          type="button"
          onClick={handleOpenAdd}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-light-primary text-white text-[13px] font-semibold hover:bg-kemenag-green-dark transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Catat Perawatan</span>
        </button>
      }
    >
      {/* KPI Ringkasan Perawatan */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-light-outline-variant/60 rounded-xl p-5 flex items-center justify-between shadow-[0_2px_10px_rgba(0,33,14,0.03)]">
          <div>
            <div className="text-[12px] font-medium text-light-on-surface-variant">
              Sedang Berlangsung
            </div>
            <div className="font-display text-[28px] font-bold text-warning mt-1 tabular-nums">
              {counts.berlangsung}
            </div>
            <div className="text-[11px] text-light-on-surface-variant mt-0.5">
              Diblokir dari pengajuan &amp; scan keluar
            </div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-warning/15 text-warning flex items-center justify-center shrink-0">
            <Wrench className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-light-outline-variant/60 rounded-xl p-5 flex items-center justify-between shadow-[0_2px_10px_rgba(0,33,14,0.03)]">
          <div>
            <div className="text-[12px] font-medium text-light-on-surface-variant">
              Jadwal Terjadwal
            </div>
            <div className="font-display text-[28px] font-bold text-light-primary mt-1 tabular-nums">
              {counts.terjadwal}
            </div>
            <div className="text-[11px] text-light-on-surface-variant mt-0.5">
              Menunggu tanggal masuk bengkel
            </div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-kemenag-green-tint text-kemenag-green-dark flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-light-outline-variant/60 rounded-xl p-5 flex items-center justify-between shadow-[0_2px_10px_rgba(0,33,14,0.03)]">
          <div>
            <div className="text-[12px] font-medium text-light-on-surface-variant">
              Riwayat Selesai
            </div>
            <div className="font-display text-[28px] font-bold text-kemenag-green-dark mt-1 tabular-nums">
              {counts.selesai}
            </div>
            <div className="text-[11px] text-light-on-surface-variant mt-0.5">
              Tersimpan permanen untuk audit
            </div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-kemenag-green-tint text-kemenag-green flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
      </section>

      {/* Toolbar Filter & Pencarian */}
      <section className="bg-white border border-light-outline-variant/60 rounded-xl overflow-hidden shadow-[0_2px_10px_rgba(0,33,14,0.03)]">
        <div className="p-4 border-b border-light-outline-variant/50 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
            {tabs.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-kemenag-green text-white'
                      : 'bg-light-surface text-light-on-surface-variant hover:bg-kemenag-green-tint hover:text-kemenag-green-dark'
                  }`}
                >
                  <span>{item.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[11px] tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-white text-light-on-surface-variant'
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari ID, kendaraan, plat, bengkel..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface text-[13px] focus:bg-white focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary/15"
            />
          </div>
        </div>

        {/* Tabel Desktop & Tablet */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[920px]">
            <thead>
              <tr className="border-b border-light-outline-variant/50 bg-light-surface/70 text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant">
                <th className="py-3 px-4">ID &amp; Kendaraan</th>
                <th className="py-3 px-4">Jenis Perawatan</th>
                <th className="py-3 px-4">Periode</th>
                <th className="py-3 px-4">Biaya</th>
                <th className="py-3 px-4">Dicatat Oleh</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant/40 text-[13px]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 px-4 text-center text-light-on-surface-variant">
                    Tidak ada catatan perawatan yang sesuai filter.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-light-surface/60 transition-colors">
                    <td className="py-3.5 px-4 align-top">
                      <div className="font-mono text-[11px] font-semibold text-kemenag-green">
                        {item.id}
                      </div>
                      <div className="font-semibold text-light-on-surface mt-0.5">
                        {item.vehicleName}
                      </div>
                      <div className="mt-1">
                        <PlateBadge plate={item.plate} />
                      </div>
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <div className="font-medium text-light-on-surface">{item.jenis}</div>
                      <div className="text-[11px] text-light-on-surface-variant mt-0.5">
                        Bengkel: {item.bengkel || '-'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <div className="inline-flex items-center gap-1.5 text-[12px] text-light-on-surface tabular-nums whitespace-nowrap">
                        <Calendar className="w-3.5 h-3.5 text-kemenag-green shrink-0" />
                        <span>
                          {formatDateId(item.startDate)} – {formatDateId(item.endDate)}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 align-top font-mono text-[12px] text-light-on-surface tabular-nums whitespace-nowrap">
                      {item.biayaEstimasi || '-'}
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <div className="text-[12px] font-medium text-light-on-surface">
                        {item.createdByName || '-'}
                      </div>
                      {item.createdByUsername && (
                        <div className="font-mono text-[11px] text-light-on-surface-variant">
                          @{item.createdByUsername}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <MaintenanceStatusLabel status={item.status} />
                    </td>
                    <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailRecord(item)}
                          title="Lihat Detail"
                          className="p-1.5 rounded-lg border border-light-outline-variant text-light-on-surface hover:bg-light-surface cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(item)}
                          title="Edit Catatan Perawatan"
                          className="p-1.5 rounded-lg border border-light-outline-variant text-light-on-surface hover:bg-light-surface cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {item.status === 'terjadwal' && (
                          <button
                            type="button"
                            disabled={updatingId === item.id}
                            onClick={() => void handleTransition(item.id, 'berlangsung')}
                            className="px-2.5 py-1.5 rounded-lg bg-warning/15 text-warning hover:bg-warning hover:text-white text-[12px] font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            Mulai
                          </button>
                        )}
                        {item.status === 'berlangsung' && (
                          <button
                            type="button"
                            disabled={updatingId === item.id}
                            onClick={() => void handleTransition(item.id, 'selesai')}
                            className="px-2.5 py-1.5 rounded-lg bg-kemenag-green-tint text-kemenag-green-dark hover:bg-kemenag-green hover:text-white text-[12px] font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            Akhiri
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal Tambah / Edit Perawatan */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingRecord ? `Edit Perawatan · ${editingRecord.id}` : 'Catat Perawatan Kendaraan'}
        subtitle="Riwayat perawatan tersimpan permanen dan terhubung ke jadwal pengajuan serta validasi scan QR."
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {!editingRecord ? (
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-light-on-surface">
                Pilih Kendaraan <span className="text-danger">*</span>
              </span>
              <select
                required
                value={vehicleId}
                onChange={(e) => {
                  setVehicleId(e.target.value);
                  setConflictWarning(null);
                  setFormError('');
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary/15"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.plate})
                    {v.status === 'dipinjam'
                      ? ' — Sedang Dipinjam'
                      : v.status === 'perawatan'
                      ? ' — Dalam Perawatan'
                      : ''}
                  </option>
                ))}
              </select>
              {selectedVehicle?.status === 'dipinjam' && status === 'berlangsung' && (
                <span className="text-[11px] text-danger font-medium">
                  Kendaraan sedang dipinjam. Tidak dapat diubah langsung ke Berlangsung sebelum
                  dilakukan scan kembali.
                </span>
              )}
            </label>
          ) : (
            <div className="p-3 rounded-xl bg-light-surface border border-light-outline-variant/60 flex items-center justify-between gap-2">
              <div className="font-semibold text-[13px] text-light-on-surface">
                {editingRecord.vehicleName}
              </div>
              <PlateBadge plate={editingRecord.plate} />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-light-on-surface">
                Jenis Perawatan <span className="text-danger">*</span>
              </span>
              <input
                type="text"
                required
                value={jenis}
                onChange={(e) => setJenis(e.target.value)}
                placeholder="Contoh: Servis 40.000 km"
                className="w-full px-3.5 py-2.5 rounded-xl border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary/15"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-light-on-surface">Bengkel Tujuan</span>
              <input
                type="text"
                value={bengkel}
                onChange={(e) => setBengkel(e.target.value)}
                placeholder="Contoh: Nasmoco Kaligawe"
                className="w-full px-3.5 py-2.5 rounded-xl border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary/15"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-light-on-surface">
                Tanggal Mulai <span className="text-danger">*</span>
              </span>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setStartDate(val);
                  if (endDate && val > endDate) setEndDate(val);
                  setConflictWarning(null);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary/15"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-light-on-surface">
                Perkiraan Selesai <span className="text-danger">*</span>
              </span>
              <input
                type="date"
                required
                min={startDate}
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setConflictWarning(null);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary/15"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-light-on-surface">
                Biaya / Estimasi (Opsional)
              </span>
              <input
                type="text"
                value={biayaEstimasi}
                onChange={(e) => setBiayaEstimasi(e.target.value)}
                placeholder="Contoh: Rp 1.500.000"
                className="w-full px-3.5 py-2.5 rounded-xl border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary/15"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-light-on-surface">
                Status Perawatan
              </span>
              <select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value as MaintenanceStatus);
                  setConflictWarning(null);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary/15"
              >
                <option value="berlangsung">Berlangsung</option>
                <option value="terjadwal">Terjadwal</option>
                <option value="selesai">Selesai</option>
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-light-on-surface">
              Keterangan (Opsional)
            </span>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Detail keluhan, pekerjaan, atau penggantian suku cadang..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary/15 resize-none"
            />
          </label>

          {formError && (
            <div className="p-3 rounded-xl bg-danger/10 border border-danger/25 text-[12px] text-danger font-medium">
              {formError}
            </div>
          )}

          {/* Peringatan Jadwal Peminjaman Bertabrakan */}
          {conflictWarning && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 flex flex-col gap-2">
              <div className="flex items-start gap-2 text-[12px] font-semibold">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{conflictWarning.message}</span>
              </div>
              <ul className="pl-6 list-disc text-[12px] flex flex-col gap-1">
                {conflictWarning.conflicts.map((c) => (
                  <li key={c.id}>
                    <strong>#{c.id}</strong> — {c.employeeName} ({c.scheduleLabel}) ke{' '}
                    {c.destination}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void submitForm(true)}
                className="self-end mt-1 px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[12px] font-semibold cursor-pointer"
              >
                Tetap Catat Perawatan
              </button>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-light-outline-variant/50">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 rounded-lg border border-light-outline-variant text-[13px] font-medium text-light-on-surface hover:bg-light-surface cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-light-primary text-white text-[13px] font-semibold hover:bg-kemenag-green-dark disabled:opacity-50 cursor-pointer"
            >
              {submitting
                ? 'Menyimpan...'
                : editingRecord
                ? 'Simpan Perubahan'
                : 'Simpan Perawatan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Detail Perawatan */}
      <Modal
        open={Boolean(detailRecord)}
        onClose={() => setDetailRecord(null)}
        title={`Detail Perawatan · ${detailRecord?.id || ''}`}
        subtitle={detailRecord ? `${detailRecord.vehicleName} (${detailRecord.plate})` : ''}
        maxWidth="max-w-lg"
      >
        {detailRecord && (
          <div className="flex flex-col gap-3.5 text-[13px]">
            <div className="flex items-center justify-between">
              <span className="text-light-on-surface-variant">Status Perawatan</span>
              <MaintenanceStatusLabel status={detailRecord.status} />
            </div>

            <div className="p-3.5 rounded-xl bg-light-surface border border-light-outline-variant/50 flex items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-light-on-surface">
                  {detailRecord.vehicleName}
                </div>
                <div className="text-[12px] text-light-on-surface-variant mt-0.5">
                  {detailRecord.jenis}
                </div>
              </div>
              <PlateBadge plate={detailRecord.plate} />
            </div>

            <div className="grid grid-cols-1 gap-2">
              <div className="flex justify-between gap-3">
                <span className="text-light-on-surface-variant">Bengkel</span>
                <span className="font-medium text-light-on-surface text-right">
                  {detailRecord.bengkel || '-'}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-light-on-surface-variant">Tanggal Mulai</span>
                <span className="font-mono text-[12px] text-light-on-surface">
                  {formatDateId(detailRecord.startDate)}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-light-on-surface-variant">Perkiraan Selesai</span>
                <span className="font-mono text-[12px] text-light-on-surface">
                  {formatDateId(detailRecord.endDate)}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-light-on-surface-variant">Biaya</span>
                <span className="font-mono text-[12px] text-light-on-surface">
                  {detailRecord.biayaEstimasi || '-'}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-light-on-surface-variant">Admin Pencatat</span>
                <span className="text-right text-light-on-surface font-medium">
                  {detailRecord.createdByName || '-'}
                  {detailRecord.createdByUsername ? ` (@${detailRecord.createdByUsername})` : ''}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-light-on-surface-variant">Dicatat Pada</span>
                <span className="font-mono text-[12px] text-light-on-surface">
                  {formatDateTimeWib(detailRecord.createdAt)}
                </span>
              </div>
              {detailRecord.completedAt && (
                <div className="flex justify-between gap-3">
                  <span className="text-light-on-surface-variant">Diselesaikan Pada</span>
                  <span className="font-mono text-[12px] text-kemenag-green-dark font-semibold">
                    {formatDateTimeWib(detailRecord.completedAt)}
                  </span>
                </div>
              )}
            </div>

            {detailRecord.note && (
              <div className="p-3 rounded-lg bg-light-surface border border-light-outline-variant/50 text-[12px] text-light-on-surface-variant">
                <strong className="text-light-on-surface block mb-0.5">Keterangan:</strong>
                {detailRecord.note}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-light-outline-variant/50">
              <button
                type="button"
                onClick={() => {
                  const target = detailRecord;
                  setDetailRecord(null);
                  handleOpenEdit(target);
                }}
                className="px-4 py-2 rounded-lg border border-light-outline-variant text-light-on-surface font-medium hover:bg-light-surface cursor-pointer"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => setDetailRecord(null)}
                className="px-4 py-2 rounded-lg bg-light-primary text-white font-semibold hover:bg-kemenag-green-dark cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </Modal>
    </AdminLayout>
  );
}
