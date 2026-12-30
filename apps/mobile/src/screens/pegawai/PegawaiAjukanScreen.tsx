import React, { useEffect, useMemo, useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import {
  Banner,
  Card,
  LabeledInput,
  PlateBadge,
  PrimaryButton,
  formatWibDateOnly,
  formatWibTimeOnly,
  getWibTodayPlusDays,
} from '../../components/ui';
import { ApiError, apiRequest } from '../../services/api';
import { colors } from '../../theme/colors';
import type {
  PegawaiPolicy,
  PegawaiVehicle,
  SingleVehicleAvailabilityResponse,
} from '../../types';

type PickerTarget = 'startDate' | 'startTime' | 'endDate' | 'endTime' | null;

function combineWib(dateStr: string, timeStr: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !/^\d{2}:\d{2}$/.test(timeStr)) return null;
  const d = new Date(`${dateStr}T${timeStr}:00+07:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function PegawaiAjukanScreen({
  vehicles,
  policy,
  preselectedVehicleId,
  onSuccess,
}: {
  vehicles: PegawaiVehicle[];
  policy: PegawaiPolicy;
  preselectedVehicleId?: string | null;
  onSuccess: () => Promise<void>;
}) {
  const minLeadDays = policy.minLeadDays || 7;
  const minDateStr = useMemo(() => getWibTodayPlusDays(minLeadDays), [minLeadDays]);

  const selectableVehicles = useMemo(
    () => vehicles.filter((v) => v.status !== 'perawatan'),
    [vehicles]
  );

  const [vehicleId, setVehicleId] = useState(
    preselectedVehicleId || selectableVehicles[0]?.id || ''
  );
  const [startDate, setStartDate] = useState(minDateStr);
  const [startTime, setStartTime] = useState('08:00');
  const [endDate, setEndDate] = useState(minDateStr);
  const [endTime, setEndTime] = useState('16:00');
  const [destination, setDestination] = useState('');
  const [keperluan, setKeperluan] = useState('');
  const [needsDriver, setNeedsDriver] = useState(false);

  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);
  const [availabilityMsg, setAvailabilityMsg] = useState<{
    tone: 'success' | 'error' | 'info';
    text: string;
    available: boolean;
  } | null>(null);
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (preselectedVehicleId) {
      setVehicleId(preselectedVehicleId);
    } else if (!vehicleId && selectableVehicles[0]) {
      setVehicleId(selectableVehicles[0].id);
    }
  }, [preselectedVehicleId, selectableVehicles, vehicleId]);

  // Verifikasi ketersediaan langsung ke backend
  useEffect(() => {
    const startObj = combineWib(startDate, startTime);
    const endObj = combineWib(endDate, endTime);
    if (!vehicleId || !startObj || !endObj) {
      setAvailabilityMsg(null);
      return;
    }

    if (endObj.getTime() <= startObj.getTime()) {
      setAvailabilityMsg({
        tone: 'error',
        available: false,
        text: 'Tanggal & waktu kembali harus setelah tanggal & waktu mulai.',
      });
      return;
    }

    let cancelled = false;
    setChecking(true);
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          vehicleId,
          startDatetime: startObj.toISOString(),
          endDatetime: endObj.toISOString(),
        });
        const res = await apiRequest<SingleVehicleAvailabilityResponse>(
          `/api/pegawai/vehicles/check-availability?${params.toString()}`
        );
        if (cancelled) return;
        setAvailabilityMsg({
          tone: res.available ? 'success' : 'error',
          available: res.available,
          text:
            res.reason ||
            (res.available
              ? 'Kendaraan tersedia pada jadwal yang dipilih.'
              : 'Kendaraan tidak tersedia pada jadwal ini.'),
        });
      } catch (err) {
        if (cancelled) return;
        setAvailabilityMsg({
          tone: 'error',
          available: false,
          text: err instanceof ApiError ? err.message : 'Gagal memeriksa ketersediaan ke server.',
        });
      } finally {
        if (!cancelled) setChecking(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [vehicleId, startDate, startTime, endDate, endTime]);

  const handlePickerChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') {
      setPickerTarget(null);
    }
    if (event.type !== 'set' || !selected || !pickerTarget) {
      return;
    }

    if (pickerTarget === 'startDate') {
      const nextDate = formatWibDateOnly(selected);
      setStartDate(nextDate);
      if (nextDate > endDate) setEndDate(nextDate);
    } else if (pickerTarget === 'startTime') {
      setStartTime(formatWibTimeOnly(selected));
    } else if (pickerTarget === 'endDate') {
      setEndDate(formatWibDateOnly(selected));
    } else if (pickerTarget === 'endTime') {
      setEndTime(formatWibTimeOnly(selected));
    }
  };

  const activePickerValue = (): Date => {
    if (pickerTarget === 'startTime') return combineWib(startDate, startTime) || new Date();
    if (pickerTarget === 'endDate') return combineWib(endDate, endTime) || new Date();
    if (pickerTarget === 'endTime') return combineWib(endDate, endTime) || new Date();
    return combineWib(startDate, startTime) || new Date();
  };

  const handleSubmit = async () => {
    setError(null);
    setSuccess(null);

    const startObj = combineWib(startDate, startTime);
    const endObj = combineWib(endDate, endTime);
    if (!vehicleId || !startObj || !endObj) {
      setError('Pilih kendaraan serta lengkapi tanggal dan waktu mulai maupun kembali.');
      return;
    }
    if (destination.trim().length < 3) {
      setError('Tujuan peminjaman wajib diisi minimal 3 karakter.');
      return;
    }
    if (keperluan.trim().length < 5) {
      setError('Keperluan peminjaman wajib diisi minimal 5 karakter.');
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest('/api/pegawai/requests', {
        method: 'POST',
        body: JSON.stringify({
          vehicleId,
          startDatetime: startObj.toISOString(),
          endDatetime: endObj.toISOString(),
          destination: destination.trim(),
          keperluan: keperluan.trim(),
          needsDriver,
        }),
      });
      setDestination('');
      setKeperluan('');
      setNeedsDriver(false);
      setSuccess('Pengajuan peminjaman berhasil dikirim dan menunggu persetujuan Admin.');
      await onSuccess();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal mengirim pengajuan peminjaman.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Banner
        tone="info"
        text={`Pengajuan minimal ${minLeadDays} hari kalender sebelum tanggal mulai (mulai ${minDateStr}). Tanpa upload surat maupun tanda tangan digital.`}
      />

      <Card style={styles.section}>
        <Text style={styles.sectionTitle}>1. Pilih Kendaraan</Text>
        <View style={styles.vehicleList}>
          {vehicles.map((v) => {
            const disabled = v.status === 'perawatan';
            const selected = vehicleId === v.id;
            return (
              <TouchableOpacity
                key={v.id}
                disabled={disabled}
                onPress={() => setVehicleId(v.id)}
                style={[
                  styles.vehicleOption,
                  selected && styles.vehicleOptionSelected,
                  disabled && styles.vehicleOptionDisabled,
                ]}
              >
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.vehicleName}>{v.name}</Text>
                  <Text style={styles.vehicleMeta}>
                    {v.transmission} · {v.seats} kursi
                    {disabled ? ' · Dalam Perawatan' : ''}
                  </Text>
                </View>
                <PlateBadge plate={v.plate} />
                {selected && (
                  <Ionicons name="checkmark-circle" size={20} color={colors.green} />
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </Card>

      <Card style={styles.section}>
        <Text style={styles.sectionTitle}>2. Jadwal Peminjaman (WIB)</Text>
        <View style={styles.grid}>
          <TouchableOpacity
            style={styles.dateBtn}
            onPress={() => setPickerTarget('startDate')}
          >
            <Text style={styles.dateLabel}>Tanggal Mulai</Text>
            <Text style={styles.dateValue}>{startDate}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.dateBtn}
            onPress={() => setPickerTarget('startTime')}
          >
            <Text style={styles.dateLabel}>Waktu Mulai</Text>
            <Text style={styles.dateValue}>{startTime} WIB</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.dateBtn}
            onPress={() => setPickerTarget('endDate')}
          >
            <Text style={styles.dateLabel}>Tanggal Kembali</Text>
            <Text style={styles.dateValue}>{endDate}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.dateBtn}
            onPress={() => setPickerTarget('endTime')}
          >
            <Text style={styles.dateLabel}>Waktu Kembali</Text>
            <Text style={styles.dateValue}>{endTime} WIB</Text>
          </TouchableOpacity>
        </View>

        {pickerTarget && (
          <View style={styles.pickerWrap}>
            <DateTimePicker
              value={activePickerValue()}
              mode={pickerTarget.includes('Time') ? 'time' : 'date'}
              is24Hour
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={handlePickerChange}
              minimumDate={
                pickerTarget === 'startDate'
                  ? combineWib(minDateStr, '00:00') || undefined
                  : pickerTarget === 'endDate'
                  ? combineWib(startDate, '00:00') || undefined
                  : undefined
              }
            />
            {Platform.OS === 'ios' && (
              <PrimaryButton
                title="Selesai Memilih"
                variant="outline"
                onPress={() => setPickerTarget(null)}
              />
            )}
          </View>
        )}

        {checking ? (
          <Banner tone="info" text="Memeriksa ketersediaan jadwal di server..." />
        ) : availabilityMsg ? (
          <Banner tone={availabilityMsg.tone} text={availabilityMsg.text} />
        ) : null}
      </Card>

      <Card style={styles.section}>
        <Text style={styles.sectionTitle}>3. Detail Perjalanan</Text>
        <LabeledInput
          label="Tujuan Peminjaman"
          required
          value={destination}
          onChangeText={setDestination}
          placeholder="Contoh: Kankemenag Kab. Magelang"
        />
        <LabeledInput
          label="Keperluan"
          required
          multiline
          value={keperluan}
          onChangeText={setKeperluan}
          placeholder="Jelaskan keperluan perjalanan dinas secara ringkas..."
        />
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setNeedsDriver((prev) => !prev)}
          style={[styles.driverToggle, needsDriver && styles.driverToggleActive]}
        >
          <Ionicons
            name={needsDriver ? 'checkbox' : 'square-outline'}
            size={20}
            color={needsDriver ? colors.green : colors.textMuted}
          />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.driverToggleTitle}>Memerlukan Sopir (Opsional)</Text>
            <Text style={styles.driverToggleHint}>
              Kosongkan bila kendaraan dikemudikan sendiri oleh peminjam.
            </Text>
          </View>
        </TouchableOpacity>
      </Card>

      {error && <Banner tone="error" text={error} />}
      {success && <Banner tone="success" text={success} />}

      <PrimaryButton
        title={submitting ? 'Mengirim...' : 'Kirim Pengajuan'}
        icon="send-outline"
        onPress={handleSubmit}
        loading={submitting}
        disabled={checking || (availabilityMsg !== null && !availabilityMsg.available)}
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
  section: {
    gap: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  vehicleList: {
    gap: 8,
  },
  vehicleOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.outlineSoft,
    borderRadius: 12,
    padding: 12,
    backgroundColor: colors.white,
  },
  vehicleOptionSelected: {
    borderColor: colors.green,
    backgroundColor: colors.greenTint,
  },
  vehicleOptionDisabled: {
    opacity: 0.45,
    backgroundColor: colors.surfaceLow,
  },
  vehicleName: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  vehicleMeta: {
    fontSize: 12,
    color: colors.textMuted,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  dateBtn: {
    width: '48%',
    flexGrow: 1,
    borderWidth: 1,
    borderColor: colors.outlineSoft,
    borderRadius: 12,
    padding: 12,
    backgroundColor: colors.surface,
    gap: 4,
  },
  dateLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
  },
  dateValue: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  pickerWrap: {
    gap: 8,
  },
  driverToggle: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderColor: colors.outlineSoft,
    borderRadius: 12,
    padding: 12,
    backgroundColor: colors.surface,
  },
  driverToggleActive: {
    borderColor: colors.green,
    backgroundColor: colors.greenTint,
  },
  driverToggleTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },
  driverToggleHint: {
    fontSize: 11,
    color: colors.textMuted,
  },
});
