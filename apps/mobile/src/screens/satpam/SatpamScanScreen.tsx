import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { BarcodeScanningResult, CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { Banner, Card, LabeledInput, PrimaryButton } from '../../components/ui';
import { ApiError, apiRequest } from '../../services/api';
import { colors } from '../../theme/colors';
import type { GateScanResponse, SatpamScanApiResponse } from '../../types';
import { SatpamScanResultModal } from './SatpamScanResultModal';

export function SatpamScanScreen({
  initialMode = 'keluar',
  onScanCompleted,
}: {
  initialMode?: 'keluar' | 'kembali';
  onScanCompleted: (payload: SatpamScanApiResponse) => void;
}) {
  const [permission, requestPermission] = useCameraPermissions();
  const [mode, setMode] = useState<'keluar' | 'kembali'>(initialMode);
  const [scanning, setScanning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [manualToken, setManualToken] = useState('');
  const [odometer, setOdometer] = useState('');
  const [result, setResult] = useState<GateScanResponse | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lockRef = useRef(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const submitQrToServer = useCallback(
    async (rawToken: string, sourceLabel: string) => {
      const cleaned = rawToken.trim().toUpperCase();
      if (!cleaned || lockRef.current) return;

      lockRef.current = true;
      setSubmitting(true);
      setScanning(false);
      setError(null);

      try {
        const res = await apiRequest<SatpamScanApiResponse>('/api/satpam/scan', {
          method: 'POST',
          body: JSON.stringify({
            qrToken: cleaned,
            mode,
            scannerDevice: sourceLabel,
            odometer: odometer.trim() || undefined,
          }),
        });
        setResult(res.result);
        setModalOpen(true);
        setManualToken('');
        if (res.result.status === 'VALID_KELUAR' || res.result.status === 'VALID_KEMBALI') {
          setOdometer('');
        }
        onScanCompleted(res);
      } catch (err) {
        const message =
          err instanceof ApiError ? err.message : 'Gagal menghubungi server SIPKD saat validasi QR.';
        setError(message);
        setResult({
          status: 'REJECTED',
          title: 'Gagal Memproses Scan',
          message,
        });
        setModalOpen(true);
      } finally {
        setSubmitting(false);
      }
    },
    [mode, odometer, onScanCompleted]
  );

  const handleBarcodeScanned = (event: BarcodeScanningResult) => {
    if (!scanning || submitting || lockRef.current) return;
    if (!event.data) return;
    void submitQrToServer(event.data, 'Kamera HP Mobile Satpam (Expo Camera)');
  };

  const handleStartScan = async () => {
    setError(null);
    if (!permission?.granted) {
      const next = await requestPermission();
      if (!next.granted) {
        setError(
          'Izin kamera ditolak. Aktifkan izin kamera pada pengaturan HP Android/iOS, atau gunakan input kode QR manual.'
        );
        setShowManual(true);
        return;
      }
    }
    lockRef.current = false;
    setScanning(true);
  };

  const handleCloseModal = () => {
    setModalOpen(false);
    lockRef.current = false;
  };

  const permissionDenied = permission && !permission.granted && !permission.canAskAgain;

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.modeSwitch}>
        <TouchableOpacity
          onPress={() => setMode('keluar')}
          style={[styles.modeBtn, mode === 'keluar' && styles.modeBtnActiveOut]}
        >
          <Ionicons
            name="log-out-outline"
            size={18}
            color={mode === 'keluar' ? colors.white : colors.textMuted}
          />
          <Text style={[styles.modeText, mode === 'keluar' && styles.modeTextActive]}>
            Scan Keluar
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setMode('kembali')}
          style={[styles.modeBtn, mode === 'kembali' && styles.modeBtnActiveIn]}
        >
          <Ionicons
            name="log-in-outline"
            size={18}
            color={mode === 'kembali' ? colors.white : colors.textMuted}
          />
          <Text style={[styles.modeText, mode === 'kembali' && styles.modeTextActive]}>
            Scan Kembali
          </Text>
        </TouchableOpacity>
      </View>

      <Card style={styles.cameraCard}>
        <Text style={styles.cardTitle}>
          {mode === 'keluar'
            ? 'Pemindaian Kendaraan Keluar'
            : 'Pemindaian Kendaraan Kembali'}
        </Text>
        <Text style={styles.cardSub}>
          Validasi dilakukan langsung oleh server SIPKD menggunakan waktu resmi server.
        </Text>

        <View style={styles.viewfinder}>
          {scanning && permission?.granted ? (
            <>
              <CameraView
                style={StyleSheet.absoluteFillObject}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={handleBarcodeScanned}
              />
              <View style={styles.overlay} pointerEvents="none">
                <View style={styles.scanFrame} />
                <Text style={styles.overlayLabel}>
                  Arahkan ke QR Code kendaraan ({mode === 'keluar' ? 'Keluar' : 'Kembali'})
                </Text>
              </View>
            </>
          ) : submitting ? (
            <View style={styles.placeholder}>
              <ActivityIndicator size="large" color={colors.gold} />
              <Text style={styles.placeholderTitle}>Memvalidasi QR ke server...</Text>
            </View>
          ) : (
            <View style={styles.placeholder}>
              <Ionicons
                name={permissionDenied ? 'camera-outline' : 'qr-code-outline'}
                size={52}
                color={colors.gold}
              />
              <Text style={styles.placeholderTitle}>
                {permissionDenied
                  ? 'Izin Kamera Diblokir'
                  : 'Kamera QR Siap Diaktifkan'}
              </Text>
              <Text style={styles.placeholderText}>
                {permissionDenied
                  ? 'Buka Pengaturan HP > Aplikasi > SIPKD > Izin > Kamera untuk mengaktifkan pemindaian.'
                  : 'Tekan tombol Mulai Scan untuk membuka kamera belakang HP dan memindai QR kendaraan.'}
              </Text>
            </View>
          )}
        </View>

        {error && <Banner tone="error" text={error} />}

        <View style={styles.actions}>
          {scanning ? (
            <PrimaryButton
              title="Hentikan Kamera"
              icon="stop-circle-outline"
              variant="danger"
              onPress={() => setScanning(false)}
            />
          ) : (
            <PrimaryButton
              title={submitting ? 'Memvalidasi...' : 'Mulai Scan QR'}
              icon="camera-outline"
              loading={submitting}
              onPress={handleStartScan}
            />
          )}

          <PrimaryButton
            title={showManual ? 'Tutup Input Manual' : 'Input Kode QR Manual'}
            icon="keypad-outline"
            variant="outline"
            onPress={() => setShowManual((prev) => !prev)}
          />
        </View>
      </Card>

      {showManual && (
        <Card style={styles.manualCard}>
          <Text style={styles.cardTitle}>Input Manual Kode QR</Text>
          <LabeledInput
            label="Kode Token QR"
            value={manualToken}
            onChangeText={setManualToken}
            placeholder="Contoh: KMG-6E2A9B17"
            autoCapitalize="characters"
            autoCorrect={false}
          />
          <LabeledInput
            label="Odometer KM (Opsional)"
            value={odometer}
            onChangeText={(t) => setOdometer(t.replace(/[^\d]/g, ''))}
            placeholder="Contoh: 14500"
            keyboardType="number-pad"
          />
          <PrimaryButton
            title={mode === 'keluar' ? 'Validasi Scan Keluar' : 'Validasi Scan Kembali'}
            icon="checkmark-circle-outline"
            loading={submitting}
            disabled={!manualToken.trim()}
            onPress={() => void submitQrToServer(manualToken, 'Input Manual Mobile Satpam')}
          />
        </Card>
      )}

      <SatpamScanResultModal
        visible={modalOpen}
        result={result}
        requestedMode={mode}
        onClose={handleCloseModal}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 14,
    paddingBottom: 32,
  },
  modeSwitch: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    padding: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.outlineSoft,
    gap: 6,
  },
  modeBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  modeBtnActiveOut: {
    backgroundColor: colors.goldDark,
  },
  modeBtnActiveIn: {
    backgroundColor: colors.green,
  },
  modeText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textMuted,
  },
  modeTextActive: {
    color: colors.white,
  },
  cameraCard: {
    gap: 12,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  cardSub: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: -6,
    lineHeight: 18,
  },
  viewfinder: {
    width: '100%',
    aspectRatio: 4 / 4,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#0A1F14',
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    backgroundColor: 'rgba(0,0,0,0.22)',
  },
  scanFrame: {
    width: 210,
    height: 210,
    borderWidth: 3,
    borderColor: colors.gold,
    borderRadius: 20,
    backgroundColor: 'transparent',
  },
  overlayLabel: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '700',
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  placeholder: {
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  placeholderTitle: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  placeholderText: {
    color: '#D7E5DA',
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
  actions: {
    gap: 10,
  },
  manualCard: {
    gap: 12,
  },
});
