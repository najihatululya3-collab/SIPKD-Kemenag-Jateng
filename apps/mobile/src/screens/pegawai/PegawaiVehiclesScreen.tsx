import React, { useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  Card,
  EmptyState,
  PlateBadge,
  PrimaryButton,
  VehicleStatusBadge,
} from '../../components/ui';
import { colors } from '../../theme/colors';
import type { PegawaiVehicle } from '../../types';

export function PegawaiVehiclesScreen({
  vehicles,
  refreshing,
  onRefresh,
  onSelectVehicleForBooking,
}: {
  vehicles: PegawaiVehicle[];
  refreshing: boolean;
  onRefresh: () => void;
  onSelectVehicleForBooking: (vehicleId: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'semua' | 'tersedia' | 'dipinjam' | 'perawatan'>('semua');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (statusFilter !== 'semua' && v.status !== statusFilter) return false;
      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        v.plate.toLowerCase().includes(q) ||
        (v.brand || '').toLowerCase().includes(q)
      );
    });
  }, [query, statusFilter, vehicles]);

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.green]} />
      }
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={18} color={colors.outline} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Cari nama kendaraan, merek, atau no. polisi..."
          placeholderTextColor={colors.outline}
          style={styles.searchInput}
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {(
          [
            ['semua', 'Semua'],
            ['tersedia', 'Tersedia'],
            ['dipinjam', 'Dipinjam'],
            ['perawatan', 'Perawatan'],
          ] as const
        ).map(([val, label]) => {
          const active = statusFilter === val;
          return (
            <TouchableOpacity
              key={val}
              onPress={() => setStatusFilter(val)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {filtered.length === 0 ? (
        <EmptyState
          icon="car-outline"
          title="Kendaraan Tidak Ditemukan"
          message="Ubah kata kunci pencarian atau filter status kendaraan."
        />
      ) : (
        filtered.map((v) => {
          const isMaintenance = v.status === 'perawatan';
          return (
            <Card key={v.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.title}>{v.name}</Text>
                  <Text style={styles.meta}>
                    {v.brand || '-'} · {v.category.toUpperCase()} · {v.transmission} · {v.year}
                  </Text>
                </View>
                <VehicleStatusBadge status={v.status} />
              </View>

              <View style={styles.rowBetween}>
                <PlateBadge plate={v.plate} />
                <Text style={styles.meta}>{v.seats} kursi</Text>
              </View>

              {v.upcomingBookings.length > 0 ? (
                <View style={styles.slotsBox}>
                  <Text style={styles.slotsTitle}>Jadwal Terpakai / Perawatan Mendatang:</Text>
                  {v.upcomingBookings.slice(0, 3).map((slot, idx) => (
                    <Text key={idx} style={styles.slotItem}>
                      • {slot.scheduleLabel}
                      {slot.type === 'maintenance' ? ' (Perawatan)' : ''}
                    </Text>
                  ))}
                </View>
              ) : (
                <Text style={styles.availableNote}>
                  Tidak ada jadwal bentrok mendatang yang tercatat.
                </Text>
              )}

              <PrimaryButton
                title={isMaintenance ? 'Sedang Dalam Perawatan' : 'Ajukan Peminjaman Unit Ini'}
                icon={isMaintenance ? 'construct-outline' : 'calendar-outline'}
                disabled={isMaintenance}
                variant={isMaintenance ? 'outline' : 'primary'}
                onPress={() => onSelectVehicleForBooking(v.id)}
              />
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
    gap: 12,
    paddingBottom: 28,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.outlineSoft,
    paddingHorizontal: 12,
    minHeight: 46,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: colors.text,
  },
  chips: {
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.outlineSoft,
    backgroundColor: colors.white,
  },
  chipActive: {
    backgroundColor: colors.green,
    borderColor: colors.green,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textMuted,
  },
  chipTextActive: {
    color: colors.white,
  },
  card: {
    gap: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  meta: {
    fontSize: 12,
    color: colors.textMuted,
  },
  slotsBox: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 10,
    gap: 3,
    borderWidth: 1,
    borderColor: colors.outlineSoft,
  },
  slotsTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 2,
  },
  slotItem: {
    fontSize: 12,
    color: colors.textMuted,
  },
  availableNote: {
    fontSize: 12,
    color: colors.greenDark,
    fontWeight: '500',
  },
});
