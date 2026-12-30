import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const TOKEN_KEY = 'sipkd_mobile_session_token';

/**
 * Penyimpanan token autentikasi aman.
 * - Android: EncryptedSharedPreferences / Android Keystore melalui Expo SecureStore
 * - iOS: Keychain Services melalui Expo SecureStore
 * - Web preview: Fallback sessionStorage sementara (tidak untuk produksi native)
 */
export async function saveSessionToken(token: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      window.sessionStorage.setItem(TOKEN_KEY, token);
    } catch {
      // Abaikan bila storage tidak tersedia
    }
    return;
  }
  await SecureStore.setItemAsync(TOKEN_KEY, token, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function getSessionToken(): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return window.sessionStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  }
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function clearSessionToken(): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      window.sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      // Abaikan
    }
    return;
  }
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}
