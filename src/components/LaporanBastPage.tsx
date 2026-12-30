import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Car,
  ClipboardList,
  Clock,
  Eye,
  FileDown,
  FileSpreadsheet,
  Filter,
  Loader2,
  Printer,
  RotateCcw,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { apiFetchBlob, apiRequest } from '../lib/api';
import {
  AdminRoute,
  ReportFilterParams,
  ReportPayload,
  ReportType,
} from '../types';
import { AdminLayout } from './AdminLayout';
import { Modal, PlateBadge } from './ui';

const REPORT_TYPES: Array<{
  id: ReportType;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'peminjaman', label: 'Laporan Peminjaman', shortLabel: 'Peminjaman', icon: ClipboardList },
  {
    id: 'penggunaan',
    label: 'Laporan Penggunaan Kendaraan',
    shortLabel: 'Penggunaan',
    icon: Clock,
  },
  { id: 'satpam', label: 'Laporan Aktivitas Satpam', shortLabel: 'Aktivitas Satpam', icon: ShieldCheck },
  { id: 'perawatan', label: 'Laporan Perawatan', shortLabel: 'Perawatan', icon: Wrench },
  { id: 'armada', label: 'Laporan Armada', shortLabel: 'Armada', icon: Car },
];

const STATUS_OPTIONS_BY_TYPE: Record<ReportType, Array<{ value: string; label: string }>> = {
  peminjaman: [
    { value: '', label: 'Semua Status' },
    { value: 'menunggu', label: 'Menunggu' },
    { value: 'disetujui', label: 'Disetujui' },
    { value: 'ditolak', label: 'Ditolak' },
    { value: 'dibatalkan', label: 'Dibatalkan' },
    { value: 'selesai', label: 'Selesai' },
  ],
  penggunaan: [
    { value: '', label: 'Semua Status' },
    { value: 'berlangsung', label: 'Berlangsung' },
    { value: 'selesai', label: 'Selesai' },
  ],
  satpam: [
    { value: '', label: 'Semua Aktivitas' },
    { value: 'berhasil', label: 'Scan Berhasil' },
    { value: 'gagal', label: 'Scan Gagal' },
    { value: 'keluar', label: 'Jenis: Keluar' },
    { value: 'masuk', label: 'Jenis: Kembali' },
  ],
  perawatan: [
    { value: '', label: 'Semua Status' },
    { value: 'terjadwal', label: 'Terjadwal' },
    { value: 'berlangsung', label: 'Berlangsung' },
    { value: 'selesai', label: 'Selesai' },
  ],
  armada: [
    { value: '', label: 'Semua Status' },
    { value: 'tersedia', label: 'Tersedia' },
    { value: 'dipinjam', label: 'Sedang Dipinjam' },
    { value: 'perawatan', label: 'Dalam Perawatan' },
    { value: 'nonaktif', label: 'Nonaktif' },
  ],
};

function buildReportQueryString(params: ReportFilterParams): string {
  const sp = new URLSearchParams();
  sp.set('type', params.type);
  if (params.type !== 'armada') {
    if (params.startDate) sp.set('startDate', params.startDate);
    if (params.endDate) sp.set('endDate', params.endDate);
  }
  if (params.vehicleId) sp.set('vehicleId', params.vehicleId);
  if ((params.type === 'peminjaman' || params.type === 'penggunaan') && params.employee) {
    sp.set('employee', params.employee);
  }
  if (params.type === 'satpam' && params.officer) {
    sp.set('officer', params.officer);
  }
  if (params.status) sp.set('status', params.status);
  return sp.toString();
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function toneClass(tone?: 'green' | 'gold' | 'red' | 'neutral'): string {
  switch (tone) {
    case 'green':
      return 'text-kemenag-green-dark';
    case 'gold':
      return 'text-[#78590C]';
    case 'red':
      return 'text-danger';
    default:
      return 'text-light-on-surface';
  }
}

function StatusCellBadge({ value }: { value: string }) {
  const normalized = value.toLowerCase();
  if (
    normalized === 'disetujui' ||
    normalized === 'selesai' ||
    normalized === 'tersedia' ||
    normalized === 'berhasil' ||
    normalized === 'kembali'
  ) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-kemenag-green-tint text-kemenag-green-dark text-[11px] font-semibold whitespace-nowrap print:bg-transparent print:p-0 print:text-black">
        {value}
      </span>
    );
  }
  if (
    normalized === 'menunggu' ||
    normalized === 'berlangsung' ||
    normalized === 'sedang dipinjam' ||
    normalized === 'keluar' ||
    normalized === 'dibooking hari ini'
  ) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-kemenag-gold-soft text-[#78590C] text-[11px] font-semibold whitespace-nowrap print:bg-transparent print:p-0 print:text-black">
        {value}
      </span>
    );
  }
  if (
    normalized === 'ditolak' ||
    normalized === 'gagal' ||
    normalized === 'tidak valid' ||
    normalized === 'dalam perawatan'
  ) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-danger/10 text-danger text-[11px] font-semibold whitespace-nowrap print:bg-transparent print:p-0 print:text-black">
        {value}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-light-surface-container-low text-light-on-surface-variant text-[11px] font-semibold whitespace-nowrap print:bg-transparent print:p-0 print:text-black">
      {value}
    </span>
  );
}

function ReportDocumentBody({
  report,
  compact = false,
}: {
  report: ReportPayload;
  compact?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4 text-light-on-surface">
      {/* Kop Teks Instansi Resmi (tanpa logo palsu & tanpa tanda tangan pejabat) */}
      <div className="border-b-2 border-kemenag-green pb-3 flex flex-col gap-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="font-headline text-[13px] sm:text-[14px] font-bold uppercase tracking-wide text-kemenag-green">
              {report.institution}
            </p>
            <p className="text-[11px] sm:text-[12px] text-light-on-surface-variant">
              {report.systemName}
            </p>
          </div>
          <p className="text-[11px] text-light-on-surface-variant tabular-nums">
            Dibuat: {report.generatedAtLabel}
          </p>
        </div>
        <div className="h-[2px] w-36 bg-kemenag-gold mt-1" />
      </div>

      {/* Judul & Periode */}
      <div className="flex flex-col gap-1">
        <h2 className="font-headline text-[17px] sm:text-[20px] font-bold text-light-on-surface">
          {report.title}
        </h2>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-light-on-surface-variant">
          <span>
            <strong className="text-light-on-surface">Periode:</strong> {report.periodLabel}
          </span>
          <span>
            <strong className="text-light-on-surface">Filter:</strong> {report.appliedFilterSummary}
          </span>
          <span className="tabular-nums">
            <strong className="text-light-on-surface">Jumlah Baris:</strong> {report.rows.length}
          </span>
        </div>
      </div>

      {/* Ringkasan */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {report.summary.map((item) => (
          <div
            key={item.label}
            className="p-2.5 rounded-lg bg-light-surface border border-light-outline-variant/60 flex flex-col gap-0.5 print:bg-white"
          >
            <span className="text-[11px] text-light-on-surface-variant">{item.label}</span>
            <span
              className={`font-headline text-[18px] font-bold tabular-nums leading-tight ${toneClass(
                item.tone
              )}`}
            >
              {item.value}
            </span>
            {item.note && (
              <span className="text-[10px] text-light-on-surface-variant">{item.note}</span>
            )}
          </div>
        ))}
      </div>

      {/* Tabel Data */}
      <div className={compact ? 'overflow-x-auto' : 'overflow-x-auto hidden md:block print:block'}>
        <table className="w-full text-left border-collapse border border-light-outline-variant/60">
          <thead>
            <tr className="bg-kemenag-green text-white text-[12px] font-semibold">
              <th scope="col" className="px-2.5 py-2.5 w-10 text-center border-r border-white/15">
                No
              </th>
              {report.columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className="px-3 py-2.5 whitespace-nowrap border-r border-white/15 last:border-r-0"
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant/50 text-[12px]">
            {report.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={report.columns.length + 1}
                  className="px-4 py-10 text-center text-light-on-surface-variant bg-light-surface/40"
                >
                  Tidak ada data yang sesuai dengan filter laporan yang dipilih.
                </td>
              </tr>
            ) : (
              report.rows.map((row, idx) => (
                <tr key={idx} className={idx % 2 === 1 ? 'bg-light-surface/60' : 'bg-white'}>
                  <td className="px-2.5 py-2.5 text-center tabular-nums text-light-on-surface-variant border-r border-light-outline-variant/40 align-top">
                    {idx + 1}
                  </td>
                  {report.columns.map((col) => {
                    const val = row[col.key] ?? '-';
                    const isPlate = col.key === 'plate' && val !== '-';
                    const isBadge =
                      col.key === 'status' ||
                      col.key === 'result' ||
                      col.key === 'scanType';
                    return (
                      <td
                        key={col.key}
                        className="px-3 py-2.5 align-top border-r border-light-outline-variant/40 last:border-r-0"
                      >
                        {isPlate ? (
                          <>
                            <span className="print:hidden">
                              <PlateBadge plate={val} />
                            </span>
                            <span className="hidden print:inline font-mono font-semibold">
                              {val}
                            </span>
                          </>
                        ) : isBadge ? (
                          <StatusCellBadge value={val} />
                        ) : (
                          <span
                            className={
                              col.key === 'id' || col.key === 'vehicleCode'
                                ? 'font-mono text-[11px] text-light-primary font-semibold whitespace-nowrap'
                                : col.key === 'cost'
                                ? 'tabular-nums whitespace-nowrap'
                                : 'leading-snug'
                            }
                          >
                            {val}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards (layar saja, tersembunyi saat cetak) */}
      {!compact && (
        <div className="md:hidden print:hidden flex flex-col gap-3">
          {report.rows.length === 0 ? (
            <div className="p-6 rounded-xl border border-light-outline-variant/60 bg-light-surface/40 text-center text-[13px] text-light-on-surface-variant">
              Tidak ada data yang sesuai dengan filter laporan yang dipilih.
            </div>
          ) : (
            report.rows.map((row, idx) => (
              <article
                key={idx}
                className="p-3.5 rounded-xl border border-light-outline-variant/60 bg-white flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-light-outline-variant/40">
                  <span className="text-[11px] font-mono font-semibold text-light-primary">
                    #{idx + 1}
                    {row.id ? ` · ${row.id}` : row.vehicleCode ? ` · ${row.vehicleCode}` : ''}
                  </span>
                  {row.status && <StatusCellBadge value={row.status} />}
                  {!row.status && row.result && <StatusCellBadge value={row.result} />}
                </div>
                <dl className="grid grid-cols-1 gap-1.5 text-[12px]">
                  {report.columns
                    .filter((c) => c.key !== 'status' && c.key !== 'id' && c.key !== 'vehicleCode')
                    .map((col) => (
                      <div key={col.key} className="flex items-start justify-between gap-3">
                        <dt className="text-light-on-surface-variant shrink-0">{col.label}</dt>
                        <dd className="text-right font-medium text-light-on-surface">
                          {col.key === 'plate' && (row[col.key] ?? '-') !== '-' ? (
                            <PlateBadge plate={row[col.key]} />
                          ) : (
                            row[col.key] ?? '-'
                          )}
                        </dd>
                      </div>
                    ))}
                </dl>
              </article>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export function LaporanBastPage({ onNavigate }: { onNavigate: (route: AdminRoute) => void }) {
  const [appliedFilters, setAppliedFilters] = useState<ReportFilterParams>({
    type: 'peminjaman',
  });
  const [draftFilters, setDraftFilters] = useState<ReportFilterParams>({
    type: 'peminjaman',
  });

  const [report, setReport] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'pdf' | 'xlsx' | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const fetchReport = useCallback(async (params: ReportFilterParams) => {
    setLoading(true);
    setError(null);
    try {
      const qs = buildReportQueryString(params);
      const data = await apiRequest<ReportPayload>(`/api/reports?${qs}`);
      setReport(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat data laporan dari server.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchReport(appliedFilters);
  }, [appliedFilters, fetchReport]);

  const handleSelectReportType = (nextType: ReportType) => {
    setValidationError(null);
    const next: ReportFilterParams = {
      type: nextType,
      startDate: nextType === 'armada' ? undefined : draftFilters.startDate,
      endDate: nextType === 'armada' ? undefined : draftFilters.endDate,
      vehicleId: draftFilters.vehicleId,
      employee: undefined,
      officer: undefined,
      status: undefined,
    };
    setDraftFilters(next);
    setAppliedFilters(next);
  };

  const handleApplyFilter = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (
      draftFilters.type !== 'armada' &&
      draftFilters.startDate &&
      draftFilters.endDate &&
      draftFilters.startDate > draftFilters.endDate
    ) {
      setValidationError('Tanggal awal tidak boleh lebih lambat daripada tanggal akhir.');
      return;
    }

    setAppliedFilters({ ...draftFilters });
  };

  const handleResetFilter = () => {
    setValidationError(null);
    const reset: ReportFilterParams = { type: draftFilters.type };
    setDraftFilters(reset);
    setAppliedFilters(reset);
  };

  const handleDownload = async (format: 'pdf' | 'xlsx') => {
    if (exporting) return;
    setExporting(format);
    setError(null);
    try {
      const qs = buildReportQueryString(appliedFilters);
      const path = `/api/reports/export.${format}?${qs}`;
      const { blob, filename } = await apiFetchBlob(path);
      const fallbackName = `SIPKD-Laporan-${appliedFilters.type}-${new Date()
        .toISOString()
        .slice(0, 10)}.${format}`;
      triggerBlobDownload(blob, filename || fallbackName);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Gagal mengunduh berkas ${format.toUpperCase()} laporan.`
      );
    } finally {
      setExporting(null);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const chartMax = useMemo(() => {
    if (!report?.chart || report.chart.items.length === 0) return 1;
    return Math.max(1, ...report.chart.items.map((i) => i.value));
  }, [report?.chart]);

  const statusOptions = STATUS_OPTIONS_BY_TYPE[draftFilters.type];
  const showDateFilter = draftFilters.type !== 'armada';
  const showEmployeeFilter =
    draftFilters.type === 'peminjaman' || draftFilters.type === 'penggunaan';
  const showOfficerFilter = draftFilters.type === 'satpam';

  return (
    <AdminLayout
      activeRoute="laporan"
      onNavigate={onNavigate}
      breadcrumb="Laporan"
      headerTitle="Laporan & Rekapitulasi Data"
      headerMeta="Laporan peminjaman, penggunaan kendaraan, aktivitas Satpam, perawatan, dan armada berbasis data database."
      headerActions={
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            disabled={!report || loading}
            onClick={() => setPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] border border-light-outline-variant bg-white text-light-on-surface hover:bg-light-surface text-[13px] font-medium disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-4 h-4" />
            <span>Pratinjau</span>
          </button>

          <button
            type="button"
            disabled={!report || loading}
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] border border-light-outline-variant bg-white text-light-on-surface hover:bg-light-surface text-[13px] font-medium disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak</span>
          </button>

          <button
            type="button"
            disabled={!report || loading || exporting !== null}
            onClick={() => void handleDownload('pdf')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-kemenag-green-dark text-white hover:bg-kemenag-green text-[13px] font-medium disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            {exporting === 'pdf' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileDown className="w-4 h-4" />
            )}
            <span>Unduh PDF</span>
          </button>

          <button
            type="button"
            disabled={!report || loading || exporting !== null}
            onClick={() => void handleDownload('xlsx')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-light-primary text-white hover:bg-kemenag-green-dark text-[13px] font-medium shadow-sm disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            {exporting === 'xlsx' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="w-4 h-4" />
            )}
            <span>Unduh Excel</span>
          </button>
        </div>
      }
    >
      {/* Tabs 5 Jenis Laporan */}
      <nav
        aria-label="Jenis Laporan"
        className="bg-white border border-light-outline-variant/60 rounded-xl p-1.5 flex items-center gap-1 overflow-x-auto no-scrollbar no-print"
      >
        {REPORT_TYPES.map((item) => {
          const Icon = item.icon;
          const active = appliedFilters.type === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectReportType(item.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                active
                  ? 'bg-kemenag-green text-white shadow-xs'
                  : 'text-light-on-surface-variant hover:bg-light-surface hover:text-light-on-surface'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Form Filter Laporan */}
      <form
        onSubmit={handleApplyFilter}
        className="bg-white border border-light-outline-variant/60 rounded-xl p-4 flex flex-col gap-3 no-print"
      >
        <div className="flex items-center gap-2 text-[13px] font-semibold text-light-on-surface">
          <Filter className="w-4 h-4 text-kemenag-green" />
          <span>Filter Laporan</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          {/* Jenis Laporan */}
          <label className="flex flex-col gap-1 text-[12px] text-light-on-surface-variant">
            <span className="font-medium text-light-on-surface">Jenis Laporan</span>
            <select
              value={draftFilters.type}
              onChange={(e) => handleSelectReportType(e.target.value as ReportType)}
              className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none cursor-pointer"
            >
              {REPORT_TYPES.map((rt) => (
                <option key={rt.id} value={rt.id}>
                  {rt.label}
                </option>
              ))}
            </select>
          </label>

          {/* Tanggal Awal */}
          {showDateFilter && (
            <label className="flex flex-col gap-1 text-[12px] text-light-on-surface-variant">
              <span className="font-medium text-light-on-surface">Tanggal Mulai</span>
              <input
                type="date"
                value={draftFilters.startDate || ''}
                onChange={(e) =>
                  setDraftFilters((prev) => ({
                    ...prev,
                    startDate: e.target.value || undefined,
                  }))
                }
                className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              />
            </label>
          )}

          {/* Tanggal Akhir */}
          {showDateFilter && (
            <label className="flex flex-col gap-1 text-[12px] text-light-on-surface-variant">
              <span className="font-medium text-light-on-surface">Tanggal Akhir</span>
              <input
                type="date"
                value={draftFilters.endDate || ''}
                min={draftFilters.startDate || undefined}
                onChange={(e) =>
                  setDraftFilters((prev) => ({
                    ...prev,
                    endDate: e.target.value || undefined,
                  }))
                }
                className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              />
            </label>
          )}

          {/* Kendaraan */}
          <label className="flex flex-col gap-1 text-[12px] text-light-on-surface-variant">
            <span className="font-medium text-light-on-surface">Kendaraan</span>
            <select
              value={draftFilters.vehicleId || ''}
              onChange={(e) =>
                setDraftFilters((prev) => ({
                  ...prev,
                  vehicleId: e.target.value || undefined,
                }))
              }
              className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none cursor-pointer"
            >
              <option value="">Semua Kendaraan</option>
              {(report?.filterOptions.vehicles ?? []).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>

          {/* Pegawai (Peminjaman & Penggunaan) */}
          {showEmployeeFilter && (
            <label className="flex flex-col gap-1 text-[12px] text-light-on-surface-variant">
              <span className="font-medium text-light-on-surface">Pegawai</span>
              <select
                value={draftFilters.employee || ''}
                onChange={(e) =>
                  setDraftFilters((prev) => ({
                    ...prev,
                    employee: e.target.value || undefined,
                  }))
                }
                className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none cursor-pointer"
              >
                <option value="">Semua Pegawai</option>
                {(report?.filterOptions.employees ?? []).map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {/* Satpam (Aktivitas Satpam) */}
          {showOfficerFilter && (
            <label className="flex flex-col gap-1 text-[12px] text-light-on-surface-variant">
              <span className="font-medium text-light-on-surface">Satpam</span>
              <select
                value={draftFilters.officer || ''}
                onChange={(e) =>
                  setDraftFilters((prev) => ({
                    ...prev,
                    officer: e.target.value || undefined,
                  }))
                }
                className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none cursor-pointer"
              >
                <option value="">Semua Satpam</option>
                {(report?.filterOptions.officers ?? []).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          {/* Status */}
          <label className="flex flex-col gap-1 text-[12px] text-light-on-surface-variant">
            <span className="font-medium text-light-on-surface">Status</span>
            <select
              value={draftFilters.status || ''}
              onChange={(e) =>
                setDraftFilters((prev) => ({
                  ...prev,
                  status: e.target.value || undefined,
                }))
              }
              className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none cursor-pointer"
            >
              {statusOptions.map((opt) => (
                <option key={opt.value || 'all'} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {validationError && (
          <div
            role="alert"
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-danger/10 border border-danger/25 text-danger text-[12px]"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-light-outline-variant/40">
          <button
            type="button"
            onClick={handleResetFilter}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-light-outline-variant bg-white text-light-on-surface hover:bg-light-surface text-[13px] font-medium cursor-pointer transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Filter</span>
          </button>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-light-primary text-white hover:bg-kemenag-green-dark text-[13px] font-medium disabled:opacity-60 cursor-pointer transition-colors"
          >
            <Filter className="w-4 h-4" />
            <span>Terapkan Filter</span>
          </button>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="no-print flex items-center gap-2 px-4 py-3 rounded-xl bg-danger/10 border border-danger/25 text-danger text-[13px]"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Grafik Berbasis Data Real (hanya muncul bila ada data) */}
      {!loading && report && report.chart && report.rows.length > 0 && (
        <section className="bg-white border border-light-outline-variant/60 rounded-xl p-4 sm:p-5 flex flex-col gap-3 no-print">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-kemenag-green" />
            <h2 className="font-headline text-[14px] font-semibold text-light-on-surface">
              {report.chart.title}
            </h2>
          </div>

          <div className="flex flex-col gap-2.5">
            {report.chart.items.map((item) => {
              const pct = Math.round((item.value / Math.max(1, report.rows.length)) * 100);
              const widthPct = Math.max(4, Math.round((item.value / chartMax) * 100));
              return (
                <div key={item.label} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-medium text-light-on-surface">{item.label}</span>
                    <span className="tabular-nums text-light-on-surface-variant">
                      <strong className="text-light-on-surface">{item.value}</strong> ({pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-light-surface-container-low overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${widthPct}%`, backgroundColor: item.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Lembar Laporan Utama (Layar & Cetak) */}
      <section className="print-only-sheet bg-white border border-light-outline-variant/60 rounded-xl p-4 sm:p-6">
        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-[13px] text-light-on-surface-variant">
            <Loader2 className="w-4 h-4 animate-spin text-kemenag-green" />
            <span>Memuat laporan dari database...</span>
          </div>
        ) : report ? (
          <ReportDocumentBody report={report} />
        ) : (
          <div className="py-10 text-center text-[13px] text-light-on-surface-variant">
            Data laporan belum tersedia.
          </div>
        )}
      </section>

      {/* Modal Pratinjau Laporan Resmi */}
      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Pratinjau Laporan"
        subtitle={report ? `${report.institution} · ${report.periodLabel}` : undefined}
        maxWidth="max-w-5xl"
      >
        {report && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-end gap-2 pb-3 border-b border-light-outline-variant/50 no-print">
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-light-on-surface hover:bg-light-surface text-[12px] font-medium cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak</span>
              </button>
              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => void handleDownload('pdf')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-kemenag-green-dark text-white hover:bg-kemenag-green text-[12px] font-medium disabled:opacity-50 cursor-pointer"
              >
                {exporting === 'pdf' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileDown className="w-3.5 h-3.5" />
                )}
                <span>Unduh PDF</span>
              </button>
              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => void handleDownload('xlsx')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-light-primary text-white hover:bg-kemenag-green-dark text-[12px] font-medium disabled:opacity-50 cursor-pointer"
              >
                {exporting === 'xlsx' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                )}
                <span>Unduh Excel</span>
              </button>
            </div>

            <div className="p-4 sm:p-6 rounded-xl border border-light-outline-variant/60 bg-white max-h-[65vh] overflow-y-auto">
              <ReportDocumentBody report={report} compact />
            </div>
          </div>
        )}
      </Modal>
    </AdminLayout>
  );
}
