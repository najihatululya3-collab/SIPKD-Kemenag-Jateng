import React from 'react';
import {
  CalendarPlus,
  Car,
  History,
  Landmark,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  UserCircle2,
} from 'lucide-react';
import { useSipkd } from '../../context/SipkdContext';
import { PegawaiRoute } from '../../types';

const NAV_ITEMS: Array<{
  id: PegawaiRoute;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Dashboard', icon: LayoutDashboard },
  { id: 'kendaraan', label: 'Daftar Kendaraan', shortLabel: 'Kendaraan', icon: Car },
  { id: 'ajukan', label: 'Ajukan Peminjaman', shortLabel: 'Ajukan', icon: CalendarPlus },
  { id: 'riwayat', label: 'Status & Riwayat', shortLabel: 'Riwayat', icon: History },
  { id: 'profil', label: 'Profil', shortLabel: 'Profil', icon: UserCircle2 },
];

export function PegawaiLayout({
  activeRoute,
  onNavigate,
  activeLoanCount,
  children,
}: {
  activeRoute: PegawaiRoute;
  onNavigate: (route: PegawaiRoute) => void;
  activeLoanCount: number;
  children: React.ReactNode;
}) {
  const { user, dataLoading, isPreviewMode, refreshPegawaiData, logout } = useSipkd();

  return (
    <div className="min-h-screen w-full bg-light-surface text-light-on-surface flex flex-col">
      <header className="sticky top-0 z-30 bg-kemenag-green text-white border-b border-kemenag-green-dark/40 shadow-sm no-print">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 lg:h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="flex items-center gap-2.5 text-left cursor-pointer shrink-0"
          >
            <div className="w-9 h-9 rounded-full bg-white text-kemenag-green flex items-center justify-center border border-kemenag-gold/70 shadow-xs shrink-0">
              <Landmark className="w-5 h-5" />
            </div>
            <div className="leading-tight">
              <div className="font-headline text-[14px] lg:text-[15px] font-bold tracking-tight text-white">
                SIPKD Pegawai
              </div>
              <div className="text-[11px] text-white/80 hidden sm:block">
                Kanwil Kemenag Prov. Jawa Tengah
              </div>
            </div>
          </button>

          <nav aria-label="Navigasi Portal Pegawai" className="hidden lg:flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeRoute === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`relative inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white text-kemenag-green-dark shadow-xs'
                      : 'text-white/90 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.shortLabel}</span>
                  {item.id === 'riwayat' && activeLoanCount > 0 && (
                    <span
                      className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[11px] font-bold tabular-nums ${
                        active
                          ? 'bg-kemenag-green text-white'
                          : 'bg-kemenag-gold text-kemenag-green-dark'
                      }`}
                    >
                      {activeLoanCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {!isPreviewMode && (
              <button
                type="button"
                onClick={() => void refreshPegawaiData()}
                disabled={dataLoading}
                aria-label="Muat ulang data"
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${dataLoading ? 'animate-spin' : ''}`} />
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('profil')}
              className="hidden sm:inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-kemenag-green-dark/55 border border-white/15 hover:bg-kemenag-green-dark/80 transition-colors cursor-pointer"
            >
              <span className="w-7 h-7 rounded-full bg-kemenag-gold text-kemenag-green-dark font-headline text-[11px] font-bold flex items-center justify-center">
                {user?.initials || 'PG'}
              </span>
              <span className="text-[12px] font-medium text-white max-w-[130px] truncate">
                {user?.name || 'Pegawai'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void logout()}
              aria-label="Keluar dari sistem"
              className="hidden lg:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-danger text-white text-[12px] font-medium transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-24 lg:pb-10">
        {children}
      </main>

      <nav
        aria-label="Navigasi Bawah Pegawai"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-light-outline-variant/70 shadow-[0_-4px_20px_rgba(0,33,14,0.06)] no-print"
      >
        <div className="grid grid-cols-5 h-16 max-w-xl mx-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative flex flex-col items-center justify-center gap-1 min-h-[48px] text-[11px] font-medium transition-colors cursor-pointer ${
                  active ? 'text-kemenag-green font-semibold' : 'text-light-on-surface-variant'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-3 h-[3px] rounded-b-full bg-kemenag-green"
                  />
                )}
                <span className="relative">
                  <Icon className="w-5 h-5" />
                  {item.id === 'riwayat' && activeLoanCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-kemenag-gold text-kemenag-green-dark text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {activeLoanCount}
                    </span>
                  )}
                </span>
                <span className="truncate max-w-[68px]">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
