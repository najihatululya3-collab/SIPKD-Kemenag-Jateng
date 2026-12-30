import React, { useMemo, useState } from 'react';
import {
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Banner,
  Card,
  EmptyState,
  LabeledInput,
  PlateBadge,
  PrimaryButton,
  RequestStatusBadge,
  formatDateTimeWib,
} from '../../components/ui';
import { ApiError, apiRequest } from '../../services/api';
import { colors } from '../../theme/colors';
import type { PegawaiLoanRequest } from '../../types';

export function PegawaiRiwayatScreen({
  requests,
  refreshing,
  onRefresh,
}: {
  requests: PegawaiLoanRequest[];
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const [tab, setTab] = useState<'aktif' | 'riwayat'>('aktif');
  const [cancelTarget, setCancelTarget] = useState<PegawaiLoanRequest | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const aktif = useMemo(
    () => requests.filter((r) => r.status === 'menunggu' || r.status === 'disetujui'),
    [requests]
  );
  const riwayat = useMemo(
    () =>
      requests.filter(
        (r) => r.status === 'selesai' || r.status === 'ditolak' || r.status === 'dibatalkan'
      ),
    [requests]
  );

  const list = tab === 'aktif' ? aktif : riwayat;

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    if (cancelReason.trim().length < 3) {
      setCancelError('Alasan pembatalan wajib diisi minimal 3 karakter.');
      return;
    }
    setCancelling(true);
    setCancelError(null);
    try {
      await apiRequest(`/api/pegawai/requests/${encodeURIComponent(cancelTarget.id)}/cancel`, {
        method: 'PATCH',
        body: JSON.stringify({ reason: cancelReason.trim() }),
      });
      setCancelTarget(null);
      setCancelReason('');
      onRefresh();
    } catch (err) {
      setCancelError(err instanceof ApiError ? err.message : 'Gagal membatalkan pengajuan.');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.tabs}>
        <TouchableOpacity
          onPress={() => setTab('aktif')}
          style={[styles.tabBtn, tab === 'aktif' && styles.tabBtnActive]}
        >
          <Text style={[styles.tabText, tab === 'aktif' && styles.tabTextActive]}>
            Aktif ({aktif.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setTab('riwayat')}
          style={[styles.tabBtn, tab === 'riwayat' && styles.tabBtnActive]}
        >
          <Text style={[styles.tabText, tab === 'riwayat' && styles.tabTextActive]}>
            Riwayat ({riwayat.length})
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.green]} />
        }
      >
        {list.length === 0 ? (
          <EmptyState
            icon="time-outline"
            title={tab === 'aktif' ? 'Belum Ada Pengajuan Aktif' : 'Belum Ada Riwayat'}
            message={
              tab === 'aktif'
                ? 'Pengajuan yang menunggu atau disetujui akan muncul di sini.'
                : 'Pengajuan yang selesai, ditolak, atau dibatalkan akan muncul di sini.'
            }
          />
        ) : (
          list.map((req) => (
            <Card key={req.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.reqId}>#{req.id}</Text>
                <RequestStatusBadge status={req.status} />
              </View>

              <View style={styles.rowBetween}>
                <Text style={styles.title}>{req.vehicleName}</Text>
                <PlateBadge plate={req.plate} />
              </View>

              <Text style={styles.meta}>Tujuan: {req.destination}</Text>
              <Text style={styles.meta}>Jadwal: {req.scheduleLabel}</Text>
              <Text style={styles.meta}>
                Sopir:{' '}
                {req.needsDriver
                  ? req.driverName
                    ? `Dengan Sopir (${req.driverName})`
                    : 'Dengan Sopir (Menunggu penugasan)'
                  : 'Tanpa Sopir'}
              </Text>
              <Text style={styles.metaSmall}>
                Diajukan: {formatDateTimeWib(req.createdAt)}
              </Text>

              {(req.gateCheckoutTime || req.gateCheckinTime) && (
                <View style={styles.scanBox}>
                  <Text style={styles.scanItem}>
                    Keluar: <Text style={styles.bold}>{req.gateCheckoutTime || '-'}</Text>
                  </Text>
                  <Text style={styles.scanItem}>
                    Kembali: <Text style={styles.bold}>{req.gateCheckinTime || '-'}</Text>
                  </Text>
                </View>
              )}

              {req.status === 'ditolak' && (req.rejectionReason || req.adminNote) && (
                <Banner
                  tone="error"
                  text={`Alasan Penolakan: ${req.rejectionReason || req.adminNote}`}
                />
              )}

              {req.cancellationReason && (
                <Banner tone="warning" text={`Alasan Pembatalan: ${req.cancellationReason}`} />
              )}

              {(req.status === 'menunggu' || (req.status === 'disetujui' && !req.hasCheckedOut)) && (
                <PrimaryButton
                  title="Batalkan Pengajuan"
                  icon="close-circle-outline"
                  variant="outline"
                  onPress={() => {
                    setCancelTarget(req);
                    setCancelReason('');
                    setCancelError(null);
                  }}
                />
              )}
            </Card>
          ))
        )}
      </ScrollView>

      <Modal
        visible={Boolean(cancelTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setCancelTarget(null)}
      >
        <View style={styles.modalBackdrop}>
          <Card style={styles.modalCard}>
            <Text style={styles.modalTitle}>Batalkan Pengajuan #{cancelTarget?.id}</Text>
            <LabeledInput
              label="Alasan Pembatalan"
              required
              multiline
              value={cancelReason}
              onChangeText={setCancelReason}
              placeholder="Contoh: Jadwal dinas ditunda."
            />
            {cancelError && <Banner tone="error" text={cancelError} />}
            <View style={styles.modalActions}>
              <PrimaryButton
                title="Tutup"
                variant="outline"
                onPress={() => setCancelTarget(null)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                title="Batalkan"
                variant="danger"
                loading={cancelling}
                onPress={handleConfirmCancel}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 8,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.outlineSoft,
    alignItems: 'center',
  },
  tabBtnActive: {
    backgroundColor: colors.green,
    borderColor: colors.green,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textMuted,
  },
  tabTextActive: {
    color: colors.white,
  },
  container: {
    padding: 16,
    gap: 12,
    paddingBottom: 28,
  },
  card: {
    gap: 8,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  reqId: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.green,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
    flexShrink: 1,
  },
  meta: {
    fontSize: 13,
    color: colors.text,
  },
  metaSmall: {
    fontSize: 11,
    color: colors.textMuted,
  },
  scanBox: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 10,
    gap: 4,
    borderWidth: 1,
    borderColor: colors.outlineSoft,
  },
  scanItem: {
    fontSize: 12,
    color: colors.textMuted,
  },
  bold: {
    fontWeight: '700',
    color: colors.text,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    gap: 12,
    padding: 20,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
  },
});
