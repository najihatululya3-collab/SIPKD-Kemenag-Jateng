import React, { useMemo } from 'react';
import {
  Building2,
  IdCard,
  Lock,
  LogOut,
  Shield,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useSipkd } from '../../context/SipkdContext';
import { ChangeOwnPasswordCard } from '../ChangeOwnPasswordCard';

export function SatpamProfilView() {
  const { user, gateLogs, logout } = useSipkd();

  const totalMyScans = useMemo(() => {
    if (!user) return 0;
    return gateLogs.filter((l) => l.officerId === user.id || l.officer === user.name).length;
  }, [gateLogs, user]);

  return (
    <div className="flex flex-col gap-5 max-w-2xl mx-auto w-full">
      <div>
        <h1 className="font-display text-[22px] sm:text-[24px] font-bold text-light-on-surface">
          Profil Petugas Satpam
        </h1>
        <p className="text-[13px] text-light-on-surface-variant mt-0.5">
          Akun petugas gerbang bersifat pribadi untuk memastikan kejelasan tanggung jawab setiap
          pencatatan scan barcode.
        </p>
      </div>

      <section className="bg-white border border-light-outline-variant/60 rounded-2xl p-5 sm:p-6 flex flex-col gap-5 shadow-[0_2px_10px_rgba(0,33,14,0.03)]">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-kemenag-green text-white font-display text-[22px] font-bold flex items-center justify-center border-2 border-kemenag-gold/70 shrink-0">
            {user?.initials || 'ST'}
          </div>
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-kemenag-green-tint text-kemenag-green-dark text-[11px] font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              Akun Pribadi Satpam
            </span>
            <h2 className="font-headline text-[19px] font-bold text-light-on-surface mt-1 truncate">
              {user?.name || 'Petugas Satpam'}
            </h2>
            <p className="text-[13px] text-light-on-surface-variant truncate">
              {user?.unit || 'Pos Gerbang Utama'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-light-outline-variant/40">
          <div className="p-3.5 rounded-xl bg-light-surface border border-light-outline-variant/40">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-light-on-surface-variant">
              <IdCard className="w-3.5 h-3.5 text-kemenag-green" />
              <span>ID Petugas / NIP</span>
            </div>
            <div className="font-mono text-[13px] font-semibold text-light-on-surface mt-1 tabular-nums">
              {user?.nip || '-'}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-light-surface border border-light-outline-variant/40">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-light-on-surface-variant">
              <User className="w-3.5 h-3.5 text-kemenag-green" />
              <span>Username Login</span>
            </div>
            <div className="font-mono text-[13px] font-semibold text-light-on-surface mt-1">
              {user?.username || '-'}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-light-surface border border-light-outline-variant/40">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-light-on-surface-variant">
              <Building2 className="w-3.5 h-3.5 text-kemenag-green" />
              <span>Penugasan Pos</span>
            </div>
            <div className="text-[13px] font-semibold text-light-on-surface mt-1">
              {user?.unit || 'Pos Gerbang Utama'}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-light-surface border border-light-outline-variant/40">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-light-on-surface-variant">
              <Shield className="w-3.5 h-3.5 text-kemenag-green" />
              <span>Total Scan Pribadi</span>
            </div>
            <div className="font-headline text-[16px] font-bold text-kemenag-green-dark mt-1 tabular-nums">
              {totalMyScans} Aktivitas
            </div>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-light-surface-container-low text-[12px] text-light-on-surface-variant flex items-start gap-2">
          <Lock className="w-4 h-4 shrink-0 mt-0.5 text-light-primary" />
          <span>
            Jangan membagikan akun ini kepada petugas lain. Pengelolaan akun Satpam (pembuatan dan
            reset kata sandi) dilakukan khusus oleh <strong>Super Admin</strong>.
          </span>
        </div>

        <button
          type="button"
          onClick={() => void logout()}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-danger/40 text-danger hover:bg-danger hover:text-white text-[13px] font-semibold transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Keluar dari SIPKD</span>
        </button>
      </section>

      <ChangeOwnPasswordCard compact />
    </div>
  );
}
