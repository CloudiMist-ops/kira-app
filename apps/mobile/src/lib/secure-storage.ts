import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Keeps the login session in the iOS Keychain. A session can be longer than one Keychain item should be,
 * so it is stored in numbered pieces; the count is written last, so a half-finished write is never read.
 */
const SIZE = 1800;
const options: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
const safe = (key: string) => key.replace(/[^\w.-]/g, '_');

const native = {
  async getItem(key: string) {
    const count = Number(await SecureStore.getItemAsync(`${safe(key)}.n`, options));
    if (!count) return null;
    const parts = await Promise.all(Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(`${safe(key)}.${i}`, options)));
    return parts.some((p) => p === null) ? null : parts.join('');
  },
  async setItem(key: string, value: string) {
    await native.removeItem(key);
    const parts = value.match(new RegExp(`[\\s\\S]{1,${SIZE}}`, 'g')) ?? [];
    for (const [i, part] of parts.entries()) await SecureStore.setItemAsync(`${safe(key)}.${i}`, part, options);
    await SecureStore.setItemAsync(`${safe(key)}.n`, String(parts.length), options);
  },
  async removeItem(key: string) {
    const count = Number(await SecureStore.getItemAsync(`${safe(key)}.n`, options));
    await SecureStore.deleteItemAsync(`${safe(key)}.n`, options);
    for (let i = 0; i < count; i++) await SecureStore.deleteItemAsync(`${safe(key)}.${i}`, options);
  },
};

const web = {
  getItem: async (key: string) => globalThis.localStorage?.getItem(key) ?? null,
  setItem: async (key: string, value: string) => { globalThis.localStorage?.setItem(key, value); },
  removeItem: async (key: string) => { globalThis.localStorage?.removeItem(key); },
};

export const secureStorage = Platform.OS === 'web' ? web : native;
