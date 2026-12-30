import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Eye,
  Pencil,
  Plus,
  Power,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useSipkd } from '../context/SipkdContext';
import { AdminRoute, Vehicle, VehicleCategory, VehicleStatus } from '../types';
import { AdminLayout } from './AdminLayout';
import {
  Modal,
  PlateBadge,
  VehicleBookingBadge,
  VehicleInactiveBadge,
  VehicleStatusLabel,
  VehicleThumb,
} from './ui';

const PAGE_SIZE = 10;

type StatusFilterKey = 'all' | 'tersedia' | 'dipinjam' | 'perawatan' | 'dibooking' | 'nonaktif';

function categoryLabel(category: VehicleCategory): string {
  if (category === 'suv') return 'SUV';
  if (category === 'minibus') return 'Minibus';
  return 'MPV';
}

function downloadQrSvgElement(svgEl: SVGSVGElement | null, vehicle: Vehicle) {
  if (!svgEl) return;
  const serialized = new XMLSerializer().serializeToString(svgEl);
  const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeCode = (vehicle.vehicleCode || vehicle.plate).replace(/[^A-Za-z0-9_-]/g, '_');
  link.href = url;
  link.download = `QR_${safeCode}_${vehicle.qrToken}.svg`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function downloadQrPngFromSvg(svgEl: SVGSVGElement | null, vehicle: Vehicle) {
  if (!svgEl) return;
  const serialized = new XMLSerializer().serializeToString(svgEl);
  const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  const img = new Image();
  img.onload = () => {
    const width = 480;
    const height = 560;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      URL.revokeObjectURL(url);
      return;
    }

    // White background with Kemenag border
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#005629';
    ctx.lineWidth = 8;
    ctx.strokeRect(16, 16, width - 32, height - 32);

    // Header text
    ctx.fillStyle = '#005629';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SIPKD KEMENAG JATENG', width / 2, 62);

    ctx.fillStyle = '#526056';
    ctx.font = '14px sans-serif';
    ctx.fillText(vehicle.vehicleCode ? `Kode Unit: ${vehicle.vehicleCode}` : 'Aset Kendaraan Dinas', width / 2, 86);

    // QR Code image
    const qrSize = 300;
    ctx.drawImage(img, (width - qrSize) / 2, 110, qrSize, qrSize);

    // Plate badge box
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(width / 2 - 96, 428, 192, 38);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(vehicle.plate, width / 2, 454);

    // Name & token
    ctx.fillStyle = '#111827';
    ctx.font = '600 18px sans-serif';
    ctx.fillText(vehicle.name.slice(0, 34), width / 2, 496);

    ctx.fillStyle = '#4B5563';
    ctx.font = '15px monospace';
    ctx.fillText(vehicle.qrToken, width / 2, 522);

    URL.revokeObjectURL(url);

    canvas.toBlob((pngBlob) => {
      if (!pngBlob) return;
      const pngUrl = URL.createObjectURL(pngBlob);
      const link = document.createElement('a');
      const safeCode = (vehicle.vehicleCode || vehicle.plate).replace(/[^A-Za-z0-9_-]/g, '_');
      link.href = pngUrl;
      link.download = `QR_${safeCode}_${vehicle.qrToken}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(pngUrl);
    }, 'image/png');
  };
  img.src = url;
}

export function ArmadaQrPage({ onNavigate }: { onNavigate: (route: AdminRoute) => void }) {
  const {
  vehicles,
  addVehicle,
  updateVehicle,
  uploadVehicleImage,
  setVehicleActive,
  deleteVehicle,
  resetQrToken,
} = useSipkd();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>('all');
  const [jenisFilter, setJenisFilter] = useState<'all' | VehicleCategory>('all');
  const [page, setPage] = useState(1);

  const [detailVehicleId, setDetailVehicleId] = useState<string | null>(null);
  const [printAllOpen, setPrintAllOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editVehicle, setEditVehicle] = useState<Vehicle | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Vehicle | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteCanDeactivate, setDeleteCanDeactivate] = useState(false);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState('');
  const [removeImage, setRemoveImage] = useState(false);

  const qrSvgContainerRef = useRef<HTMLDivElement | null>(null);

  const [formState, setFormState] = useState({
    vehicleCode: '',
    brand: '',
    name: '',
    plate: '',
    year: 2024,
    transmission: 'Matic' as 'Matic' | 'Manual',
    seats: 7,
    category: 'mpv' as VehicleCategory,
    status: 'tersedia' as VehicleStatus,
    chassisNumber: '',
    engineNumber: '',
    odometer: 0,
    note: '',
  });

  const detailVehicle = useMemo(
    () => (detailVehicleId ? vehicles.find((v) => v.id === detailVehicleId) ?? null : null),
    [detailVehicleId, vehicles]
  );

  const activeVehicles = useMemo(
    () => vehicles.filter((v) => v.active !== false),
    [vehicles]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vehicles.filter((v) => {
      const matchQ =
        !q ||
        (v.vehicleCode || '').toLowerCase().includes(q) ||
        (v.brand || '').toLowerCase().includes(q) ||
        v.name.toLowerCase().includes(q) ||
        v.plate.toLowerCase().includes(q) ||
        v.category.toLowerCase().includes(q) ||
        v.qrToken.toLowerCase().includes(q);

      const isActive = v.active !== false;
      const matchStatus =
        statusFilter === 'all'
          ? true
          : statusFilter === 'nonaktif'
          ? !isActive
          : statusFilter === 'dibooking'
          ? isActive && Boolean(v.isBookedToday)
          : isActive && v.status === statusFilter;

      const matchJenis = jenisFilter === 'all' || v.category === jenisFilter;
      return matchQ && matchStatus && matchJenis;
    });
  }, [vehicles, search, statusFilter, jenisFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const openAdd = () => {
    setFormError('');
    setSelectedImage(null);
    setImagePreview('');
    setRemoveImage(false);
    setSelectedImage(null);
  setImagePreview('');
setRemoveImage(false);
    setFormState({
      vehicleCode: '',
      brand: '',
      name: '',
      plate: '',
      year: new Date().getFullYear(),
      transmission: 'Matic',
      seats: 7,
      category: 'mpv',
      status: 'tersedia',
      chassisNumber: '',
      engineNumber: '',
      odometer: 0,
      note: '',
    });
    setAddOpen(true);
  };

  const openEdit = (v: Vehicle) => {
    setFormError('');
    setSelectedImage(null);
    setImagePreview(v.image || '');
    setRemoveImage(false);
    setFormState({
      vehicleCode: v.vehicleCode || '',
      brand: v.brand || '',
      name: v.name,
      plate: v.plate,
      year: v.year,
      transmission: v.transmission,
      seats: v.seats,
      category: v.category,
      status: v.status === 'dibooking_hari_ini' ? 'tersedia' : v.status,
      chassisNumber: v.chassisNumber || '',
      engineNumber: v.engineNumber || '',
      odometer: v.odometer,
      note: v.note || '',
    });
    setEditVehicle(v);
  };
const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
  const file = e.target.files?.[0];
  if (!file) return;

  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

  if (!allowedTypes.includes(file.type)) {
    setFormError('Format foto harus JPG, JPEG, PNG, atau WEBP.');
    e.target.value = '';
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    setFormError('Ukuran foto maksimal 5 MB.');
    e.target.value = '';
    return;
  }

  setFormError('');
  setSelectedImage(file);
  setImagePreview(URL.createObjectURL(file));
  setRemoveImage(false);
};
  
const handleSaveAdd = async (e: React.FormEvent) => {
  e.preventDefault();

  if (!formState.name.trim() || !formState.plate.trim()) {
    setFormError('Nama kendaraan dan nomor polisi wajib diisi.');
    return;
  }

  setSaving(true);
  setFormError('');

  const res = await addVehicle({
    vehicleCode: formState.vehicleCode.trim().toUpperCase() || undefined,
    brand: formState.brand.trim() || undefined,
    name: formState.name.trim(),
    plate: formState.plate.trim().toUpperCase(),
    year: formState.year,
    transmission: formState.transmission,
    seats: formState.seats,
    category: formState.category,
    status: formState.status === 'perawatan' ? 'perawatan' : 'tersedia',
    chassisNumber: formState.chassisNumber.trim() || undefined,
    engineNumber: formState.engineNumber.trim() || undefined,
    odometer: formState.odometer,
    note: formState.note.trim() || undefined,
  });

  if (!res.ok) {
    setSaving(false);
    setFormError(res.error || 'Gagal menambahkan kendaraan.');
    return;
  }

  // Upload foto jika pengguna memilih foto kendaraan
  if (selectedImage && res.vehicleId) {
    const imageRes = await uploadVehicleImage(
      res.vehicleId,
      selectedImage
    );

    if (!imageRes.ok) {
      setSaving(false);
      setAddOpen(false);
      setPage(1);
      return;
    }
  }

  setSaving(false);
  setAddOpen(false);
  setPage(1);
};


  
const handleSaveEdit = async (e: React.FormEvent) => {
  e.preventDefault();

  if (!editVehicle) return;

  if (!formState.name.trim() || !formState.plate.trim()) {
    setFormError('Nama kendaraan dan nomor polisi wajib diisi.');
    return;
  }

  setSaving(true);
  setFormError('');

  const res = await updateVehicle(editVehicle.id, {
    vehicleCode: formState.vehicleCode.trim().toUpperCase() || null,
    brand: formState.brand.trim() || null,
    name: formState.name.trim(),
    plate: formState.plate.trim().toUpperCase(),
    year: formState.year,
    transmission: formState.transmission,
    seats: formState.seats,
    category: formState.category,
    status: formState.status === 'dibooking_hari_ini' ? 'tersedia' : formState.status,
    chassisNumber: formState.chassisNumber.trim() || null,
    engineNumber: formState.engineNumber.trim() || null,
    odometer: formState.odometer,
    note: formState.note.trim() || null,
  });

  if (!res.ok) {
    setSaving(false);
    setFormError(res.error || 'Gagal memperbarui kendaraan.');
    return;
  }

  // Upload foto baru jika dipilih
  if (selectedImage) {
    const imageRes = await uploadVehicleImage(
      editVehicle.id,
      selectedImage
    );

    if (!imageRes.ok) {
      setSaving(false);
      setFormError(imageRes.error || 'Gagal mengunggah foto kendaraan.');
      return;
    }
  }

    if (removeImage && !selectedImage) {
    const imageRes = await updateVehicle(editVehicle.id, {
      image: null,
    });

    if (!imageRes.ok) {
      setSaving(false);
      setFormError(imageRes.error || 'Gagal menghapus foto kendaraan.');
      return;
    }
  }
  setSaving(false);
  setEditVehicle(null);
};


  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    const res = await deleteVehicle(deleteTarget.id);
    setDeleting(false);
    if (!res.ok) {
      setDeleteError(res.error || 'Kendaraan tidak dapat dihapus.');
      setDeleteCanDeactivate(Boolean(res.canDeactivate));
      return;
    }
    if (detailVehicleId === deleteTarget.id) setDetailVehicleId(null);
    setDeleteTarget(null);
  };

  const handleDeactivateFromDeleteModal = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await setVehicleActive(deleteTarget.id, false);
    setDeleting(false);
    if (res.ok) {
      setDeleteTarget(null);
      setDeleteError(null);
    } else {
      setDeleteError(res.error || 'Gagal menonaktifkan kendaraan.');
    }
  };

  const getCurrentQrSvg = (): SVGSVGElement | null =>
    qrSvgContainerRef.current?.querySelector('svg') ?? null;

  return (
    <AdminLayout
      activeRoute="armada"
      onNavigate={onNavigate}
      breadcrumb="Data Armada"
      headerTitle="Data Armada & QR Code Kendaraan"
      headerMeta={`${activeVehicles.length} kendaraan aktif · ${vehicles.length - activeVehicles.length} nonaktif`}
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPrintAllOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-[10px] bg-white border border-light-primary text-light-primary text-[13px] font-medium hover:bg-kemenag-green-tint transition-colors cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Semua QR</span>
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[10px] bg-light-primary text-white text-[13px] font-medium shadow-sm hover:bg-kemenag-green-dark transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Kendaraan</span>
          </button>
        </div>
      }
    >
      {/* Filter & Search Bar */}
      <section className="shrink-0 bg-white border border-light-outline-variant/60 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:flex-1 sm:min-w-60">
          <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari kode, nomor polisi, nama, merek, tipe, atau token QR..."
            aria-label="Cari armada"
            className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-light-outline-variant bg-white text-[13px] text-light-on-surface placeholder:text-light-on-surface-variant/75 focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <select
            aria-label="Filter Status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as StatusFilterKey);
              setPage(1);
            }}
            className="pl-3 pr-8 py-2.5 rounded-lg border border-light-outline-variant bg-white text-[13px] text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none cursor-pointer"
          >
            <option value="all">Semua Status</option>
            <option value="tersedia">Tersedia</option>
            <option value="dipinjam">Di Pinjam</option>
            <option value="perawatan">Perawatan</option>
            <option value="dibooking">Di Booking (Jadwal Hari Ini)</option>
            <option value="nonaktif">Nonaktif</option>
          </select>

          <select
            aria-label="Filter Jenis"
            value={jenisFilter}
            onChange={(e) => {
              setJenisFilter(e.target.value as 'all' | VehicleCategory);
              setPage(1);
            }}
            className="pl-3 pr-8 py-2.5 rounded-lg border border-light-outline-variant bg-white text-[13px] text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none cursor-pointer"
          >
            <option value="all">Semua Tipe</option>
            <option value="mpv">MPV</option>
            <option value="suv">SUV</option>
            <option value="minibus">Minibus</option>
          </select>
        </div>
      </section>

      {/* Tabel Data Armada */}
      <section className="shrink-0 bg-white border border-light-outline-variant/60 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-light-surface-container-low/70 border-b border-light-outline-variant/60 text-[12px] font-medium text-light-on-surface-variant">
                <th scope="col" className="px-4 py-3.5 whitespace-nowrap">Kode &amp; Kendaraan</th>
                <th scope="col" className="px-3 py-3.5 whitespace-nowrap">Nomor Polisi</th>
                <th scope="col" className="px-3 py-3.5 whitespace-nowrap">QR Code</th>
                <th scope="col" className="px-3 py-3.5 whitespace-nowrap">Status</th>
                <th scope="col" className="px-3 py-3.5 whitespace-nowrap">Terakhir Scan</th>
                <th scope="col" className="px-4 py-3.5 text-right whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant/40 text-[13px]">
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-light-on-surface-variant">
                    Tidak ada data kendaraan yang sesuai filter.
                  </td>
                </tr>
              ) : (
                pageRows.map((veh) => {
                  const isActive = veh.active !== false;
                  return (
                    <tr
                      key={veh.id}
                      className={`hover:bg-light-surface/60 transition-colors ${!isActive ? 'opacity-70 bg-light-surface/40' : ''}`}
                    >
                      <td className="px-4 py-3.5 align-middle">
                        <div className="flex items-center gap-3">
                          <VehicleThumb
                            src={veh.image}
                            alt={veh.name}
                            category={veh.category}
                            className="w-16 h-12"
                            />
                          <div className="flex flex-col min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono text-[11px] font-semibold text-kemenag-green-dark">
                                {veh.vehicleCode || '-'}
                              </span>
                              <span className="font-medium text-light-on-surface whitespace-nowrap">
                                {veh.name}
                              </span>
                            </div>
                            <span className="text-[12px] text-light-on-surface-variant tabular-nums">
                              {veh.brand || '-'} · {categoryLabel(veh.category)} · {veh.year} ·{' '}
                              {veh.transmission}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 align-middle">
                        <PlateBadge plate={veh.plate} />
                      </td>
                      <td className="px-3 py-3.5 align-middle">
                        <button
                          type="button"
                          onClick={() => setDetailVehicleId(veh.id)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                            isActive
                              ? 'bg-light-surface border-light-outline-variant/60 hover:border-light-primary text-light-on-surface'
                              : 'bg-danger/5 border-danger/25 text-danger'
                          }`}
                        >
                          <QrCode className="w-4 h-4" />
                          <span className="font-mono text-[12px] tabular-nums">{veh.qrToken}</span>
                        </button>
                      </td>
                      <td className="px-3 py-3.5 align-middle">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <VehicleStatusLabel status={veh.status} />
                          {veh.isBookedToday && isActive && <VehicleBookingBadge />}
                          {!isActive && <VehicleInactiveBadge />}
                        </div>
                      </td>
                      <td className="px-3 py-3.5 align-middle">
                        <span className="text-[12px] text-light-on-surface-variant tabular-nums whitespace-nowrap">
                          {veh.lastScan}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 align-middle text-right">
                        <div className="inline-flex items-center gap-1 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setDetailVehicleId(veh.id)}
                            title="Detail & QR Code"
                            aria-label={`Detail ${veh.plate}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-light-primary text-light-primary bg-white hover:bg-kemenag-green-tint text-[12px] font-medium cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Detail / QR</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(veh)}
                            title="Edit Kendaraan"
                            aria-label={`Edit ${veh.plate}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void setVehicleActive(veh.id, !isActive)}
                            title={isActive ? 'Nonaktifkan Kendaraan' : 'Aktifkan Kendaraan'}
                            aria-label={isActive ? `Nonaktifkan ${veh.plate}` : `Aktifkan ${veh.plate}`}
                            className={`inline-flex items-center justify-center w-8 h-8 rounded-md transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-kemenag-gold-soft/70 text-[#78590C] hover:bg-kemenag-gold hover:text-white'
                                : 'bg-kemenag-green-tint text-kemenag-green-dark hover:bg-light-primary hover:text-white'
                            }`}
                          >
                            <Power className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteTarget(veh);
                              setDeleteError(null);
                              setDeleteCanDeactivate(false);
                            }}
                            title="Hapus Kendaraan"
                            aria-label={`Hapus ${veh.plate}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-danger/10 text-danger hover:bg-danger hover:text-white transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Paginasi */}
        <footer className="px-5 py-3.5 border-t border-light-outline-variant/50 flex flex-wrap items-center justify-between gap-3 bg-white">
          <p className="text-[12px] text-light-on-surface-variant tabular-nums">
            Menampilkan {filtered.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1}–
            {Math.min(currentPage * PAGE_SIZE, filtered.length)} dari {filtered.length} kendaraan
          </p>

          <nav aria-label="Paginasi Tabel" className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-md border border-light-outline-variant/70 text-[12px] font-medium disabled:opacity-40 disabled:cursor-not-allowed hover:bg-light-surface-container-low cursor-pointer"
            >
              Sebelumnya
            </button>
            {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((num) => (
              <button
                key={num}
                type="button"
                aria-current={num === currentPage ? 'page' : undefined}
                onClick={() => setPage(num)}
                className={`w-8 h-8 rounded-md text-[12px] font-medium tabular-nums cursor-pointer ${
                  num === currentPage
                    ? 'bg-light-primary text-white'
                    : 'border border-light-outline-variant/70 text-light-on-surface hover:bg-light-surface-container-low'
                }`}
              >
                {num}
              </button>
            ))}
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-md border border-light-outline-variant/70 text-[12px] font-medium disabled:opacity-40 disabled:cursor-not-allowed hover:bg-light-surface-container-low cursor-pointer"
            >
              Berikutnya
            </button>
          </nav>
        </footer>
      </section>

      {/* Modal Detail Kendaraan & QR Code */}
      <Modal
        open={Boolean(detailVehicle)}
        onClose={() => setDetailVehicleId(null)}
        title="Detail Kendaraan & QR Code"
        subtitle={
          detailVehicle
            ? `${detailVehicle.vehicleCode || '-'} · ${detailVehicle.plate}`
            : undefined
        }
        maxWidth="max-w-2xl"
      >
        {detailVehicle && (
          <div className="grid grid-cols-1 md:grid-cols-[1fr_240px] gap-5 items-start">
            <div className="flex flex-col gap-3.5 text-[13px]">
              <div className="flex items-center gap-3">
                <VehicleThumb
                  src={detailVehicle.image}
                  alt={detailVehicle.name}
                  category={detailVehicle.category}
                  className="w-24 h-16"
                />
                <div className="flex flex-col gap-1 min-w-0">
                  <span className="font-headline text-[17px] font-semibold text-light-on-surface">
                    {detailVehicle.name}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <VehicleStatusLabel status={detailVehicle.status} />
                    {detailVehicle.isBookedToday && detailVehicle.active !== false && (
                      <VehicleBookingBadge />
                    )}
                    {detailVehicle.active === false && <VehicleInactiveBadge />}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 p-3.5 rounded-xl bg-light-surface border border-light-outline-variant/50">
                <div>
                  <span className="text-[11px] text-light-on-surface-variant block">Kode Kendaraan</span>
                  <span className="font-mono font-semibold text-light-on-surface">
                    {detailVehicle.vehicleCode || '-'}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-light-on-surface-variant block">Nomor Polisi</span>
                  <span className="font-mono font-semibold text-light-on-surface">
                    {detailVehicle.plate}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-light-on-surface-variant block">Merek</span>
                  <span className="font-medium text-light-on-surface">
                    {detailVehicle.brand || '-'}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-light-on-surface-variant block">Tipe / Kategori</span>
                  <span className="font-medium text-light-on-surface">
                    {categoryLabel(detailVehicle.category)}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-light-on-surface-variant block">Tahun</span>
                  <span className="font-medium text-light-on-surface tabular-nums">
                    {detailVehicle.year}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-light-on-surface-variant block">Transmisi &amp; Kursi</span>
                  <span className="font-medium text-light-on-surface tabular-nums">
                    {detailVehicle.transmission} · {detailVehicle.seats} Kursi
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-light-on-surface-variant block">Nomor Rangka</span>
                  <span className="font-mono text-[12px] text-light-on-surface">
                    {detailVehicle.chassisNumber || '-'}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-light-on-surface-variant block">Nomor Mesin</span>
                  <span className="font-mono text-[12px] text-light-on-surface">
                    {detailVehicle.engineNumber || '-'}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-light-on-surface-variant block">Odometer</span>
                  <span className="font-mono font-medium text-light-on-surface tabular-nums">
                    {detailVehicle.odometer.toLocaleString('id-ID')} km
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-light-on-surface-variant block">Terakhir Scan</span>
                  <span className="text-[12px] text-light-on-surface">{detailVehicle.lastScan}</span>
                </div>
              </div>

              {(detailVehicle.activeBookingLabel || detailVehicle.currentBorrower) && (
                <div className="p-3 rounded-xl bg-kemenag-gold-soft/50 border border-kemenag-gold/30 text-[12px]">
                  <span className="font-semibold text-[#78590C] block">
                    {detailVehicle.status === 'dipinjam'
                      ? 'Sedang Digunakan'
                      : 'Jadwal Disetujui Hari Ini'}
                  </span>
                  <span className="text-light-on-surface">
                    {detailVehicle.activeBookingLabel ||
                      `${detailVehicle.currentBorrower} · ${detailVehicle.currentDestination || ''}`}
                  </span>
                </div>
              )}

              {detailVehicle.note && (
                <div className="text-[12px] text-light-on-surface-variant">
                  <strong className="text-light-on-surface">Catatan:</strong> {detailVehicle.note}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1 no-print">
                <button
                  type="button"
                  onClick={() => {
                    const target = detailVehicle;
                    setDetailVehicleId(null);
                    openEdit(target);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-light-outline-variant text-[12px] font-medium hover:bg-light-surface cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit Data</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void setVehicleActive(detailVehicle.id, detailVehicle.active === false)
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-kemenag-gold/60 text-[#78590C] bg-kemenag-gold-soft/40 text-[12px] font-medium hover:bg-kemenag-gold-soft cursor-pointer"
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>{detailVehicle.active === false ? 'Aktifkan Unit' : 'Nonaktifkan'}</span>
                </button>
              </div>
            </div>

            {/* Panel QR Code */}
            <div className="print-only-sheet border-2 border-kemenag-green rounded-2xl p-4 flex flex-col items-center gap-2.5 text-center bg-white">
              <div className="w-full border-b border-light-outline-variant/60 pb-2">
                <p className="font-headline text-[11px] font-bold text-kemenag-green">
                  SIPKD KEMENAG JATENG
                </p>
                <p className="text-[10px] font-mono text-light-on-surface-variant">
                  ID: {detailVehicle.vehicleCode || detailVehicle.id}
                </p>
              </div>

              <div
                ref={qrSvgContainerRef}
                className={`p-2.5 rounded-xl bg-white border border-light-outline-variant/50 ${
                  detailVehicle.active === false ? 'opacity-40 grayscale' : ''
                }`}
              >
                <QRCodeSVG
                  value={detailVehicle.qrToken}
                  size={156}
                  fgColor="#00391B"
                  level="M"
                />
              </div>

              <PlateBadge plate={detailVehicle.plate} />
              <span className="font-mono text-[12px] font-semibold text-light-on-surface tabular-nums">
                {detailVehicle.qrToken}
              </span>
              <span
                className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                  detailVehicle.active === false
                    ? 'bg-danger/10 text-danger'
                    : 'bg-kemenag-green-tint text-kemenag-green-dark'
                }`}
              >
                {detailVehicle.active === false
                  ? 'QR Nonaktif — Ditolak Scanner'
                  : 'QR Aktif — Terhubung DB'}
              </span>

              <div className="w-full flex flex-col gap-1.5 pt-2 no-print">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => downloadQrPngFromSvg(getCurrentQrSvg(), detailVehicle)}
                    className="py-2 px-2.5 rounded-lg bg-light-primary text-white text-[12px] font-medium hover:bg-kemenag-green-dark inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadQrSvgElement(getCurrentQrSvg(), detailVehicle)}
                    className="py-2 px-2.5 rounded-lg border border-light-primary text-light-primary bg-white text-[12px] font-medium hover:bg-kemenag-green-tint inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>SVG</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="w-full py-2 px-3 rounded-lg border border-light-outline-variant text-light-on-surface text-[12px] font-medium hover:bg-light-surface inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Stiker QR</span>
                </button>
                <button
                  type="button"
                  onClick={() => void resetQrToken(detailVehicle.id)}
                  className="w-full py-1.5 px-3 rounded-lg text-[11px] font-medium text-[#78590C] hover:bg-kemenag-gold-soft/50 inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Terbitkan Ulang Token QR</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Cetak Semua QR (Hanya Kendaraan Aktif) */}
      <Modal
        open={printAllOpen}
        onClose={() => setPrintAllOpen(false)}
        title="Cetak Semua Stiker QR Code Aktif"
        subtitle={`${activeVehicles.length} unit kendaraan dinas aktif (unit nonaktif dikecualikan)`}
        maxWidth="max-w-3xl"
      >
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 print-only-sheet">
            {activeVehicles.map((veh) => (
              <div
                key={veh.id}
                className="border border-kemenag-green/60 rounded-xl p-3 flex flex-col items-center gap-2 text-center bg-white"
              >
                <span className="text-[10px] font-bold text-kemenag-green">SIPKD KEMENAG JATENG</span>
                <span className="font-mono text-[10px] text-light-on-surface-variant">
                  {veh.vehicleCode || '-'}
                </span>
                <QRCodeSVG value={veh.qrToken} size={96} fgColor="#00391B" />
                <PlateBadge plate={veh.plate} />
                <span className="text-[11px] font-medium text-light-on-surface line-clamp-1">
                  {veh.name}
                </span>
                <span className="font-mono text-[10px] text-light-on-surface-variant">
                  {veh.qrToken}
                </span>
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2 no-print">
            <button
              type="button"
              onClick={() => setPrintAllOpen(false)}
              className="px-4 py-2 rounded-lg border border-light-outline-variant text-[13px] font-medium cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 rounded-lg bg-light-primary text-white text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Lembar Stiker</span>
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal Tambah / Edit Kendaraan */}
      <Modal
        open={addOpen || Boolean(editVehicle)}
        onClose={() => {
          setAddOpen(false);
          setEditVehicle(null);
          setFormError('');
        }}
        title={editVehicle ? 'Edit Data Kendaraan' : 'Tambah Kendaraan Baru'}
        subtitle="QR Code unik dibuat otomatis oleh sistem saat kendaraan ditambahkan"
        maxWidth="max-w-xl"
      >
        <form onSubmit={editVehicle ? handleSaveEdit : handleSaveAdd} className="flex flex-col gap-3.5">
        {/* Foto Kendaraan */}
<div className="flex flex-col gap-2">
  <span className="text-[13px] font-medium">Foto Kendaraan</span>

  <div className="flex items-center gap-4">
    {imagePreview && !removeImage ? (
      <img
        src={imagePreview}
        alt="Preview kendaraan"
        className="w-32 h-24 object-cover rounded-lg border border-light-outline-variant"
      />
    ) : (
      <div className="w-32 h-24 rounded-lg border border-dashed border-light-outline-variant flex items-center justify-center text-xs text-light-on-surface-variant">
        Ilustrasi otomatis
      </div>
    )}

    <div className="flex flex-col gap-2">
      <label className="px-3 py-2 rounded-lg bg-primary text-white text-xs cursor-pointer text-center">
        Pilih Foto
        <input
  id="vehicle-image-upload"
  type="file"
  accept="image/jpeg,image/png,image/webp"
  className="hidden"
  onChange={handleImageChange}
/>
<label
  htmlFor="vehicle-image-upload"
  className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-kemenag-green text-white text-xs font-medium cursor-pointer hover:opacity-90"
>
  Pilih Foto
</label>
      </label>

      {(
        selectedImage ||
        editVehicle?.image?.startsWith('/uploads/vehicles/')
      ) && (
        <button
          type="button"
          onClick={() => {
            setSelectedImage(null);
            setImagePreview('');
            setRemoveImage(true);
          }}
          className="px-3 py-2 rounded-lg border border-danger text-danger text-xs"
        >
          Hapus Foto
        </button>
      )}

      <span className="text-[11px] text-light-on-surface-variant">
        JPG, JPEG, PNG, WEBP. Maksimal 5 MB.
      </span>
    </div>
  </div>
</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">Kode Kendaraan (Opsional)</span>
              <input
                type="text"
                value={formState.vehicleCode}
                onChange={(e) => setFormState((s) => ({ ...s, vehicleCode: e.target.value }))}
                placeholder="Otomatis (mis. KND-011)"
                className="px-3 py-2 rounded-lg border border-light-outline-variant text-[13px] font-mono uppercase"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">
                Nomor Polisi <span className="text-danger">*</span>
              </span>
              <input
                type="text"
                required
                value={formState.plate}
                onChange={(e) => setFormState((s) => ({ ...s, plate: e.target.value }))}
                placeholder="H 1520 XA"
                className="px-3 py-2 rounded-lg border border-light-outline-variant text-[13px] font-mono uppercase"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">
                Nama / Jenis Kendaraan <span className="text-danger">*</span>
              </span>
              <input
                type="text"
                required
                value={formState.name}
                onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))}
                placeholder="Contoh: Toyota Innova Zenix"
                className="px-3 py-2 rounded-lg border border-light-outline-variant text-[13px]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">Merek</span>
              <input
                type="text"
                value={formState.brand}
                onChange={(e) => setFormState((s) => ({ ...s, brand: e.target.value }))}
                placeholder="Contoh: Toyota"
                className="px-3 py-2 rounded-lg border border-light-outline-variant text-[13px]"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">Tipe</span>
              <select
                value={formState.category}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, category: e.target.value as VehicleCategory }))
                }
                className="px-2.5 py-2 rounded-lg border border-light-outline-variant text-[13px] bg-white"
              >
                <option value="mpv">MPV</option>
                <option value="suv">SUV</option>
                <option value="minibus">Minibus</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">Tahun</span>
              <input
                type="number"
                min={1990}
                max={2035}
                value={formState.year}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, year: Number(e.target.value) || 2024 }))
                }
                className="px-2.5 py-2 rounded-lg border border-light-outline-variant text-[13px] tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">Transmisi</span>
              <select
                value={formState.transmission}
                onChange={(e) =>
                  setFormState((s) => ({
                    ...s,
                    transmission: e.target.value as 'Matic' | 'Manual',
                  }))
                }
                className="px-2.5 py-2 rounded-lg border border-light-outline-variant text-[13px] bg-white"
              >
                <option value="Matic">Matic</option>
                <option value="Manual">Manual</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">Kursi</span>
              <input
                type="number"
                min={2}
                max={30}
                value={formState.seats}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, seats: Number(e.target.value) || 7 }))
                }
                className="px-2.5 py-2 rounded-lg border border-light-outline-variant text-[13px] tabular-nums"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">Nomor Rangka (Opsional)</span>
              <input
                type="text"
                value={formState.chassisNumber}
                onChange={(e) => setFormState((s) => ({ ...s, chassisNumber: e.target.value }))}
                placeholder="MHF..."
                className="px-3 py-2 rounded-lg border border-light-outline-variant text-[13px] font-mono uppercase"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">Nomor Mesin (Opsional)</span>
              <input
                type="text"
                value={formState.engineNumber}
                onChange={(e) => setFormState((s) => ({ ...s, engineNumber: e.target.value }))}
                placeholder="2GD-..."
                className="px-3 py-2 rounded-lg border border-light-outline-variant text-[13px] font-mono uppercase"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">Status Kendaraan</span>
              <select
                value={formState.status}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, status: e.target.value as VehicleStatus }))
                }
                className="px-3 py-2 rounded-lg border border-light-outline-variant text-[13px] bg-white"
              >
                <option value="tersedia">Tersedia</option>
                {editVehicle && <option value="dipinjam">Di Pinjam</option>}
                <option value="perawatan">Perawatan</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium">Odometer (km)</span>
              <input
                type="number"
                min={0}
                value={formState.odometer}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, odometer: Math.max(0, Number(e.target.value) || 0) }))
                }
                className="px-3 py-2 rounded-lg border border-light-outline-variant text-[13px] tabular-nums"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-[13px] font-medium">Catatan (Opsional)</span>
            <input
              type="text"
              value={formState.note}
              onChange={(e) => setFormState((s) => ({ ...s, note: e.target.value }))}
              placeholder="Contoh: Servis rutin 40.000 km"
              className="px-3 py-2 rounded-lg border border-light-outline-variant text-[13px]"
            />
          </label>

          {formError && (
            <div className="p-3 rounded-lg bg-danger/10 border border-danger/30 text-[12px] text-danger">
              {formError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setAddOpen(false);
                setEditVehicle(null);
              }}
              className="px-4 py-2 rounded-lg border border-light-outline-variant text-[13px] font-medium cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-light-primary text-white text-[13px] font-medium hover:bg-kemenag-green-dark disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Menyimpan...' : editVehicle ? 'Simpan Perubahan' : 'Simpan & Buat QR'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Konfirmasi Hapus Kendaraan (dengan Validasi Riwayat & Opsi Nonaktifkan) */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        title="Hapus Data Kendaraan"
        subtitle={
          deleteTarget
            ? `${deleteTarget.vehicleCode || '-'} · ${deleteTarget.name} (${deleteTarget.plate})`
            : undefined
        }
        maxWidth="max-w-md"
      >
        {deleteTarget && (
          <div className="flex flex-col gap-4 text-[13px]">
            <p className="text-light-on-surface-variant">
              Sistem akan memeriksa apakah kendaraan masih memiliki transaksi aktif atau riwayat
              peminjaman/scan/BAST sebelum menghapus permanen.
            </p>

            {deleteTarget.usageCounts && (
              <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-light-surface border border-light-outline-variant/50 text-center">
                <div>
                  <span className="font-mono font-semibold text-light-on-surface block tabular-nums">
                    {deleteTarget.usageCounts.totalRequests}
                  </span>
                  <span className="text-[11px] text-light-on-surface-variant">Pengajuan</span>
                </div>
                <div>
                  <span className="font-mono font-semibold text-light-on-surface block tabular-nums">
                    {deleteTarget.usageCounts.gateLogs}
                  </span>
                  <span className="text-[11px] text-light-on-surface-variant">Log Scan</span>
                </div>
                <div>
                  <span className="font-mono font-semibold text-light-on-surface block tabular-nums">
                    {deleteTarget.usageCounts.bastDocs}
                  </span>
                  <span className="text-[11px] text-light-on-surface-variant">BAST</span>
                </div>
              </div>
            )}

            {deleteError && (
              <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-danger text-[12px] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteError(null);
                }}
                className="px-4 py-2 rounded-lg border border-light-outline-variant text-[13px] font-medium cursor-pointer"
              >
                Batal
              </button>
              {deleteCanDeactivate && deleteTarget.active !== false && (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDeactivateFromDeleteModal}
                  className="px-4 py-2 rounded-lg bg-kemenag-gold text-white text-[13px] font-medium hover:opacity-90 disabled:opacity-60 cursor-pointer"
                >
                  Nonaktifkan Saja
                </button>
              )}
              {!deleteError && (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="px-4 py-2 rounded-lg bg-danger text-white text-[13px] font-medium hover:opacity-90 disabled:opacity-60 cursor-pointer"
                >
                  {deleting ? 'Memeriksa...' : 'Hapus Permanen'}
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </AdminLayout>
  );
}
