import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Car,
  ClipboardList,
  Inbox,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  UserCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useSipkd } from '../context/SipkdContext';
import { AdminRoute, normalizeRole, roleDisplayLabel } from '../types';

interface NavItem {
  id: AdminRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  superAdminOnly?: boolean;
}

export function AdminLayout({
  activeRoute,
  onNavigate,
  headerTitle,
  headerMeta,
  breadcrumb,
  headerActions,
  children,
}: {
  activeRoute: AdminRoute;
  onNavigate: (route: AdminRoute) => void;
  headerTitle: string;
  headerMeta?: string;
  breadcrumb?: string;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, logout, requests, pendingRegistrationsCount } = useSipkd();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const normalizedRole = normalizeRole(user?.role || 'admin');
  const isSuperAdmin = normalizedRole === 'super_admin';
  const roleLabel = user ? roleDisplayLabel(user.role) : 'Admin';
  const pendingCount = requests.filter((r) => r.status === 'menunggu').length;

  const allNavItems: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'pengajuan', label: 'Pengajuan Peminjaman', icon: Inbox, badge: pendingCount },
    { id: 'armada', label: 'Data Kendaraan & Barcode', icon: Car },
    { id: 'perawatan', label: 'Perawatan Kendaraan', icon: Wrench },
    { id: 'riwayat-penggunaan', label: 'Riwayat Penggunaan', icon: ClipboardList },
    { id: 'log-gerbang', label: 'Riwayat Scan', icon: ArrowLeftRight },
    { id: 'laporan', label: 'Laporan', icon: BarChart3 },
    {
      id: 'verifikasi-pegawai',
      label: 'Verifikasi Pendaftaran Pegawai',
      icon: UserCheck,
      badge: pendingRegistrationsCount,
      superAdminOnly: true,
    },
    { id: 'pengguna', label: 'Kelola Akun Pengguna', icon: Users, superAdminOnly: true },
    { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
  ];

  // Admin TIDAK BOLEH melihat atau mengakses menu pengelolaan akun pengguna / Satpam
  const navItems = allNavItems.filter((item) => !item.superAdminOnly || isSuperAdmin);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [activeRoute]);

  const handleSelectRoute = (route: AdminRoute) => {
    if ((route === 'pengguna' || route === 'verifikasi-pegawai') && !isSuperAdmin) return;
    setDrawerOpen(false);
    onNavigate(route);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const touch = e.changedTouches[0];
    if (!touch) return;

    const dx = touch.clientX - start.x;
    const dy = Math.abs(touch.clientY - start.y);
    if (dy > 60) return;

    if (!drawerOpen && start.x <= 32 && dx > 56) {
      setDrawerOpen(true);
    } else if (drawerOpen && dx < -56) {
      setDrawerOpen(false);
    }
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="h-[100dvh] w-full overflow-hidden flex bg-light-surface relative"
    >
      {/* Mobile Backdrop Scrim */}
      <div
        aria-hidden="true"
        onClick={() => setDrawerOpen(false)}
        className={`fixed inset-0 z-40 bg-kemenag-green-dark/45 backdrop-blur-[1px] transition-opacity duration-200 lg:hidden no-print ${
          drawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Green Kemenag Sidebar */}
      <aside
        aria-label={`Navigasi ${roleLabel}`}
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[82vw] lg:static lg:z-auto lg:w-64 lg:max-w-none shrink-0 h-full overflow-hidden bg-kemenag-green text-white flex flex-col justify-between shadow-2xl lg:shadow-none transform transition-transform duration-200 ease-out lg:translate-x-0 no-print ${
          drawerOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col min-h-0 flex-1 overflow-y-auto">
          <div className="px-4 sm:px-5 py-4 sm:py-5 border-b border-white/15 flex items-center justify-between gap-2.5 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-full bg-white/10 border border-kemenag-gold/70 flex items-center justify-center shrink-0">
                <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center">
                  <Landmark className="w-4 h-4 text-kemenag-green" />
                </div>
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-headline text-[15px] font-semibold text-white leading-tight truncate">
                  SIPKD Kanwil Jateng
                </span>
                <span className="text-[12px] text-kemenag-gold-soft/90 truncate">
                  {roleLabel}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Tutup menu navigasi"
              className="lg:hidden w-10 h-10 -mr-1 inline-flex items-center justify-center rounded-lg text-white/85 hover:bg-kemenag-green-dark/50 hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav aria-label="Menu Utama" className="px-2.5 py-4 flex flex-col gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeRoute === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => handleSelectRoute(item.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 min-h-[44px] lg:min-h-0 rounded-md text-left transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-kemenag-green-dark/75 text-white font-semibold'
                      : 'text-white/85 hover:bg-kemenag-green-dark/40 hover:text-white font-medium'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 ${isActive ? 'text-kemenag-gold' : ''}`}
                    />
                    <span className="text-[13px] truncate">{item.label}</span>
                  </span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="inline-flex items-center justify-center min-w-6 h-5 px-1.5 rounded-full bg-kemenag-gold text-kemenag-green-dark text-[12px] font-bold tabular-nums shrink-0">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="px-3 py-4 border-t border-white/15 flex flex-col gap-2 shrink-0">
          <div className="px-3 py-2 rounded-lg bg-kemenag-green-dark/45 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-white/15 border border-kemenag-gold/60 text-white flex items-center justify-center font-headline text-[12px] font-bold shrink-0">
              {user?.initials ?? 'AD'}
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-[12px] font-semibold text-white truncate">
                {user?.name ?? roleLabel}
              </span>
              <span className="font-mono text-[11px] text-white/75 truncate">
                {roleLabel} · @{user?.username ?? 'admin'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => logout()}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 lg:py-2 rounded-md text-[12px] font-medium text-white/85 hover:bg-kemenag-green-dark/50 hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Keluar</span>
          </button>

          <p className="px-3 pt-0.5 text-[11px] text-white/60">
            Kanwil Kemenag Prov. Jawa Tengah
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden bg-light-surface">
        <header className="shrink-0 bg-white border-b border-light-outline-variant/60 px-4 sm:px-6 py-3 sm:py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka menu navigasi"
              aria-expanded={drawerOpen}
              className="lg:hidden relative w-11 h-11 -ml-1 inline-flex items-center justify-center rounded-xl border border-light-outline-variant/80 bg-light-surface text-kemenag-green hover:bg-kemenag-green-tint transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
              {pendingCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-kemenag-gold text-kemenag-green-dark text-[10px] font-bold flex items-center justify-center tabular-nums shadow-xs">
                  {pendingCount}
                </span>
              )}
            </button>

            <div className="flex flex-col gap-0.5 min-w-0 flex-1">
              {breadcrumb && (
                <nav
                  aria-label="Breadcrumb"
                  className="text-[11px] sm:text-[12px] text-light-on-surface-variant flex items-center gap-1.5 truncate"
                >
                  <span>{roleLabel}</span>
                  <span aria-hidden="true">/</span>
                  <span className="text-light-primary font-medium truncate">{breadcrumb}</span>
                </nav>
              )}
              <h1 className="font-headline text-[17px] sm:text-[21px] lg:text-[24px] leading-snug lg:leading-[30px] font-bold text-light-on-surface truncate">
                {headerTitle}
              </h1>
              {headerMeta && (
                <p className="text-[11px] sm:text-[12px] text-light-on-surface-variant truncate">
                  {headerMeta}
                </p>
              )}
            </div>
          </div>

          {(headerActions || activeRoute === 'dashboard') && (
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 shrink-0">
              {headerActions}
              {activeRoute === 'dashboard' && (
                <>
                  <div
                    className="hidden lg:block h-7 w-px bg-light-outline-variant/60"
                    aria-hidden="true"
                  />
                  <div className="hidden lg:flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-full bg-kemenag-green-tint border border-kemenag-gold/50 text-light-primary flex items-center justify-center font-headline text-[13px] font-bold">
                      {user?.initials ?? 'AD'}
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[13px] font-medium text-light-on-surface whitespace-nowrap">
                        {user?.name ?? roleLabel}
                      </span>
                      <span className="text-[12px] text-light-on-surface-variant whitespace-nowrap">
                        {roleLabel}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </header>

        <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-4 sm:p-6">
          <div className="flex flex-col gap-4 sm:gap-5 min-w-0 pb-4">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
