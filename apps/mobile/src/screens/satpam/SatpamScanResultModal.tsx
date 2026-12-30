import React from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, PlateBadge, PrimaryButton } from '../../components/ui';
import { colors } from '../../theme/colors';
import type { GateScanResponse } from '../../types';

export function SatpamScanResultModal({
  visible,
  result,
  requestedMode,
  onClose,
}: {
  visible: boolean;
  result: GateScanResponse | null;
  requestedMode: 'keluar' | 'kembali';
  onClose: () => void;
}) {
  if (!result) return null;

  const isSuccess = result.status === 'VALID_KELUAR' || result.status === 'VALID_KEMBALI';
  const isCooldown = result.status === 'IGNORED_COOLDOWN';
  const accent = isSuccess ? colors.green : isCooldown ? colors.goldDark : colors.danger;
  const bg = isSuccess ? colors.successSoft : isCooldown ? colors.goldSoft : colors.dangerSoft;
  const icon = isSuccess
    ? 'checkmark-circle'
    : isCooldown
    ? 'time'
    : 'close-circle';

  const transactionLabel =
    result.status === 'VALID_KELUAR'
      ? 'Keluar'
      : result.status === 'VALID_KEMBALI'
      ? 'Kembali'
      : requestedMode === 'keluar'
      ? 'Keluar'
      : 'Kembali';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Card style={styles.sheet}>
          <View style={[styles.headerBadge, { backgroundColor: bg }]}>
            <Ionicons name={icon} size={36} color={accent} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.statusTitle, { color: accent }]}>
                {isSuccess ? 'Berhasil' : isCooldown ? 'Diabaikan (Cooldown)' : 'Gagal'}
              </Text>
              <Text style={styles.title}>{result.title}</Text>
            </View>
          </View>

          <Text style={styles.message}>{result.message}</Text>

          <View style={styles.details}>
            <View style={styles.row}>
              <Text style={styles.label}>Kendaraan</Text>
              <Text style={styles.value}>
                {result.vehicle?.name || result.log?.vehicleName || '-'}
              </Text>
            </View>

            <View style={styles.row}>
              <Text style={styles.label}>Nomor Polisi</Text>
              {(result.vehicle?.plate || result.log?.plate) &&
              (result.vehicle?.plate || result.log?.plate) !== '-' ? (
                <PlateBadge plate={result.vehicle?.plate || result.log?.plate || '-'} />
              ) : (
                <Text style={styles.value}>-</Text>
              )}
            </View>

            <View style={styles.row}>
              <Text style={styles.label}>Pegawai Peminjam</Text>
              <Text style={styles.value}>
                {result.usageTransaction?.borrower || result.log?.borrower || '-'}
              </Text>
            </View>

            <View style={styles.row}>
              <Text style={styles.label}>Jenis Transaksi</Text>
              <Text style={styles.value}>{transactionLabel}</Text>
            </View>

            <View style={styles.row}>
              <Text style={styles.label}>Waktu Scan Server</Text>
              <Text style={styles.value}>{result.log?.timeFull || '-'}</Text>
            </View>

            <View style={styles.row}>
              <Text style={styles.label}>Status</Text>
              <Text style={[styles.value, { color: accent, fontWeight: '800' }]}>
                {result.status}
              </Text>
            </View>

            {!isSuccess && result.log?.note ? (
              <View style={styles.reasonBox}>
                <Text style={styles.reasonLabel}>Alasan Kegagalan:</Text>
                <Text style={styles.reasonText}>{result.log.note}</Text>
              </View>
            ) : null}
          </View>

          <PrimaryButton title="Selesai / Pindai Lagi" icon="scan-outline" onPress={onClose} />
        </Card>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.52)',
    justifyContent: 'flex-end',
    padding: 12,
  },
  sheet: {
    gap: 14,
    padding: 20,
    borderRadius: 22,
  },
  headerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 14,
  },
  statusTitle: {
    fontSize: 13,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
  },
  details: {
    gap: 8,
    padding: 12,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.outlineSoft,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  label: {
    fontSize: 12,
    color: colors.textMuted,
  },
  value: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'right',
    flexShrink: 1,
  },
  reasonBox: {
    marginTop: 4,
    padding: 10,
    borderRadius: 10,
    backgroundColor: colors.dangerSoft,
    gap: 2,
  },
  reasonLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.danger,
  },
  reasonText: {
    fontSize: 12,
    color: colors.danger,
    lineHeight: 17,
  },
});
