import React, { useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Card, EmptyState, PlateBadge } from '../../components/ui';
import { colors } from '../../theme/colors';
import type { GateLog } from '../../types';

export function SatpamRiwayatScreen({
  logs,
  refreshing,
  onRefresh,
}: {
  logs: GateLog[];
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const [filter, setFilter] = useState<'semua' | 'keluar' | 'masuk' | 'gagal'>('semua');

  const filtered = useMemo(() => {
    return logs.filter((log) => {
      const failed = log.outcome === 'REJECTED' || log.direction === 'anomali';
      if (filter === 'gagal') return failed;
      if (filter === 'keluar') return !failed && log.direction === 'keluar';
      if (filter === 'masuk') return !failed && log.direction === 'masuk';
      return true;
    });
  }, [filter, logs]);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsScroll}
        contentContainerStyle={styles.chips}
      >
        {(
          [
            ['semua', 'Semua'],
            ['keluar', 'Keluar'],
            ['masuk', 'Kembali'],
            ['gagal', 'Gagal'],
          ] as const
        ).map(([val, label]) => {
          const active = filter === val;
          return (
            <TouchableOpacity
              key={val}
              onPress={() => setFilter(val)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.green]} />
        }
      >
        {filtered.length === 0 ? (
          <EmptyState
            icon="list-outline"
            title="Belum Ada Riwayat Scan"
            message="Tidak ada aktivitas pemindaian QR yang sesuai filter."
          />
        ) : (
          filtered.map((log) => {
            const failed = log.outcome === 'REJECTED' || log.direction === 'anomali';
            const typeLabel =
              log.direction === 'keluar'
                ? 'Keluar'
                : log.direction === 'masuk'
                ? 'Kembali'
                : 'Tidak Valid';
            return (
              <Card key={log.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.title}>{log.vehicleName}</Text>
                  <View
                    style={[
                      styles.badge,
                      { backgroundColor: failed ? colors.dangerSoft : colors.successSoft },
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        { color: failed ? colors.danger : colors.greenDark },
                      ]}
                    >
                      {failed ? 'Gagal' : 'Berhasil'} · {typeLabel}
                    </Text>
                  </View>
                </View>

                <View style={styles.rowBetween}>
                  {log.plate && log.plate !== '-' ? (
                    <PlateBadge plate={log.plate} />
                  ) : (
                    <Text style={styles.metaSmall}>Token: {log.qrToken}</Text>
                  )}
                  <Text style={styles.metaSmall}>{log.timeFull}</Text>
                </View>

                <Text style={styles.meta}>
                  Petugas: <Text style={styles.bold}>{log.officer}</Text>
                  {log.officerUsername ? ` (@${log.officerUsername})` : ''}
                </Text>

                {log.borrower && log.borrower !== '-' && (
                  <Text style={styles.metaSmall}>Peminjam: {log.borrower}</Text>
                )}

                {log.note ? <Text style={styles.note}>{log.note}</Text> : null}
              </Card>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  chipsScroll: {
    flexGrow: 0,
    paddingTop: 12,
  },
  chips: {
    paddingHorizontal: 16,
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.outlineSoft,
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
  container: {
    padding: 16,
    gap: 12,
    paddingBottom: 28,
  },
  card: {
    gap: 6,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
    flexShrink: 1,
  },
  badge: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  meta: {
    fontSize: 12,
    color: colors.text,
  },
  metaSmall: {
    fontSize: 12,
    color: colors.textMuted,
  },
  bold: {
    fontWeight: '700',
  },
  note: {
    fontSize: 12,
    color: colors.textMuted,
    backgroundColor: colors.surface,
    padding: 8,
    borderRadius: 8,
  },
});
