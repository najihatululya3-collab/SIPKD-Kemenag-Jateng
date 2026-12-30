import React, { useMemo, useState } from 'react';
import { Ban, Eye, Plus, Search } from 'lucide-react';
import { useSipkd } from '../context/SipkdContext';
import { AdminRoute, RequestStatus } from '../types';
import { AdminLayout } from './AdminLayout';
import { Modal, PlateBadge, RequestStatusLabel } from './ui';
import { QuickLoanModal } from './QuickLoanModal';

type FilterKey = 'all' | RequestStatus;

export function PengajuanMasukPage({ onNavigate }: { onNavigate: (route: AdminRoute) => void }) {
  const { requests, approveRequest, rejectRequest, cancelRequest } = useSipkd();
  const [filter, setFilter] = useState<FilterKey>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(requests[0]?.id ?? '');
  const [note, setNote] = useState('');
  const [driverNameInput, setDriverNameInput] = useState('');
  const [quickLoanOpen, setQuickLoanOpen] = useState(false);

  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const counts = useMemo(
    () => ({
      all: requests.length,
      menunggu: requests.filter((r) => r.status === 'menunggu').length,
      disetujui: requests.filter((r) => r.status === 'disetujui').length,
      ditolak: requests.filter((r) => r.status === 'ditolak').length,
      selesai: requests.filter((r) => r.status === 'selesai').length,
    }),
    [requests]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((item) => {
      const matchStatus = filter === 'all' || item.status === filter;
      const matchQuery =
        !q ||
        item.employeeName.toLowerCase().includes(q) ||
        item.nip.includes(q) ||
        item.bidang.toLowerCase().includes(q) ||
        item.destination.toLowerCase().includes(q) ||
        (item.keperluan || '').toLowerCase().includes(q) ||
        item.plate.toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });
  }, [requests, filter, search]);

  const selected =
    filtered.find((r) => r.id === selectedId) ?? filtered[0] ?? requests[0] ?? null;

  const tabs: { key: FilterKey; label: string }[] = [
    { key: 'all', label: `Semua (${counts.all})` },
    { key: 'menunggu', label: `Menunggu Persetujuan (${counts.menunggu})` },
    { key: 'disetujui', label: `Disetujui (${counts.disetujui})` },
    { key: 'ditolak', label: `Ditolak (${counts.ditolak})` },
    { key: 'selesai', label: `Selesai (${counts.selesai})` },
  ];

  const handleApprove = async (id: string) => {
    const target = requests.find((r) => r.id === id);
    const driverPayload =
      target?.needsDriver || driverNameInput.trim() ? driverNameInput.trim() : undefined;
    const ok = await approveRequest(id, note.trim() || undefined, driverPayload);
    if (ok) {
      setSelectedId(id);
      setNote('');
      setDriverNameInput('');
    }
  };

  const openRejectModal = (id: string) => {
    setRejectTargetId(id);
    setRejectReason(note.trim());
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTargetId || rejectReason.trim().length < 3) return;
    const ok = await rejectRequest(rejectTargetId, rejectReason.trim());
    if (ok) {
      setSelectedId(rejectTargetId);
      setRejectTargetId(null);
      setRejectReason('');
      setNote('');
    }
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTargetId || cancelReason.trim().length < 3) return;
    const ok = await cancelRequest(cancelTargetId, cancelReason.trim());
    if (ok) {
      setCancelTargetId(null);
      setCancelReason('');
    }
  };

  return (
    <AdminLayout
      activeRoute="pengajuan"
      onNavigate={onNavigate}
      breadcrumb="Pengajuan Peminjaman"
      headerTitle="Verifikasi Pengajuan Peminjaman"
      headerMeta="Pengajuan dilakukan melalui formulir online minimal 7 hari kalender sebelum mulai"
      headerActions={
        <button
          type="button"
          onClick={() => setQuickLoanOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[10px] bg-light-primary text-white text-[13px] font-medium shadow-sm hover:bg-kemenag-green-dark transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Catat Peminjaman</span>
        </button>
      }
    >
      {/* Filter & Search Bar */}
      <section className="bg-white border border-light-outline-variant/60 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter Status Pengajuan">
          {tabs.map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.key)}
                className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                  active
                    ? 'bg-light-primary text-white'
                    : 'bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari pegawai, NIP, tujuan, plat..."
            aria-label="Cari pengajuan"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] text-light-on-surface placeholder:text-light-on-surface-variant/70 focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
          />
        </div>
      </section>

      {/* Split Grid: List + Detail Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_380px] gap-5 items-start">
        <section className="bg-white border border-light-outline-variant/60 rounded-xl overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-10 text-center text-[14px] text-light-on-surface-variant">
              Tidak ada pengajuan yang cocok dengan filter pencarian.
            </div>
          ) : (
            <div className="divide-y divide-light-outline-variant/40">
              {filtered.map((item) => {
                const isSelected = selected?.id === item.id;
                return (
                  <article
                    key={item.id}
                    onClick={() => setSelectedId(item.id)}
                    className={`p-4 transition-colors cursor-pointer ${
                      isSelected ? 'bg-kemenag-green-tint/40' : 'hover:bg-light-surface/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex flex-col gap-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
                            #{item.id}
                          </span>
                          <RequestStatusLabel status={item.status} />
                        </div>
                        <h2 className="font-headline text-[16px] font-semibold text-light-on-surface">
                          {item.employeeName}
                        </h2>
                        <p className="text-[12px] text-light-on-surface-variant">
                          {item.bidang} · {item.destination}
                        </p>
                      </div>

                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <PlateBadge plate={item.plate} />
                        <span className="text-[12px] text-light-on-surface-variant tabular-nums">
                          {item.scheduleLabel}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 pt-3 border-t border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[12px] text-light-on-surface-variant">
                        Kendaraan:{' '}
                        <strong className="font-medium text-light-on-surface">
                          {item.vehicleName}
                        </strong>
                      </span>
                      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => setSelectedId(item.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-white text-light-on-surface hover:bg-light-surface-container-low text-[12px] font-medium cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Detail</span>
                        </button>
                        {item.status === 'menunggu' && (
                          <>
                            <button
                              type="button"
                              onClick={() => openRejectModal(item.id)}
                              className="px-2.5 py-1.5 rounded-md border border-error/40 bg-white text-error hover:bg-error hover:text-white text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                            >
                              Tolak
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleApprove(item.id)}
                              className="px-3 py-1.5 rounded-md bg-light-primary text-white hover:bg-kemenag-green-dark text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                            >
                              Setujui
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Detail Panel */}
        <aside className="bg-white border border-light-outline-variant/60 rounded-xl p-5 flex flex-col gap-4 sticky top-0">
          <div className="flex items-center justify-between border-b border-light-outline-variant/50 pb-3">
            <h2 className="font-headline text-[16px] font-semibold text-light-on-surface">
              Detail Pengajuan
            </h2>
            {selected && (
              <span className="font-mono text-[12px] text-light-primary tabular-nums">
                #{selected.id}
              </span>
            )}
          </div>

          {selected ? (
            <>
              <div className="flex flex-col gap-2 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-light-on-surface-variant">Status</span>
                  <RequestStatusLabel status={selected.status} />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-light-on-surface-variant">Pemohon</span>
                  <span className="font-medium text-light-on-surface text-right">
                    {selected.employeeName}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-light-on-surface-variant">NIP</span>
                  <span className="font-mono text-[12px] text-light-on-surface tabular-nums">
                    {selected.nip}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-light-on-surface-variant">Unit Kerja</span>
                  <span className="text-light-on-surface text-right">{selected.bidang}</span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-light-surface border border-light-outline-variant/50 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-light-on-surface">
                    {selected.vehicleName}
                  </span>
                  <PlateBadge plate={selected.plate} />
                </div>
                <p className="text-[12px] text-light-on-surface-variant tabular-nums">
                  {selected.scheduleLabel}
                </p>
                <div className="pt-1.5 border-t border-light-outline-variant/40 text-[12px] flex flex-col gap-1">
                  <span className="text-light-on-surface">
                    <strong>Tujuan:</strong> {selected.destination}
                  </span>
                  <span className="text-light-on-surface-variant">
                    <strong>Keperluan:</strong> {selected.keperluan || selected.destination}
                  </span>
                  <span className="text-light-on-surface-variant">
                    <strong>Sopir:</strong>{' '}
                    {selected.needsDriver
                      ? selected.driverName
                        ? `Dengan Sopir (${selected.driverName})`
                        : 'Dengan Sopir (Belum ditugaskan)'
                      : 'Tanpa Sopir'}
                  </span>
                </div>
              </div>

              {selected.status === 'ditolak' && (selected.rejectionReason || selected.adminNote) ? (
                <div className="p-3 rounded-lg bg-danger/10 border border-danger/25 text-[12px] text-danger">
                  <strong>Alasan Penolakan:</strong> {selected.rejectionReason || selected.adminNote}
                </div>
              ) : selected.adminNote ? (
                <div className="p-3 rounded-lg bg-kemenag-green-tint/60 text-[12px] text-kemenag-green-dark">
                  <strong>Catatan Admin:</strong> {selected.adminNote}
                </div>
              ) : null}

              {selected.status === 'dibatalkan' && selected.cancellationReason && (
                <div className="p-3 rounded-lg bg-danger/10 border border-danger/25 text-[12px] text-danger">
                  <strong>Alasan Pembatalan:</strong> {selected.cancellationReason}
                </div>
              )}

              {selected.status === 'menunggu' && (
                <>
                  {selected.needsDriver && (
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="nama-sopir" className="text-[12px] font-medium text-light-on-surface">
                        Nama Sopir Ditugaskan (Opsional)
                      </label>
                      <input
                        id="nama-sopir"
                        type="text"
                        value={driverNameInput}
                        onChange={(e) => setDriverNameInput(e.target.value)}
                        placeholder="Contoh: Slamet Riyadi"
                        className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                      />
                    </div>
                  )}
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="catatan-admin" className="text-[12px] font-medium text-light-on-surface">
                      Catatan Verifikator
                    </label>
                    <textarea
                      id="catatan-admin"
                      rows={2}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Tambahkan catatan (opsional)..."
                      className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => openRejectModal(selected.id)}
                      className="py-2 rounded-lg border border-danger text-danger text-[13px] font-medium hover:bg-danger hover:text-white transition-colors cursor-pointer"
                    >
                      Tolak
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleApprove(selected.id)}
                      className="py-2 rounded-lg bg-light-primary text-white text-[13px] font-medium hover:bg-kemenag-green-dark transition-colors cursor-pointer"
                    >
                      Setujui
                    </button>
                  </div>
                </>
              )}

              {(selected.status === 'menunggu' || selected.status === 'disetujui') && (
                <button
                  type="button"
                  onClick={() => {
                    setCancelTargetId(selected.id);
                    setCancelReason('');
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-light-outline-variant text-[12px] font-medium text-light-on-surface-variant hover:border-danger hover:text-danger transition-colors cursor-pointer"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>Batalkan Pengajuan</span>
                </button>
              )}
            </>
          ) : (
            <p className="text-[13px] text-light-on-surface-variant">
              Pilih pengajuan untuk melihat detail.
            </p>
          )}
        </aside>
      </div>

      <QuickLoanModal open={quickLoanOpen} onClose={() => setQuickLoanOpen(false)} />

      <Modal
        open={Boolean(cancelTargetId)}
        onClose={() => setCancelTargetId(null)}
        title={`Batalkan Pengajuan #${cancelTargetId ?? ''}`}
        subtitle="Status pengajuan akan diubah menjadi Dibatalkan"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleConfirmCancel} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-light-on-surface">
              Alasan Pembatalan
            </span>
            <textarea
              required
              minLength={3}
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Contoh: Agenda dinas ditunda / perubahan jadwal."
              className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </label>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setCancelTargetId(null)}
              className="px-4 py-2 rounded-lg border border-light-outline-variant text-[13px] font-medium cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-danger text-white text-[13px] font-medium hover:opacity-90 cursor-pointer"
            >
              Konfirmasi Batalkan
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(rejectTargetId)}
        onClose={() => setRejectTargetId(null)}
        title={`Tolak Pengajuan #${rejectTargetId ?? ''}`}
        subtitle="Alasan penolakan wajib diisi dan akan ditampilkan pada riwayat peminjaman Pegawai"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleConfirmReject} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-light-on-surface">
              Alasan Penolakan <span className="text-danger">*</span>
            </span>
            <textarea
              required
              minLength={3}
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Contoh: Kendaraan sudah terjadwal untuk agenda pimpinan atau perawatan."
              className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </label>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectTargetId(null)}
              className="px-4 py-2 rounded-lg border border-light-outline-variant text-[13px] font-medium cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={rejectReason.trim().length < 3}
              className="px-4 py-2 rounded-lg bg-danger text-white text-[13px] font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              Konfirmasi Tolak
            </button>
          </div>
        </form>
      </Modal>
    </AdminLayout>
  );
}
