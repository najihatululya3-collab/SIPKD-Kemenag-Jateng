import React, { useEffect, useState } from 'react';
import { BellRing, Save, ShieldCheck } from 'lucide-react';
import { useSipkd } from '../context/SipkdContext';
import { AdminRoute } from '../types';
import { AdminLayout } from './AdminLayout';
import { ChangeOwnPasswordCard } from './ChangeOwnPasswordCard';

export function PengaturanPage({ onNavigate }: { onNavigate: (route: AdminRoute) => void }) {
  const { settings, updateSettings } = useSipkd();
  const [draft, setDraft] = useState(settings);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const handleSave = () => {
    void updateSettings(draft);
  };

  return (
    <AdminLayout
      activeRoute="pengaturan"
      onNavigate={onNavigate}
      breadcrumb="Pengaturan"
      headerTitle="Pengaturan Layanan & Kebijakan"
      headerMeta="Konfigurasi aturan peminjaman dan pemindaian barcode kendaraan"
      headerActions={
        <button
          type="button"
          onClick={handleSave}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[10px] bg-light-primary text-white text-[13px] font-medium shadow-sm hover:bg-kemenag-green-dark transition-colors cursor-pointer whitespace-nowrap"
        >
          <Save className="w-4 h-4" />
          <span>Simpan Perubahan</span>
        </button>
      }
    >
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-5 items-start">
        <div className="flex flex-col gap-4">
          <section className="bg-white border border-light-outline-variant/60 rounded-xl p-5 flex flex-col gap-4">
            <h2 className="font-headline text-[16px] font-semibold text-light-on-surface border-b border-light-outline-variant/50 pb-2.5">
              Kebijakan Peminjaman Kendaraan
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] font-medium text-light-on-surface">
                  Jam Layanan Pengambilan Unit
                </span>
                <input
                  type="text"
                  value={draft.serviceHours}
                  onChange={(e) => setDraft((d) => ({ ...d, serviceHours: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[14px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] font-medium text-light-on-surface">
                  Batas Maksimal Peminjaman
                </span>
                <input
                  type="text"
                  value={draft.maxLoanDays}
                  onChange={(e) => setDraft((d) => ({ ...d, maxLoanDays: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[14px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5 md:col-span-2">
                <span className="text-[12px] font-medium text-light-on-surface">
                  Minimal Pengajuan Sebelum Tanggal Mulai (Hari Kalender)
                </span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={draft.minLeadDays ?? 7}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, minLeadDays: Math.max(1, Number(e.target.value) || 7) }))
                  }
                  className="w-full sm:w-48 px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-[14px] tabular-nums focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                />
                <span className="text-[12px] text-light-on-surface-variant">
                  Standar kebijakan: minimal <strong>7 hari kalender</strong> sebelum keberangkatan.
                  Pengajuan dilakukan cukup lewat formulir online.
                </span>
              </label>
            </div>
          </section>

          <section className="bg-white border border-light-outline-variant/60 rounded-xl p-5 flex flex-col gap-4">
            <h2 className="font-headline text-[16px] font-semibold text-light-on-surface border-b border-light-outline-variant/50 pb-2.5">
              Pemindaian Barcode &amp; Notifikasi
            </h2>

            <label className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="flex flex-col">
                <span className="text-[14px] font-medium text-light-on-surface">
                  Masa Jeda Cooldown Scan (Menit)
                </span>
                <span className="text-[12px] text-light-on-surface-variant">
                  Mencegah pencatatan ganda akibat barcode terpindai ulang dalam waktu singkat.
                </span>
              </div>
              <select
                value={draft.scanCooldownMinutes}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, scanCooldownMinutes: Number(e.target.value) || 3 }))
                }
                className="w-full sm:w-auto pl-3 pr-8 py-2 rounded-lg border border-light-outline-variant bg-white text-[13px] font-semibold tabular-nums focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none cursor-pointer shrink-0"
              >
                <option value={1}>1 Menit</option>
                <option value={3}>3 Menit (Standar)</option>
                <option value={4}>4 Menit</option>
                <option value={5}>5 Menit</option>
              </select>
            </label>

            <label className="flex items-center justify-between gap-4 border-t border-light-outline-variant/40 pt-3.5 cursor-pointer">
              <div className="flex flex-col">
                <span className="text-[14px] font-medium text-light-on-surface">
                  Sinkronisasi Otomatis Riwayat Scan Mobile
                </span>
                <span className="text-[12px] text-light-on-surface-variant">
                  Menyelaraskan transaksi keluar &amp; kembali dari aplikasi Satpam secara langsung.
                </span>
              </div>
              <input
                type="checkbox"
                checked={draft.autoSyncScanner}
                onChange={(e) => setDraft((d) => ({ ...d, autoSyncScanner: e.target.checked }))}
                className="w-5 h-5 rounded accent-kemenag-green cursor-pointer shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-4 border-t border-light-outline-variant/40 pt-3.5 cursor-pointer">
              <div className="flex flex-col">
                <span className="text-[14px] font-medium text-light-on-surface">
                  Notifikasi Persetujuan
                </span>
                <span className="text-[12px] text-light-on-surface-variant">
                  Beri pemberitahuan ke Pegawai saat status pengajuan disetujui atau ditolak.
                </span>
              </div>
              <input
                type="checkbox"
                checked={draft.waNotification}
                onChange={(e) => setDraft((d) => ({ ...d, waNotification: e.target.checked }))}
                className="w-5 h-5 rounded accent-kemenag-green cursor-pointer shrink-0"
              />
            </label>
          </section>

          <ChangeOwnPasswordCard />
        </div>

        <aside className="bg-white border border-light-outline-variant/60 rounded-xl p-5 flex flex-col gap-4 sticky top-0">
          <div className="flex items-center gap-2 border-b border-light-outline-variant/50 pb-3">
            <BellRing className="w-[18px] h-[18px] text-light-primary" />
            <h2 className="font-headline text-[16px] font-semibold text-light-on-surface">
              Ringkasan Kebijakan Aktif
            </h2>
          </div>

          <div className="p-4 rounded-xl bg-light-surface border border-light-outline-variant/60 flex flex-col gap-2 text-[13px]">
            <p className="text-light-on-surface leading-relaxed">
              Pengajuan peminjaman wajib dilakukan minimal{' '}
              <strong>{draft.minLeadDays || 7} hari kalender</strong> sebelum tanggal mulai. Jam
              layanan pengambilan unit: <strong>{draft.serviceHours || '07:00 – 17:00 WIB'}</strong>{' '}
              (maks. <strong>{draft.maxLoanDays || '3 Hari Kerja'}</strong>).
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-kemenag-green-tint/50 border border-kemenag-green/20 flex items-start gap-2.5 text-[12px] text-kemenag-green-dark">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Scan keluar mengubah status menjadi <strong>Di Pinjam</strong>. Scan kembali menutup
              transaksi dan mengubah status menjadi <strong>Tersedia</strong> kecuali sedang dalam
              perawatan.
            </span>
          </div>
        </aside>
      </div>
    </AdminLayout>
  );
}
