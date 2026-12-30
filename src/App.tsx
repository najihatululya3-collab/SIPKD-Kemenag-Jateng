/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { Landmark, Loader2, WifiOff } from 'lucide-react';
import { SipkdProvider, useSipkd } from './context/SipkdContext';
import { AdminRoute, normalizeRole } from './types';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { WelcomePage } from './components/WelcomePage';
import { LoginPage } from './components/LoginPage';
import { DashboardPage } from './components/DashboardPage';
import { PengajuanMasukPage } from './components/PengajuanMasukPage';
import { ArmadaQrPage } from './components/ArmadaQrPage';
import { PerawatanPage } from './components/PerawatanPage';
import { RiwayatPenggunaanPage } from './components/RiwayatPenggunaanPage';
import { LogGerbangPage } from './components/LogGerbangPage';
import { LaporanBastPage } from './components/LaporanBastPage';
import { VerifikasiPegawaiPage } from './components/VerifikasiPegawaiPage';
import { DataPegawaiPage } from './components/DataPegawaiPage';
import { PengaturanPage } from './components/PengaturanPage';
import { PegawaiPortal } from './components/pegawai/PegawaiPortal';
import { SatpamPortal } from './components/satpam/SatpamPortal';
import { ToastBanner } from './components/ui';

function SipkdAppShell() {
  const { authReady, user, toast, dismissToast } = useSipkd();
  const { isInstalled } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const [showLogin, setShowLogin] = useState(false);
  const [adminRoute, setAdminRoute] = useState<AdminRoute>('dashboard');

  const normalizedRole = user ? normalizeRole(user.role) : null;
  const isSuperAdmin = normalizedRole === 'super_admin';

  useEffect(() => {
    setAdminRoute('dashboard');
  }, [user?.id, normalizedRole]);

  if (!authReady) {
    return (
      <div className="h-screen w-screen overflow-hidden flex flex-col items-center justify-center gap-4 bg-light-surface">
        <div className="w-14 h-14 rounded-full bg-kemenag-green text-white flex items-center justify-center shadow-sm">
          <Landmark className="w-7 h-7" />
        </div>
        <div className="flex items-center gap-2 text-[14px] font-medium text-light-on-surface-variant">
          <Loader2 className="w-4 h-4 animate-spin text-kemenag-green" />
          <span>Memuat sesi SIPKD Kanwil Kemenag Jateng...</span>
        </div>
      </div>
    );
  }

  let view: React.ReactNode;

  if (!user) {
    if (isInstalled || showLogin) {
      view = (
        <LoginPage
          onBackToWelcome={!isInstalled ? () => setShowLogin(false) : undefined}
        />
      );
    } else {
      view = <WelcomePage onContinueWeb={() => setShowLogin(true)} />;
    }
  } else if (normalizedRole === 'pegawai') {
    view = <PegawaiPortal />;
  } else if (normalizedRole === 'satpam') {
    view = <SatpamPortal />;
  } else {
    const safeRoute: AdminRoute =
      (adminRoute === 'pengguna' || adminRoute === 'verifikasi-pegawai') && !isSuperAdmin
        ? 'dashboard'
        : adminRoute;

    switch (safeRoute) {
      case 'pengajuan':
        view = <PengajuanMasukPage onNavigate={setAdminRoute} />;
        break;
      case 'armada':
        view = <ArmadaQrPage onNavigate={setAdminRoute} />;
        break;
      case 'perawatan':
        view = <PerawatanPage onNavigate={setAdminRoute} />;
        break;
      case 'riwayat-penggunaan':
        view = <RiwayatPenggunaanPage onNavigate={setAdminRoute} />;
        break;
      case 'log-gerbang':
        view = <LogGerbangPage onNavigate={setAdminRoute} />;
        break;
      case 'laporan':
        view = <LaporanBastPage onNavigate={setAdminRoute} />;
        break;
      case 'verifikasi-pegawai':
        view = <VerifikasiPegawaiPage onNavigate={setAdminRoute} />;
        break;
      case 'pengguna':
        view = <DataPegawaiPage onNavigate={setAdminRoute} />;
        break;
      case 'pengaturan':
        view = <PengaturanPage onNavigate={setAdminRoute} />;
        break;
      default:
        view = <DashboardPage onNavigate={setAdminRoute} />;
        break;
    }
  }

  return (
    <>
      {view}
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-5 z-[60] no-print flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-kemenag-green-dark text-white border border-kemenag-gold/50 shadow-lg text-[12px] font-medium"
        >
          <WifiOff className="w-4 h-4 text-kemenag-gold shrink-0" />
          <span>Sedang offline — menampilkan data tersimpan</span>
        </div>
      )}
      {toast && <ToastBanner text={toast.text} tone={toast.tone} onClose={dismissToast} />}
    </>
  );
}

export default function App() {
  return (
    <SipkdProvider>
      <SipkdAppShell />
    </SipkdProvider>
  );
}
