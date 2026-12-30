import React, { useMemo } from 'react';
import {
  ArrowRight,
  CalendarPlus,
  Car,
  CheckCircle2,
  ClipboardClock,
  Clock,
  History,
  Info,
} from 'lucide-react';
import { useSipkd } from '../../context/SipkdContext';
import { PegawaiRoute } from '../../types';
import { IslamicPattern, PlateBadge, RequestStatusLabel } from '../ui';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 11) return 'Selamat Pagi';
  if (hour < 15) return 'Selamat Siang';
  if (hour < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

export function PegawaiDashboardView({
  onNavigate,
}: {
  onNavigate: (route: PegawaiRoute) => void;
}) {
  const { pegawaiProfile, pegawaiVehicles, pegawaiRequests, pegawaiPolicy } = useSipkd();

  const stats = useMemo(
    () => ({
      available: pegawaiVehicles.filter((v) => v.status === 'tersedia').length,
      totalVehicles: pegawaiVehicles.length,
      pending: pegawaiRequests.filter((r) => r.status === 'menunggu').length,
      approved: pegawaiRequests.filter((r) => r.status === 'disetujui').length,
      done: pegawaiRequests.filter((r) => r.status === 'selesai').length,
    }),
    [pegawaiVehicles, pegawaiRequests]
  );

  const recentRequests = pegawaiRequests.slice(0, 4);
  const upcomingVehicles = pegawaiVehicles.filter((v) => v.upcomingBookings.length > 0).slice(0, 3);

  return (
    <div className="flex flex-col gap-5">
      {/* Kemenag Hero Greeting */}
      <section className="relative overflow-hidden rounded-2xl bg-kemenag-green text-white p-5 sm:p-6 shadow-sm">
        <IslamicPattern id="islamic-pegawai-dash" opacity="opacity-[0.08]" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-[12px] font-medium text-kemenag-gold-soft">
              {getGreeting()} · Dashboard Pegawai
            </span>
            <h1 className="font-display text-[22px] sm:text-[26px] font-bold leading-tight text-white">
              {pegawaiProfile?.name || 'Pegawai ASN'}
            </h1>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] sm:text-[13px] text-white/85">
              <span className="font-mono tabular-nums">NIP. {pegawaiProfile?.nip || '-'}</span>
              <span aria-hidden="true">·</span>
              <span>{pegawaiProfile?.unit || 'Kanwil Kemenag Jateng'}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('kendaraan')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 border border-white/25 text-white font-semibold text-[13px] hover:bg-white/25 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Car className="w-4 h-4" />
              <span>Daftar Kendaraan</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('ajukan')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-kemenag-gold text-kemenag-green-dark font-semibold text-[13px] shadow-xs hover:brightness-105 transition-all cursor-pointer whitespace-nowrap"
            >
              <CalendarPlus className="w-4 h-4" />
              <span>Ajukan Peminjaman</span>
            </button>
          </div>
        </div>
      </section>

      {/* Ringkasan KPI Pegawai */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <article className="bg-white border border-light-outline-variant/60 rounded-2xl p-4 flex items-center justify-between gap-2">
          <div>
            <span className="text-[12px] text-light-on-surface-variant">Kendaraan Tersedia</span>
            <div className="font-headline text-[22px] font-bold text-light-on-surface tabular-nums">
              {stats.available} / {stats.totalVehicles}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-kemenag-green-tint text-kemenag-green flex items-center justify-center shrink-0">
            <Car className="w-5 h-5" />
          </div>
        </article>

        <article className="bg-white border border-light-outline-variant/60 rounded-2xl p-4 flex items-center justify-between gap-2">
          <div>
            <span className="text-[12px] text-light-on-surface-variant">Menunggu</span>
            <div className="font-headline text-[22px] font-bold text-light-on-surface tabular-nums">
              {stats.pending}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-warning-tint text-warning flex items-center justify-center shrink-0">
            <ClipboardClock className="w-5 h-5" />
          </div>
        </article>

        <article className="bg-white border border-light-outline-variant/60 rounded-2xl p-4 flex items-center justify-between gap-2">
          <div>
            <span className="text-[12px] text-light-on-surface-variant">Disetujui</span>
            <div className="font-headline text-[22px] font-bold text-light-on-surface tabular-nums">
              {stats.approved}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-success-tint text-kemenag-green-dark flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </article>

        <article className="bg-white border border-light-outline-variant/60 rounded-2xl p-4 flex items-center justify-between gap-2">
          <div>
            <span className="text-[12px] text-light-on-surface-variant">Selesai</span>
            <div className="font-headline text-[22px] font-bold text-light-on-surface tabular-nums">
              {stats.done}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-light-surface-container-low text-light-on-surface flex items-center justify-center shrink-0">
            <History className="w-5 h-5" />
          </div>
        </article>
      </section>

      {/* Info Ketentuan Pengajuan */}
      <div className="p-3.5 rounded-xl bg-kemenag-green-tint/50 border border-kemenag-green/25 text-[13px] text-kemenag-green-dark flex items-start gap-2.5">
        <Info className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          Pengajuan dilakukan cukup melalui <strong>formulir online</strong> minimal{' '}
          <strong>{pegawaiPolicy.minLeadDays || 7} hari kalender</strong> sebelum tanggal mulai.
          Kendaraan dalam periode perawatan tidak dapat dipesan.
        </span>
      </div>

      {/* 2 Kolom: Pengajuan Terbaru + Jadwal Terpakai */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.3fr_1fr] gap-4 items-start">
        <section className="bg-white border border-light-outline-variant/60 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-light-outline-variant/50 flex items-center justify-between gap-2">
            <h2 className="font-headline text-[16px] font-semibold text-light-on-surface">
              Pengajuan &amp; Riwayat Terbaru
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('riwayat')}
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-light-primary hover:underline cursor-pointer"
            >
              <span>Lihat Semua</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentRequests.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-light-on-surface-variant">
              Belum ada pengajuan peminjaman.
            </div>
          ) : (
            <div className="divide-y divide-light-outline-variant/40">
              {recentRequests.map((req) => (
                <div
                  key={req.id}
                  onClick={() => onNavigate('riwayat')}
                  className="px-5 py-3.5 hover:bg-light-surface/60 transition-colors cursor-pointer flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[11px] text-light-primary font-semibold tabular-nums">
                        #{req.id}
                      </span>
                      <RequestStatusLabel status={req.status} />
                    </div>
                    <p className="text-[14px] font-semibold text-light-on-surface mt-0.5 truncate">
                      {req.vehicleName} · {req.destination}
                    </p>
                    <p className="text-[12px] text-light-on-surface-variant tabular-nums">
                      {req.scheduleLabel}
                    </p>
                    {req.status === 'ditolak' && (req.rejectionReason || req.adminNote) && (
                      <p className="text-[11px] text-danger font-medium mt-0.5 line-clamp-1">
                        Alasan ditolak: {req.rejectionReason || req.adminNote}
                      </p>
                    )}
                  </div>
                  <PlateBadge plate={req.plate} />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-white border border-light-outline-variant/60 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-light-outline-variant/50 flex items-center justify-between gap-2">
            <h2 className="font-headline text-[16px] font-semibold text-light-on-surface">
              Jadwal &amp; Perawatan Terdekat
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('kendaraan')}
              className="text-[12px] font-semibold text-light-primary hover:underline cursor-pointer"
            >
              Cek Ketersediaan
            </button>
          </div>

          <div className="divide-y divide-light-outline-variant/40">
            {upcomingVehicles.length === 0 ? (
              <div className="p-8 text-center text-[13px] text-light-on-surface-variant">
                Seluruh kendaraan saat ini bebas jadwal.
              </div>
            ) : (
              upcomingVehicles.map((v) => (
                <div key={v.id} className="px-5 py-3.5 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14px] font-semibold text-light-on-surface">
                      {v.name}
                    </span>
                    <PlateBadge plate={v.plate} />
                  </div>
                  {v.upcomingBookings.slice(0, 2).map((slot, i) => (
                    <span
                      key={`${v.id}-s-${i}`}
                      className={`text-[12px] flex items-center gap-1.5 ${
                        slot.type === 'maintenance' ? 'text-warning font-medium' : 'text-light-on-surface-variant'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{slot.scheduleLabel}</span>
                    </span>
                  ))}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
