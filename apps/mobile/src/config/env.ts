import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Konfigurasi tunggal alamat API backend SIPKD.
 *
 * Prioritas pembacaan:
 * 1. Environment variable EXPO_PUBLIC_API_URL (dari apps/mobile/.env atau EAS/CI)
 * 2. app.json -> expo.extra.apiUrl
 *
 * Catatan penting:
 * - Android Emulator: http://10.0.2.2:3000
 * - iOS Simulator (macOS): http://127.0.0.1:3000
 * - HP Fisik Android / iPhone: http://<IP_LAN_KOMPUTER>:3000 (JANGAN gunakan localhost)
 * - Produksi: https://<domain-api-resmi>
 */
function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

export function getApiBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv && fromEnv.trim().length > 0) {
    return normalizeBaseUrl(fromEnv);
  }

  const fromExtra = (Constants.expoConfig?.extra as { apiUrl?: string } | undefined)?.apiUrl;
  if (fromExtra && fromExtra.trim().length > 0) {
    return normalizeBaseUrl(fromExtra);
  }

  return '';
}

export function getApiConfigurationHint(): string {
  if (Platform.OS === 'android') {
    return 'Atur EXPO_PUBLIC_API_URL di apps/mobile/.env (Android Emulator: http://10.0.2.2:3000, HP Fisik: http://<IP_LAN>:3000).';
  }
  if (Platform.OS === 'ios') {
    return 'Atur EXPO_PUBLIC_API_URL di apps/mobile/.env (iOS Simulator: http://127.0.0.1:3000, iPhone Fisik: http://<IP_LAN>:3000).';
  }
  return 'Atur EXPO_PUBLIC_API_URL di apps/mobile/.env menuju alamat server SIPKD yang aktif.';
}

export const API_BASE_URL = getApiBaseUrl();
export const IS_API_CONFIGURED = API_BASE_URL.length > 0;
