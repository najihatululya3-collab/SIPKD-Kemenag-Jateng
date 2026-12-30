import React from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  Card,
  PlateBadge,
  PrimaryButton,
  RequestStatusBadge,
  VehicleStatusBadge,
} from '../../components/ui';
import { colors } from '../../theme/colors';
import type {
  AuthUser,
  PegawaiLoanRequest,
  PegawaiPolicy,
  PegawaiVehicle,
} from '../../types';

export function PegawaiHomeScreen({
  user,
  vehicles,
  requests,
  policy,
  refreshing,
  onRefresh,
  onOpenAjukan,
  onOpenVehicles,
  onOpenRiwayat,
}: {
  user: AuthUser;
  vehicles: PegawaiVehicle[];
  requests: PegawaiLoanRequest[];
  policy: PegawaiPolicy;
  refreshing: boolean;
  onRefresh: () => void;
  onOpenAjukan: (vehicleId?: string) => void;
  onOpenVehicles: () => void;
  onOpenRiwayat: () => void;
}) {
  const waiting = requests.filter((r) => r.status === 'menunggu');
  const approved = requests.filter((r) => r.status === 'disetujui');
  const availableCount = vehicles.filter((v) => v.status === 'tersedia').length;
  const maintenanceCount = vehicles.filter((v) => v.status === 'perawatan').length;

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.green]} />
      }
    >
      <View style={styles.greetingCard}>
        <Text style={styles.greetingSub}>Assalamu&apos;alaikum,</Text>
        <Text style={styles.greetingName}>{user.name}</Text>
        <Text style={styles.greetingUnit}>
          {user.unit} · NIP {user.nip}
        </Text>
        <PrimaryButton
          title="Ajukan Peminjaman Baru"
          icon="add-circle-outline"
          onPress={() => onOpenAjukan()}
          style={styles.ctaBtn}
        />
      </View>

      <View style={styles.statsGrid}>
        <Card style={styles.statCard}>
          <Ionicons name="document-text-outline" size={20} color={colors.green} />
          <Text style={styles.statValue}>{requests.length}</Text>
          <Text style={styles.statLabel}>Total Pengajuan</Text>
        </Card>
        <Card style={styles.statCard}>
          <Ionicons name="hourglass-outline" size={20} color={colors.goldDark} />
          <Text style={[styles.statValue, { color: colors.goldDark }]}>{waiting.length}</Text>
          <Text style={styles.statLabel}>Menunggu Persetujuan</Text>
        </Card>
        <Card style={styles.statCard}>
          <Ionicons name="checkmark-circle-outline" size={20} color={colors.greenDark} />
          <Text style={[styles.statValue, { color: colors.greenDark }]}>{approved.length}</Text>
          <Text style={styles.statLabel}>Disetujui</Text>
        </Card>
        <Card style={styles.statCard}>
          <Ionicons name="car-outline" size={20} color={colors.green} />
          <Text style={styles.statValue}>{availableCount}</Text>
          <Text style={styles.statLabel}>Unit Tersedia</Text>
        </Card>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Pengajuan Menunggu &amp; Disetujui</Text>
        <TouchableOpacity onPress={onOpenRiwayat}>
          <Text style={styles.linkText}>Lihat Semua</Text>
        </TouchableOpacity>
      </View>

      {[...waiting, ...approved].slice(0, 3).length === 0 ? (
        <Card>
          <Text style={styles.muted}>
            Belum ada pengajuan aktif. Pengajuan wajib minimal {policy.minLeadDays || 7} hari
            kalender sebelum tanggal mulai peminjaman.
          </Text>
        </Card>
      ) : (
        [...waiting, ...approved].slice(0, 3).map((item) => (
          <Card key={item.id} style={styles.listCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.reqId}>#{item.id}</Text>
              <RequestStatusBadge status={item.status} />
            </View>
            <Text style={styles.cardTitle}>{item.vehicleName}</Text>
            <View style={styles.rowGap}>
              <PlateBadge plate={item.plate} />
              <Text style={styles.mutedSmall} numberOfLines={1}>
                {item.destination}
              </Text>
            </View>
            <Text style={styles.scheduleText}>{item.scheduleLabel}</Text>
          </Card>
        ))
      )}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Informasi Armada</Text>
        <TouchableOpacity onPress={onOpenVehicles}>
          <Text style={styles.linkText}>Daftar Kendaraan</Text>
        </TouchableOpacity>
      </View>

      <Card style={styles.fleetSummary}>
        <Text style={styles.fleetSummaryText}>
          Total armada aktif: <Text style={styles.bold}>{vehicles.length}</Text> unit ·{' '}
          <Text style={styles.bold}>{availableCount}</Text> tersedia ·{' '}
          <Text style={styles.bold}>{maintenanceCount}</Text> dalam perawatan.
        </Text>
      </Card>

      {vehicles.slice(0, 3).map((v) => (
        <Card key={v.id} style={styles.listCard}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.cardTitle}>{v.name}</Text>
              <Text style={styles.mutedSmall}>
                {v.brand || '-'} · {v.transmission} · {v.seats} kursi
              </Text>
            </View>
            <VehicleStatusBadge status={v.status} />
          </View>
          <View style={styles.rowBetween}>
            <PlateBadge plate={v.plate} />
            {v.status !== 'perawatan' && (
              <TouchableOpacity onPress={() => onOpenAjukan(v.id)}>
                <Text style={styles.linkText}>Ajukan Unit Ini</Text>
              </TouchableOpacity>
            )}
          </View>
        </Card>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 14,
    paddingBottom: 28,
  },
  greetingCard: {
    backgroundColor: colors.greenDark,
    borderRadius: 20,
    padding: 20,
    gap: 4,
  },
  greetingSub: {
    color: '#D5E8D9',
    fontSize: 13,
  },
  greetingName: {
    color: colors.white,
    fontSize: 22,
    fontWeight: '800',
  },
  greetingUnit: {
    color: '#E9F4E7',
    fontSize: 12,
    marginBottom: 12,
  },
  ctaBtn: {
    backgroundColor: colors.gold,
    borderColor: colors.gold,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statCard: {
    width: '48%',
    flexGrow: 1,
    gap: 4,
    padding: 14,
  },
  statValue: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.text,
  },
  statLabel: {
    fontSize: 12,
    color: colors.textMuted,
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
  listCard: {
    gap: 8,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rowGap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  reqId: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.green,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  scheduleText: {
    fontSize: 12,
    color: colors.textMuted,
  },
  muted: {
    fontSize: 13,
    color: colors.textMuted,
    lineHeight: 19,
  },
  mutedSmall: {
    fontSize: 12,
    color: colors.textMuted,
    flexShrink: 1,
  },
  fleetSummary: {
    backgroundColor: colors.greenTint,
    borderColor: '#B7DFB1',
  },
  fleetSummaryText: {
    fontSize: 13,
    color: colors.greenDark,
    lineHeight: 19,
  },
  bold: {
    fontWeight: '800',
  },
});
