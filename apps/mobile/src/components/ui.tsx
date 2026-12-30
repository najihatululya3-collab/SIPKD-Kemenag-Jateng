import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import type { RequestStatus, VehicleStatus } from '../types';

export function formatDateTimeWib(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return `${new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Asia/Jakarta',
    })
      .format(d)
      .replace('.', ':')} WIB`;
  } catch {
    return iso;
  }
}

export function formatWibDateOnly(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatWibTimeOnly(date: Date): string {
  const h = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${min}`;
}

export function getWibTodayPlusDays(days: number): string {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const todayStr = fmt.format(new Date());
  const d = new Date(`${todayStr}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + Math.max(0, Math.round(days)));
  return d.toISOString().slice(0, 10);
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function PrimaryButton({
  title,
  onPress,
  loading,
  disabled,
  icon,
  variant = 'primary',
  style,
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  variant?: 'primary' | 'secondary' | 'danger' | 'outline';
  style?: ViewStyle;
}) {
  const bg =
    variant === 'primary'
      ? colors.green
      : variant === 'secondary'
      ? colors.greenDark
      : variant === 'danger'
      ? colors.danger
      : colors.white;
  const fg = variant === 'outline' ? colors.greenDark : colors.white;
  const border = variant === 'outline' ? colors.outlineSoft : bg;

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.button,
        { backgroundColor: bg, borderColor: border },
        (disabled || loading) && styles.buttonDisabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : icon ? (
        <Ionicons name={icon} size={18} color={fg} />
      ) : null}
      <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>
    </TouchableOpacity>
  );
}

export function LabeledInput({
  label,
  required,
  ...props
}: TextInputProps & { label: string; required?: boolean }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>
        {label}
        {required ? <Text style={{ color: colors.danger }}> *</Text> : null}
      </Text>
      <TextInput
        placeholderTextColor={colors.outline}
        {...props}
        style={[styles.input, props.multiline && styles.textArea, props.style]}
      />
    </View>
  );
}

export function PlateBadge({ plate }: { plate: string }) {
  return (
    <View style={styles.plate}>
      <Text style={styles.plateText}>{plate}</Text>
    </View>
  );
}

export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  const config: Record<RequestStatus, { label: string; bg: string; fg: string }> = {
    menunggu: { label: 'Menunggu', bg: colors.goldSoft, fg: colors.goldDark },
    disetujui: { label: 'Disetujui', bg: colors.greenTint, fg: colors.greenDark },
    ditolak: { label: 'Ditolak', bg: colors.dangerSoft, fg: colors.danger },
    dibatalkan: { label: 'Dibatalkan', bg: colors.surfaceLow, fg: colors.textMuted },
    selesai: { label: 'Selesai', bg: colors.successSoft, fg: colors.greenDark },
  };
  const c = config[status] || config.menunggu;
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      <Text style={[styles.badgeText, { color: c.fg }]}>{c.label}</Text>
    </View>
  );
}

export function VehicleStatusBadge({ status }: { status: VehicleStatus }) {
  const config: Record<VehicleStatus, { label: string; bg: string; fg: string }> = {
    tersedia: { label: 'Tersedia', bg: colors.successSoft, fg: colors.greenDark },
    dipinjam: { label: 'Sedang Dipinjam', bg: colors.goldSoft, fg: colors.goldDark },
    perawatan: { label: 'Perawatan', bg: colors.warningSoft, fg: colors.warning },
    dibooking_hari_ini: { label: 'Dibooking Hari Ini', bg: colors.goldSoft, fg: colors.goldDark },
  };
  const c = config[status] || config.tersedia;
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      <Text style={[styles.badgeText, { color: c.fg }]}>{c.label}</Text>
    </View>
  );
}

export function Banner({
  tone,
  text,
}: {
  tone: 'error' | 'success' | 'info' | 'warning';
  text: string;
}) {
  const map = {
    error: { bg: colors.dangerSoft, border: '#FCA5A5', fg: colors.danger, icon: 'alert-circle' as const },
    success: { bg: colors.successSoft, border: '#86EFAC', fg: colors.greenDark, icon: 'checkmark-circle' as const },
    info: { bg: colors.greenTint, border: '#B7DFB1', fg: colors.greenDark, icon: 'information-circle' as const },
    warning: { bg: colors.goldSoft, border: '#FCD34D', fg: colors.goldDark, icon: 'warning' as const },
  }[tone];

  return (
    <View style={[styles.banner, { backgroundColor: map.bg, borderColor: map.border }]}>
      <Ionicons name={map.icon} size={18} color={map.fg} style={{ marginTop: 1 }} />
      <Text style={[styles.bannerText, { color: map.fg }]}>{text}</Text>
    </View>
  );
}

export function LoadingView({ message = 'Memuat data dari server...' }: { message?: string }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={colors.green} />
      <Text style={styles.loadingText}>{message}</Text>
    </View>
  );
}

export function EmptyState({
  icon = 'document-text-outline',
  title,
  message,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  message: string;
}) {
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={36} color={colors.outline} />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyMessage}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.outlineSoft,
    shadowColor: '#00210E',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  button: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '700',
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.outlineSoft,
    borderRadius: 12,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.text,
  },
  textArea: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
  plate: {
    backgroundColor: colors.plateBg,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  plateText: {
    color: colors.plateText,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  badge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  bannerText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
    backgroundColor: colors.surface,
  },
  loadingText: {
    fontSize: 14,
    color: colors.textMuted,
  },
  empty: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.outlineSoft,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
  },
  emptyMessage: {
    fontSize: 13,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 19,
  },
});
