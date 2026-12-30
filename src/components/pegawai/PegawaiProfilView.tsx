import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Building2,
  Download,
  IdCard,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Phone,
  Save,
  ShieldCheck,
  Smartphone,
  User,
} from 'lucide-react';
import { useSipkd } from '../../context/SipkdContext';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { ChangeOwnPasswordCard } from '../ChangeOwnPasswordCard';

export function PegawaiProfilView() {
  const { user, pegawaiProfile, pegawaiRequests, updatePegawaiPhone, logout, showToast } = useSipkd();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [phone, setPhone] = useState(pegawaiProfile?.phone || '');
  const [saving, setSaving] = useState(false);

  const handleInstallFromProfile = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'accepted') {
        showToast('Aplikasi SIPKD berhasil dipasang ke perangkat Anda.', 'success');
      }
      return;
    }
    showToast(
      isIOS
        ? 'Di Safari iPhone/iPad: ketuk tombol Bagikan lalu pilih Tambah ke Layar Utama.'
        : 'Buka menu browser (⋮) atau ikon pasang di address bar, lalu pilih Instal aplikasi.',
      'info'
    );
  };

  useEffect(() => {
    setPhone(pegawaiProfile?.phone || '');
  }, [pegawaiProfile?.phone]);

  const handleSavePhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone.trim()) return;
    setSaving(true);
    await updatePegawaiPhone(phone.trim());
    setSaving(false);
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="font-display text-[22px] sm:text-[24px] font-bold text-light-on-surface">
          Profil Pegawai ASN
        </h1>
        <p className="text-[13px] text-light-on-surface-variant mt-0.5">
          Data kepegawaian terhubung dengan direktori SIPKD Kanwil Kemenag Prov. Jawa Tengah.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-5 items-start">
        {/* Read-Only ASN Identity Card */}
        <section className="bg-white border border-light-outline-variant/60 rounded-2xl p-5 sm:p-6 flex flex-col gap-5 shadow-[0_2px_10px_rgba(0,33,14,0.03)]">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-kemenag-green text-white font-display text-[22px] font-bold flex items-center justify-center border-2 border-kemenag-gold/70 shrink-0">
              {user?.initials || 'PG'}
            </div>
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-kemenag-green-tint text-kemenag-green-dark text-[11px] font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                Pegawai ASN Terdaftar
              </span>
              <h2 className="font-headline text-[19px] font-bold text-light-on-surface mt-1 truncate">
                {pegawaiProfile?.name || user?.name}
              </h2>
              <p className="text-[13px] text-light-on-surface-variant truncate">
                {pegawaiProfile?.jabatan || 'Aparatur Sipil Negara'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-light-outline-variant/40">
            <div className="p-3.5 rounded-xl bg-light-surface border border-light-outline-variant/40">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-light-on-surface-variant">
                <IdCard className="w-3.5 h-3.5 text-kemenag-green" />
                <span>NIP</span>
              </div>
              <div className="font-mono text-[13px] font-semibold text-light-on-surface mt-1 tabular-nums">
                {pegawaiProfile?.nip || '-'}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-light-surface border border-light-outline-variant/40">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-light-on-surface-variant">
                <User className="w-3.5 h-3.5 text-kemenag-green" />
                <span>Username Login</span>
              </div>
              <div className="font-mono text-[13px] font-semibold text-light-on-surface mt-1">
                {pegawaiProfile?.username || '-'}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-light-surface border border-light-outline-variant/40 sm:col-span-2">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-light-on-surface-variant">
                <Building2 className="w-3.5 h-3.5 text-kemenag-green" />
                <span>Bidang / Unit Kerja</span>
              </div>
              <div className="text-[13px] font-semibold text-light-on-surface mt-1">
                {pegawaiProfile?.unit || '-'}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-light-surface border border-light-outline-variant/40">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-light-on-surface-variant">
                <Mail className="w-3.5 h-3.5 text-kemenag-green" />
                <span>Email Dinas</span>
              </div>
              <div className="text-[13px] font-medium text-light-on-surface mt-1 break-all">
                {pegawaiProfile?.email || '-'}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-light-surface border border-light-outline-variant/40">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-light-on-surface-variant">
                <Briefcase className="w-3.5 h-3.5 text-kemenag-green" />
                <span>Total Pengajuan Tercatat</span>
              </div>
              <div className="font-headline text-[16px] font-bold text-kemenag-green-dark mt-1 tabular-nums">
                {Math.max(pegawaiProfile?.totalLoans || 0, pegawaiRequests.length)} Transaksi
              </div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-light-surface-container-low text-[12px] text-light-on-surface-variant flex items-start gap-2">
            <Lock className="w-4 h-4 shrink-0 mt-0.5 text-light-primary" />
            <span>
              Nama, NIP, email, jabatan, dan unit kerja bersifat <strong>read-only</strong> untuk
              integritas data ASN. Hubungi Super Admin apabila terdapat perubahan mutasi
              atau reset kata sandi.
            </span>
          </div>
        </section>

        {/* Editable WhatsApp Contact + Logout */}
        <div className="flex flex-col gap-4">
          <form
            onSubmit={handleSavePhone}
            className="bg-white border border-light-outline-variant/60 rounded-2xl p-5 sm:p-6 flex flex-col gap-4 shadow-[0_2px_10px_rgba(0,33,14,0.03)]"
          >
            <div>
              <h2 className="font-headline text-[16px] font-bold text-light-on-surface">
                Kontak WhatsApp / Telepon
              </h2>
              <p className="text-[12px] text-light-on-surface-variant mt-0.5">
                Digunakan Admin untuk koordinasi jadwal peminjaman dan pengingat pengembalian
                kendaraan.
              </p>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-light-on-surface">
                Nomor HP / WhatsApp Aktif
              </span>
              <div className="relative flex items-center">
                <Phone className="w-4 h-4 text-light-on-surface-variant absolute left-3.5 pointer-events-none" />
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0812-xxxx-xxxx"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-light-outline-variant bg-white font-mono text-[14px] focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                />
              </div>
            </label>

            <button
              type="submit"
              disabled={saving || phone.trim() === (pegawaiProfile?.phone || '')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-light-primary text-white text-[13px] font-semibold hover:bg-kemenag-green-dark disabled:opacity-50 transition-colors cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>Simpan Nomor HP</span>
            </button>
          </form>

          {!isInstalled && (
            <section className="bg-white border border-light-outline-variant/60 rounded-2xl p-5 flex flex-col gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-kemenag-green-tint text-kemenag-green-dark flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-headline text-[15px] font-bold text-light-on-surface">
                    Pasang Aplikasi di Perangkat
                  </h2>
                  <p className="text-[12px] text-light-on-surface-variant mt-0.5">
                    Tambahkan SIPKD ke layar utama HP atau desktop untuk akses lebih cepat tanpa
                    membuka tab browser.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleInstallFromProfile()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-kemenag-green-tint text-kemenag-green-dark hover:bg-kemenag-green hover:text-white text-[13px] font-semibold transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Unduh / Pasang Aplikasi</span>
              </button>
            </section>
          )}

          <ChangeOwnPasswordCard compact />

          <section className="bg-white border border-light-outline-variant/60 rounded-2xl p-5 flex flex-col gap-3">
            <div>
              <h2 className="font-headline text-[15px] font-bold text-light-on-surface">
                Sesi Akun
              </h2>
              <p className="text-[12px] text-light-on-surface-variant mt-0.5">
                Keluar dari SIPKD jika Anda menggunakan komputer bersama.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-danger/40 text-danger hover:bg-danger hover:text-white text-[13px] font-semibold transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar dari SIPKD</span>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
