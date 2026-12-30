import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  CalendarPlus,
  Clock,
  Eye,
  History,
  Loader2,
  MapPin,
} from 'lucide-react';
import { useSipkd } from '../../context/SipkdContext';
import { PegawaiLoanRequest, PegawaiRoute } from '../../types';
import { Modal, PlateBadge, RequestStatusLabel } from '../ui';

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

export function PegawaiRiwayatView({
  onNavigate,
}: {
  onNavigate: (route: PegawaiRoute) => void;
}) {
  const { pegawaiRequests, cancelPegawaiRequest } = useSipkd();
  const [activeTab, setActiveTab] = useState<'aktif' | 'riwayat'>('aktif');
  const [detailTarget, setDetailTarget] = useState<PegawaiLoanRequest | null>(null);
  const [cancelTarget, setCancelTarget] = useState<PegawaiLoanRequest | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const activeRequests = useMemo(
    () => pegawaiRequests.filter((r) => r.status === 'menunggu' || r.status === 'disetujui'),
    [pegawaiRequests]
  );

  const historyRequests = useMemo(
    () =>
      pegawaiRequests.filter(
        (r) => r.status === 'selesai' || r.status === 'ditolak' || r.status === 'dibatalkan'
      ),
    [pegawaiRequests]
  );

  const visibleList = activeTab === 'aktif' ? activeRequests : historyRequests;

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget || cancelReason.trim().length < 3) return;
    setCancelling(true);
    const ok = await cancelPegawaiRequest(cancelTarget.id, cancelReason.trim());
    setCancelling(false);
    if (ok) {
      setCancelTarget(null);
      setCancelReason('');
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[22px] sm:text-[24px] font-bold text-light-on-surface">
            Status &amp; Riwayat Peminjaman
          </h1>
          <p className="text-[13px] text-light-on-surface-variant mt-0.5">
            Menampilkan seluruh pengajuan dan riwayat peminjaman milik akun Anda sendiri.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-xl bg-white border border-light-outline-variant/60">
            <button
              type="button"
              onClick={() => setActiveTab('aktif')}
              className={`px-3.5 py-2 rounded-lg text-[12px] font-semibold transition-colors cursor-pointer tabular-nums ${
                activeTab === 'aktif'
                  ? 'bg-kemenag-green text-white'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              Aktif ({activeRequests.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('riwayat')}
              className={`px-3.5 py-2 rounded-lg text-[12px] font-semibold transition-colors cursor-pointer tabular-nums ${
                activeTab === 'riwayat'
                  ? 'bg-kemenag-green text-white'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              Riwayat ({historyRequests.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('ajukan')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-light-primary text-white text-[12px] font-semibold hover:bg-kemenag-green-dark cursor-pointer whitespace-nowrap"
          >
            <CalendarPlus className="w-4 h-4" />
            <span>Ajukan Baru</span>
          </button>
        </div>
      </div>

      {visibleList.length === 0 ? (
        <section className="bg-white border border-light-outline-variant/60 rounded-2xl p-10 text-center flex flex-col items-center gap-2">
          <History className="w-8 h-8 text-light-on-surface-variant/50" />
          <p className="text-[15px] font-semibold text-light-on-surface">
            {activeTab === 'aktif'
              ? 'Belum Ada Pengajuan Aktif'
              : 'Belum Ada Riwayat Peminjaman'}
          </p>
          <p className="text-[13px] text-light-on-surface-variant max-w-md">
            {activeTab === 'aktif'
              ? 'Ajukan peminjaman kendaraan dinas melalui formulir online.'
              : 'Peminjaman yang selesai, ditolak, atau dibatalkan akan tampil di sini.'}
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {visibleList.map((req) => (
            <article
              key={req.id}
              className="bg-white border border-light-outline-variant/60 rounded-2xl p-5 flex flex-col gap-3.5 shadow-[0_2px_10px_rgba(0,33,14,0.03)]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[12px] font-semibold text-light-primary tabular-nums">
                      #{req.id}
                    </span>
                    <RequestStatusLabel status={req.status} />
                  </div>
                  <h2 className="font-headline text-[16px] font-bold text-light-on-surface mt-1">
                    {req.vehicleName}
                  </h2>
                  <div className="text-[11px] text-light-on-surface-variant mt-0.5 tabular-nums">
                    Diajukan: {formatDateTimeWib(req.createdAt)}
                  </div>
                </div>
                <PlateBadge plate={req.plate} />
              </div>

              <div className="flex flex-col gap-1.5 text-[12px] text-light-on-surface-variant">
                <span className="flex items-center gap-1.5 text-light-on-surface font-medium">
                  <MapPin className="w-3.5 h-3.5 text-kemenag-green shrink-0" />
                  {req.destination}
                </span>
                {req.keperluan && req.keperluan !== req.destination && (
                  <p className="text-[12px] text-light-on-surface-variant line-clamp-2 pl-5">
                    Keperluan: {req.keperluan}
                  </p>
                )}
                <p className="text-[12px] text-light-on-surface-variant pl-5">
                  Sopir:{' '}
                  <strong className="font-medium text-light-on-surface">
                    {req.needsDriver
                      ? req.driverName
                        ? `Dengan Sopir (${req.driverName})`
                        : 'Dengan Sopir (Menunggu penugasan)'
                      : 'Tanpa Sopir'}
                  </strong>
                </p>
                <div className="mt-1 grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2.5 rounded-xl bg-light-surface/70 border border-light-outline-variant/40">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-light-on-surface-variant block">
                      Mulai Pinjam
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-light-on-surface tabular-nums">
                      {formatDateTimeWib(req.startDatetime)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-light-on-surface-variant block">
                      Pengembalian
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-light-on-surface tabular-nums">
                      {formatDateTimeWib(req.endDatetime)}
                    </span>
                  </div>
                </div>
              </div>

              {req.status === 'ditolak' && (req.rejectionReason || req.adminNote) && (
                <div className="p-3 rounded-xl bg-danger/10 border border-danger/25 text-[12px] text-danger">
                  <strong>Alasan Penolakan:</strong> {req.rejectionReason || req.adminNote}
                </div>
              )}

              {(req.gateCheckoutTime || req.gateCheckinTime) && (
                <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-light-surface border border-light-outline-variant/40 text-[12px]">
                  <div className="flex items-start gap-1.5">
                    <ArrowUpRight className="w-4 h-4 text-kemenag-gold shrink-0 mt-0.5" />
                    <div>
                      <span className="text-[11px] text-light-on-surface-variant block">
                        Waktu Keluar (Scan)
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-light-on-surface tabular-nums">
                        {req.gateCheckoutTime || '-'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <ArrowDownLeft className="w-4 h-4 text-kemenag-green shrink-0 mt-0.5" />
                    <div>
                      <span className="text-[11px] text-light-on-surface-variant block">
                        Waktu Kembali (Scan)
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-light-on-surface tabular-nums">
                        {req.gateCheckinTime || '-'}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-auto pt-2 border-t border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setDetailTarget(req)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-light-outline-variant text-[12px] font-semibold text-light-on-surface hover:bg-light-surface cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 text-kemenag-green" />
                  <span>Detail Peminjaman</span>
                </button>

                {(req.status === 'menunggu' || (req.status === 'disetujui' && !req.hasCheckedOut)) && (
                  <button
                    type="button"
                    onClick={() => {
                      setCancelTarget(req);
                      setCancelReason('');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-danger/40 text-danger hover:bg-danger hover:text-white text-[12px] font-semibold transition-colors cursor-pointer"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>Batalkan</span>
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Modal Detail Peminjaman */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={`Detail Peminjaman · #${detailTarget?.id || ''}`}
        subtitle={detailTarget ? `${detailTarget.vehicleName} (${detailTarget.plate})` : ''}
        maxWidth="max-w-lg"
      >
        {detailTarget && (
          <div className="flex flex-col gap-3.5 text-[13px]">
            <div className="flex items-center justify-between">
              <span className="text-light-on-surface-variant">Status Persetujuan</span>
              <RequestStatusLabel status={detailTarget.status} />
            </div>
            <div className="p-3.5 rounded-xl bg-light-surface border border-light-outline-variant/50 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-light-on-surface">
                  {detailTarget.vehicleName}
                </span>
                <PlateBadge plate={detailTarget.plate} />
              </div>
              <span className="inline-flex items-center gap-1.5 text-[12px] text-light-on-surface-variant tabular-nums">
                <Clock className="w-3.5 h-3.5" />
                {detailTarget.scheduleLabel}
              </span>
            </div>
            <div className="flex flex-col gap-2">
              <div className="flex justify-between gap-3">
                <span className="text-light-on-surface-variant">Nomor Pengajuan</span>
                <span className="font-mono text-[12px] font-semibold text-light-primary">
                  #{detailTarget.id}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-light-on-surface-variant">Tanggal Pengajuan</span>
                <span className="font-mono text-[12px] text-light-on-surface tabular-nums">
                  {formatDateTimeWib(detailTarget.createdAt)}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-light-on-surface-variant">Mulai Peminjaman</span>
                <span className="font-mono text-[12px] text-light-on-surface tabular-nums">
                  {formatDateTimeWib(detailTarget.startDatetime)}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-light-on-surface-variant">Pengembalian</span>
                <span className="font-mono text-[12px] text-light-on-surface tabular-nums">
                  {formatDateTimeWib(detailTarget.endDatetime)}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-light-on-surface-variant">Tujuan</span>
                <span className="font-medium text-light-on-surface text-right">
                  {detailTarget.destination}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-light-on-surface-variant">Keperluan</span>
                <span className="text-light-on-surface text-right max-w-[260px]">
                  {detailTarget.keperluan || detailTarget.destination}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-light-on-surface-variant">Sopir</span>
                <span className="text-light-on-surface text-right font-medium">
                  {detailTarget.needsDriver
                    ? detailTarget.driverName
                      ? `Dengan Sopir (${detailTarget.driverName})`
                      : 'Dengan Sopir (Belum ditugaskan)'
                    : 'Tanpa Sopir'}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-light-on-surface-variant">Waktu Keluar (Scan)</span>
                <span className="font-mono text-[12px] text-light-on-surface tabular-nums">
                  {detailTarget.gateCheckoutTime || '-'}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-light-on-surface-variant">Waktu Kembali (Scan)</span>
                <span className="font-mono text-[12px] text-light-on-surface tabular-nums">
                  {detailTarget.gateCheckinTime || '-'}
                </span>
              </div>
            </div>
            {detailTarget.status === 'ditolak' && (detailTarget.rejectionReason || detailTarget.adminNote) ? (
              <div className="p-3 rounded-lg bg-danger/10 border border-danger/25 text-danger text-[12px]">
                <strong>Alasan Penolakan:</strong> {detailTarget.rejectionReason || detailTarget.adminNote}
              </div>
            ) : detailTarget.adminNote ? (
              <div className="p-3 rounded-lg bg-kemenag-green-tint/50 text-kemenag-green-dark text-[12px]">
                <strong>Catatan Admin:</strong> {detailTarget.adminNote}
              </div>
            ) : null}
            {detailTarget.cancellationReason && (
              <div className="p-3 rounded-lg bg-danger/10 text-danger text-[12px]">
                <strong>Alasan Pembatalan:</strong> {detailTarget.cancellationReason}
              </div>
            )}
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                className="px-4 py-2 rounded-lg border border-light-outline-variant text-light-on-surface font-medium hover:bg-light-surface cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Batalkan */}
      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Batalkan Pengajuan"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleConfirmCancel} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-light-on-surface">
              Alasan Pembatalan
            </span>
            <textarea
              required
              minLength={3}
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Contoh: Jadwal dinas ditunda."
              className="w-full px-3 py-2 rounded-xl border border-light-outline-variant bg-white text-[13px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCancelTarget(null)}
              className="px-4 py-2 rounded-lg border border-light-outline-variant text-[13px] font-medium cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={cancelling || cancelReason.trim().length < 3}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-danger text-white text-[13px] font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {cancelling && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Konfirmasi Batalkan</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
