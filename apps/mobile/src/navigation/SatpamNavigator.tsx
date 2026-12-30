import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Banner, LoadingView, PrimaryButton } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { SatpamHomeScreen } from '../screens/satpam/SatpamHomeScreen';
import { SatpamProfilScreen } from '../screens/satpam/SatpamProfilScreen';
import { SatpamRiwayatScreen } from '../screens/satpam/SatpamRiwayatScreen';
import { SatpamScanScreen } from '../screens/satpam/SatpamScanScreen';
import { ApiError, apiRequest } from '../services/api';
import { colors } from '../theme/colors';
import type {
  GateLog,
  SatpamBootstrapResponse,
  SatpamScanApiResponse,
  SatpamSummary,
  UsageTransaction,
} from '../types';

type SatpamTab = 'home' | 'scan' | 'riwayat' | 'profil';

const EMPTY_SUMMARY: SatpamSummary = {
  keluarToday: 0,
  kembaliToday: 0,
  ditolakToday: 0,
  sedangDiluar: 0,
};

const TAB_ITEMS: Array<{
  key: SatpamTab;
  label: string;
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconActive: keyof typeof Ionicons.glyphMap;
}> = [
  { key: 'home', label: 'Beranda', title: 'Pos Keamanan', icon: 'shield-outline', iconActive: 'shield' },
  { key: 'scan', label: 'Scan QR', title: 'Scan QR Kendaraan', icon: 'qr-code-outline', iconActive: 'qr-code' },
  { key: 'riwayat', label: 'Riwayat', title: 'Riwayat Scan QR', icon: 'list-outline', iconActive: 'list' },
  { key: 'profil', label: 'Profil', title: 'Profil Satpam', icon: 'person-outline', iconActive: 'person' },
];

export function SatpamNavigator() {
  const { user, logout, handleUnauthorized } = useAuth();
  const [activeTab, setActiveTab] = useState<SatpamTab>('home');
  const [scanMode, setScanMode] = useState<'keluar' | 'kembali'>('keluar');

  const [gateLogs, setGateLogs] = useState<GateLog[]>([]);
  const [usageTransactions, setUsageTransactions] = useState<UsageTransaction[]>([]);
  const [summary, setSummary] = useState<SatpamSummary>(EMPTY_SUMMARY);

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
        const res = await apiRequest<SatpamBootstrapResponse>('/api/satpam/bootstrap');
        setGateLogs(res.gateLogs || []);
        setUsageTransactions(res.usageTransactions || []);
        setSummary(res.satpamSummary || EMPTY_SUMMARY);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          await handleUnauthorized();
          return;
        }
        setError(
          err instanceof ApiError
            ? err.message
            : 'Gagal memuat data Satpam dari server SIPKD.'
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

  const handleOpenScan = (mode: 'keluar' | 'kembali') => {
    setScanMode(mode);
    setActiveTab('scan');
  };

  const handleScanCompleted = (payload: SatpamScanApiResponse) => {
    setGateLogs(payload.gateLogs || []);
    setUsageTransactions(payload.usageTransactions || []);
    setSummary(payload.satpamSummary || EMPTY_SUMMARY);
  };

  const activeTransactions = usageTransactions.filter((t) => t.status === 'berlangsung');
  const activeMeta = TAB_ITEMS.find((t) => t.key === activeTab) || TAB_ITEMS[0];

  if (!user) {
    return null;
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.headerLogo}>
            <Ionicons name="shield-checkmark" size={18} color={colors.white} />
          </View>
          <View>
            <Text style={styles.headerBrand}>SIPKD Pos Keamanan</Text>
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
          <LoadingView message="Memuat ringkasan pos keamanan..." />
        ) : error && gateLogs.length === 0 && usageTransactions.length === 0 ? (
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
              <SatpamHomeScreen
                user={user}
                summary={summary}
                recentLogs={gateLogs}
                activeTransactions={activeTransactions}
                refreshing={refreshing}
                onRefresh={() => void loadBootstrap(true)}
                onOpenScan={handleOpenScan}
                onOpenRiwayat={() => setActiveTab('riwayat')}
              />
            )}
            {activeTab === 'scan' && (
              <SatpamScanScreen
                initialMode={scanMode}
                onScanCompleted={handleScanCompleted}
              />
            )}
            {activeTab === 'riwayat' && (
              <SatpamRiwayatScreen
                logs={gateLogs}
                refreshing={refreshing}
                onRefresh={() => void loadBootstrap(true)}
              />
            )}
            {activeTab === 'profil' && <SatpamProfilScreen />}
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
