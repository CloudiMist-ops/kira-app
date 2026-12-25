import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import { useT } from '@/lib/i18n';
import { useTheme } from '@/theme/theme';
import { Bear } from './art';
import { Button, Txt } from './ui';

const KEY = 'app-lock';
const GRACE_MS = 60_000;
export const lockSupported = Platform.OS !== 'web';
export const isLockOn = () => lockSupported && SecureStore.getItem(KEY) === '1';

/** Turning the lock on or off needs Face ID or the phone passcode, so a borrowed phone cannot switch it off. */
export async function setLock(on: boolean, promptMessage: string): Promise<boolean> {
  if ((await LocalAuthentication.getEnrolledLevelAsync()) === LocalAuthentication.SecurityLevel.NONE) return false;
  const result = await LocalAuthentication.authenticateAsync({ promptMessage });
  if (result.success) await SecureStore.setItemAsync(KEY, on ? '1' : '0');
  return result.success;
}

export function AppLock({ children }: { children: ReactNode }) {
  const [locked, setLocked] = useState(isLockOn);
  const [covered, setCovered] = useState(false);
  const leftAt = useRef<number | null>(null);
  const { colors } = useTheme();
  const t = useT();

  const unlock = useCallback(async () => {
    const result = await LocalAuthentication.authenticateAsync({ promptMessage: t('Unlock Our Little World') });
    if (result.success) setLocked(false);
  }, [t]);

  useEffect(() => { if (locked) void unlock(); }, [locked, unlock]);
  useEffect(() => {
    if (!lockSupported) return;
    const sub = AppState.addEventListener('change', (state) => {
      setCovered(state !== 'active' && isLockOn()); // hides figures in the app switcher
      if (state === 'background') leftAt.current = Date.now();
      if (state === 'active') {
        if (leftAt.current && Date.now() - leftAt.current > GRACE_MS && isLockOn()) setLocked(true);
        leftAt.current = null;
      }
    });
    return () => sub.remove();
  }, []);

  return (
    <View style={{ flex: 1 }}>
      {children}
      {(locked || covered) && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', gap: 16 }]}>
          <Bear size={140} asleep />
          {locked && <><Txt kind="heading">Locked</Txt><Button label="Unlock" onPress={unlock} /></>}
        </View>
      )}
    </View>
  );
}
