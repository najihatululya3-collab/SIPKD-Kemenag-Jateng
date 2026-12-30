import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Banner, LoadingView, PrimaryButton } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { PegawaiAjukanScreen } from '../screens/pegawai/PegawaiAjukanScreen';
import { PegawaiHomeScreen } from '../screens/pegawai/PegawaiHomeScreen';
import { PegawaiProfilScreen } from '../screens/pegawai/PegawaiProfilScreen';
import { PegawaiRiwayatScreen } from '../screens/pegawai/PegawaiRiwayatScreen';
import { PegawaiVehiclesScreen } from '../screens/pegawai/PegawaiVehiclesScreen';
import { ApiError, apiRequest } from '../services/api';
import { colors } from '../theme/colors';
import type {
  EmployeeProfile,
  PegawaiBootstrapResponse,
  PegawaiLoanRequest,
  PegawaiPolicy,
  PegawaiVehicle,
} from '../types';

type PegawaiTab = 'home' | 'vehicles' | 'ajukan' | 'riwayat' | 'profil';

const DEFAULT_POLICY: PegawaiPolicy = {
  serviceHours: '07:30 - 16:00 WIB',
  maxLoanDays: '3 hari',
  maxLoanDaysNumber: 3,
  minLeadDays: 7,
  waNotification: false,
};

const TAB_ITEMS: Array<{
  key: PegawaiTab;
  label: string;
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconActive: keyof typeof Ionicons.glyphMap;
}> = [
  { key: 'home', label: 'Beranda', title: 'Beranda Pegawai', icon: 'home-outline', iconActive: 'home' },
  { key: 'vehicles', label: 'Armada', title: 'Daftar Kendaraan', icon: 'car-outline', iconActive: 'car' },
  { key: 'ajukan', label: 'Ajukan', title: 'Ajukan Peminjaman', icon: 'add-circle-outline', iconActive: 'add-circle' },
  { key: 'riwayat', label: 'Riwayat', title: 'Riwayat Peminjaman', icon: 'time-outline', iconActive: 'time' },
  { key: 'profil', label: 'Profil', title: 'Profil Pegawai', icon: 'person-outline', iconActive: 'person' },
];

export function PegawaiNavigator() {
  const { user, logout, handleUnauthorized } = useAuth();
  const [activeTab, setActiveTab] = useState<PegawaiTab>('home');
  const [preselectedVehicleId, setPreselectedVehicleId] = useState<string | null>(null);

  const [profile, setProfile] = useState<EmployeeProfile | null>(null);
  const [vehicles, setVehicles] = useState<PegawaiVehicle[]>([]);
  const [requests, setRequests] = useState<PegawaiLoanRequest[]>([]);
  const [policy, setPolicy] = useState<PegawaiPolicy>(DEFAULT_POLICY);

  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadBootstrap = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setInitialLoading(true);
      }
      setError(null);
      try {
        const res = await apiRequest<PegawaiBootstrapResponse>('/api/pegawai/bootstrap');
        setProfile(res.profile);
        setVehicles(res.vehicles || []);
        setRequests(res.requests || []);
        setPolicy(res.policy || DEFAULT_POLICY);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          await handleUnauthorized();
          return;
        }
        setError(
          err instanceof ApiError
            ? err.message
            : 'Gagal memuat data Pegawai dari server SIPKD.'
        );
      } finally {
        setInitialLoading(false);
        setRefreshing(false);
      }
    },
    [handleUnauthorized]
  );

  useEffect(() => {
    void loadBootstrap(false);
  }, [loadBootstrap]);

  const handleOpenAjukan = (vehicleId?: string) => {
    setPreselectedVehicleId(vehicleId || null);
    setActiveTab('ajukan');
  };

  const handleBookingSuccess = async () => {
    setPreselectedVehicleId(null);
    await loadBootstrap(true);
    setActiveTab('riwayat');
  };

  const activeMeta = TAB_ITEMS.find((t) => t.key === activeTab) || TAB_ITEMS[0];

  if (!user) {
    return null;
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.headerLogo}>
            <Ionicons name="car-sport" size={18} color={colors.white} />
          </View>
          <View>
            <Text style={styles.headerBrand}>SIPKD Kemenag Jateng</Text>
            <Text style={styles.headerTitle}>{activeMeta.title}</Text>
          </View>
        </View>
        <TouchableOpacity
          onPress={() => void logout()}
          style={styles.logoutBtn}
          accessibilityLabel="Keluar"
        >
          <Ionicons name="log-out-outline" size={20} color={colors.white} />
        </TouchableOpacity>
      </View>

      <View style={styles.body}>
        {initialLoading ? (
          <LoadingView message="Memuat data kendaraan dan pengajuan..." />
        ) : error && vehicles.length === 0 && requests.length === 0 ? (
          <View style={styles.errorWrap}>
            <Banner tone="error" text={error} />
            <PrimaryButton
              title="Coba Muat Ulang"
              icon="refresh-outline"
              onPress={() => void loadBootstrap(false)}
            />
          </View>
        ) : (
          <>
            {error && (
              <View style={styles.inlineError}>
                <Banner tone="error" text={error} />
              </View>
            )}
            {activeTab === 'home' && (
              <PegawaiHomeScreen
                user={user}
                vehicles={vehicles}
                requests={requests}
                policy={policy}
                refreshing={refreshing}
                onRefresh={() => void loadBootstrap(true)}
                onOpenAjukan={handleOpenAjukan}
                onOpenVehicles={() => setActiveTab('vehicles')}
                onOpenRiwayat={() => setActiveTab('riwayat')}
              />
            )}
            {activeTab === 'vehicles' && (
              <PegawaiVehiclesScreen
                vehicles={vehicles}
                refreshing={refreshing}
                onRefresh={() => void loadBootstrap(true)}
                onSelectVehicleForBooking={(id) => handleOpenAjukan(id)}
              />
            )}
            {activeTab === 'ajukan' && (
              <PegawaiAjukanScreen
                vehicles={vehicles}
                policy={policy}
                preselectedVehicleId={preselectedVehicleId}
                onSuccess={handleBookingSuccess}
              />
            )}
            {activeTab === 'riwayat' && (
              <PegawaiRiwayatScreen
                requests={requests}
                refreshing={refreshing}
                onRefresh={() => void loadBootstrap(true)}
              />
            )}
            {activeTab === 'profil' && (
              <PegawaiProfilScreen
                profile={profile}
                onProfileUpdated={() => loadBootstrap(true)}
              />
            )}
          </>
        )}
      </View>

      <View style={styles.tabBar}>
        {TAB_ITEMS.map((item) => {
          const active = activeTab === item.key;
          return (
            <TouchableOpacity
              key={item.key}
              activeOpacity={0.75}
              onPress={() => setActiveTab(item.key)}
              style={styles.tabItem}
            >
              <Ionicons
                name={active ? item.iconActive : item.icon}
                size={22}
                color={active ? colors.green : colors.outline}
              />
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.greenDark,
  },
  header: {
    backgroundColor: colors.greenDark,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  headerLogo: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBrand: {
    fontSize: 11,
    fontWeight: '600',
    color: '#D5E8D9',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.white,
  },
  logoutBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  errorWrap: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
    gap: 14,
  },
  inlineError: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.outlineSoft,
    paddingTop: 8,
    paddingBottom: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    minHeight: 44,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.outline,
  },
  tabLabelActive: {
    color: colors.green,
    fontWeight: '700',
  },
});
