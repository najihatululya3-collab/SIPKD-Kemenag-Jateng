import React from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, PlateBadge, PrimaryButton } from '../../components/ui';
import { colors } from '../../theme/colors';
import type { AuthUser, GateLog, SatpamSummary, UsageTransaction } from '../../types';

export function SatpamHomeScreen({
  user,
  summary,
  recentLogs,
  activeTransactions,
  refreshing,
  onRefresh,
  onOpenScan,
  onOpenRiwayat,
}: {
  user: AuthUser;
  summary: SatpamSummary;
  recentLogs: GateLog[];
  activeTransactions: UsageTransaction[];
  refreshing: boolean;
  onRefresh: () => void;
  onOpenScan: (mode: 'keluar' | 'kembali') => void;
  onOpenRiwayat: () => void;
}) {
  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.green]} />
      }
    >
      <View style={styles.heroCard}>
        <Text style={styles.heroSub}>Pos Keamanan · Petugas Aktif</Text>
        <Text style={styles.heroName}>{user.name}</Text>
        <Text style={styles.heroMeta}>
          @{user.username} · {user.unit}
        </Text>

        <View style={styles.scanActions}>
          <PrimaryButton
            title="Scan Keluar"
            icon="log-out-outline"
            onPress={() => onOpenScan('keluar')}
            style={styles.scanOutBtn}
          />
          <PrimaryButton
            title="Scan Kembali"
            icon="log-in-outline"
            onPress={() => onOpenScan('kembali')}
            style={styles.scanInBtn}
          />
        </View>
      </View>

      <View style={styles.statsRow}>
        <Card style={styles.statCard}>
          <Ionicons name="arrow-up-circle-outline" size={22} color={colors.goldDark} />
          <Text style={[styles.statVal, { color: colors.goldDark }]}>{summary.keluarToday}</Text>
          <Text style={styles.statLbl}>Keluar Hari Ini</Text>
        </Card>
        <Card style={styles.statCard}>
          <Ionicons name="arrow-down-circle-outline" size={22} color={colors.green} />
          <Text style={[styles.statVal, { color: colors.greenDark }]}>{summary.kembaliToday}</Text>
          <Text style={styles.statLbl}>Kembali Hari Ini</Text>
        </Card>
        <Card style={styles.statCard}>
          <Ionicons name="car-outline" size={22} color={colors.warning} />
          <Text style={[styles.statVal, { color: colors.warning }]}>{summary.sedangDiluar}</Text>
          <Text style={styles.statLbl}>Masih di Luar</Text>
        </Card>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Kendaraan Sedang di Luar ({activeTransactions.length})</Text>
      </View>

      {activeTransactions.length === 0 ? (
        <Card>
          <Text style={styles.muted}>Seluruh kendaraan tercatat berada di pool saat ini.</Text>
        </Card>
      ) : (
        activeTransactions.slice(0, 5).map((tx) => (
          <Card key={tx.id} style={styles.rowCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>{tx.vehicleName}</Text>
              <PlateBadge plate={tx.plate} />
            </View>
            <Text style={styles.meta}>Peminjam: {tx.borrower}</Text>
            <Text style={styles.metaSmall}>Petugas keluar: {tx.checkoutOfficerName}</Text>
          </Card>
        ))
      )}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Aktivitas Scan Terbaru</Text>
        <Text style={styles.linkText} onPress={onOpenRiwayat}>
          Lihat Riwayat
        </Text>
      </View>

      {recentLogs.length === 0 ? (
        <Card>
          <Text style={styles.muted}>Belum ada aktivitas pemindaian QR yang tercatat.</Text>
        </Card>
      ) : (
        recentLogs.slice(0, 3).map((log) => {
          const isFailed = log.outcome === 'REJECTED' || log.direction === 'anomali';
          return (
            <Card key={log.id} style={styles.rowCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>{log.vehicleName}</Text>
                <Text
                  style={[
                    styles.outcomeBadge,
                    { color: isFailed ? colors.danger : colors.greenDark },
                  ]}
                >
                  {isFailed ? 'Gagal' : log.direction === 'keluar' ? 'Keluar' : 'Kembali'}
                </Text>
              </View>
              <Text style={styles.metaSmall}>
                {log.plate} · {log.timeFull}
              </Text>
            </Card>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 14,
    paddingBottom: 28,
  },
  heroCard: {
    backgroundColor: colors.greenDark,
    borderRadius: 20,
    padding: 20,
    gap: 4,
  },
  heroSub: {
    color: '#D5E8D9',
    fontSize: 12,
    fontWeight: '600',
  },
  heroName: {
    color: colors.white,
    fontSize: 22,
    fontWeight: '800',
  },
  heroMeta: {
    color: '#E9F4E7',
    fontSize: 12,
    marginBottom: 14,
  },
  scanActions: {
    flexDirection: 'row',
    gap: 10,
  },
  scanOutBtn: {
    flex: 1,
    backgroundColor: colors.gold,
    borderColor: colors.gold,
  },
  scanInBtn: {
    flex: 1,
    backgroundColor: colors.green,
    borderColor: colors.green,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statCard: {
    flex: 1,
    padding: 12,
    alignItems: 'center',
    gap: 4,
  },
  statVal: {
    fontSize: 24,
    fontWeight: '800',
  },
  statLbl: {
    fontSize: 11,
    color: colors.textMuted,
    textAlign: 'center',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  linkText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.green,
  },
  rowCard: {
    gap: 6,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
    flexShrink: 1,
  },
  meta: {
    fontSize: 13,
    color: colors.text,
  },
  metaSmall: {
    fontSize: 12,
    color: colors.textMuted,
  },
  muted: {
    fontSize: 13,
    color: colors.textMuted,
  },
  outcomeBadge: {
    fontSize: 12,
    fontWeight: '800',
  },
});
