import React, { useMemo, useState } from 'react';
import { useSipkd } from '../../context/SipkdContext';
import { SatpamRoute } from '../../types';
import { SatpamLayout } from './SatpamLayout';
import { SatpamDashboardView } from './SatpamDashboardView';
import { SatpamScanView } from './SatpamScanView';
import { SatpamDipinjamView } from './SatpamDipinjamView';
import { SatpamRiwayatView } from './SatpamRiwayatView';
import { SatpamProfilView } from './SatpamProfilView';

export function SatpamPortal() {
  const { vehicles } = useSipkd();
  const [route, setRoute] = useState<SatpamRoute>('dashboard');
  const [scanMode, setScanMode] = useState<'keluar' | 'kembali'>('keluar');

  const borrowedCount = useMemo(
    () => vehicles.filter((v) => v.status === 'dipinjam').length,
    [vehicles]
  );

  const handleStartScan = (mode: 'keluar' | 'kembali') => {
    setScanMode(mode);
    setRoute('scan');
  };

  let content: React.ReactNode;
  switch (route) {
    case 'scan':
      content = <SatpamScanView initialMode={scanMode} />;
      break;
    case 'dipinjam':
      content = <SatpamDipinjamView onScanKembali={() => handleStartScan('kembali')} />;
      break;
    case 'riwayat':
      content = <SatpamRiwayatView />;
      break;
    case 'profil':
      content = <SatpamProfilView />;
      break;
    default:
      content = <SatpamDashboardView onNavigate={setRoute} onStartScan={handleStartScan} />;
      break;
  }

  return (
    <SatpamLayout activeRoute={route} onNavigate={setRoute} borrowedCount={borrowedCount}>
      {content}
    </SatpamLayout>
  );
}
