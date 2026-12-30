import React, { useMemo, useState } from 'react';
import { useSipkd } from '../../context/SipkdContext';
import { PegawaiRoute, PegawaiVehicle } from '../../types';
import { PegawaiAjukanView } from './PegawaiAjukanView';
import { PegawaiBerandaView } from './PegawaiBerandaView';
import { PegawaiDashboardView } from './PegawaiDashboardView';
import { PegawaiLayout } from './PegawaiLayout';
import { PegawaiProfilView } from './PegawaiProfilView';
import { PegawaiRiwayatView } from './PegawaiRiwayatView';

export function PegawaiPortal() {
  const { pegawaiRequests } = useSipkd();
  const [route, setRoute] = useState<PegawaiRoute>('dashboard');
  const [preselectedVehicleId, setPreselectedVehicleId] = useState<string | null>(null);
  const [preselectedDates, setPreselectedDates] = useState<{
    startDatetime: string;
    endDatetime: string;
  } | null>(null);

  const activeLoanCount = useMemo(
    () =>
      pegawaiRequests.filter((r) => r.status === 'menunggu' || r.status === 'disetujui').length,
    [pegawaiRequests]
  );

  const handleSelectVehicleForBooking = (
    vehicle: PegawaiVehicle,
    dateRange?: { startDatetime: string; endDatetime: string }
  ) => {
    setPreselectedVehicleId(vehicle.id);
    setPreselectedDates(dateRange || null);
    setRoute('ajukan');
  };

  const handleNavigate = (next: PegawaiRoute) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <PegawaiLayout
      activeRoute={route}
      onNavigate={handleNavigate}
      activeLoanCount={activeLoanCount}
    >
      {route === 'dashboard' && (
        <PegawaiDashboardView onNavigate={handleNavigate} />
      )}
      {route === 'kendaraan' && (
        <PegawaiBerandaView
          onNavigate={handleNavigate}
          onSelectVehicleForBooking={handleSelectVehicleForBooking}
        />
      )}
      {route === 'ajukan' && (
        <PegawaiAjukanView
          preselectedVehicleId={preselectedVehicleId}
          preselectedDates={preselectedDates}
          onSuccessNavigate={handleNavigate}
        />
      )}
      {route === 'riwayat' && <PegawaiRiwayatView onNavigate={handleNavigate} />}
      {route === 'profil' && <PegawaiProfilView />}
    </PegawaiLayout>
  );
}
