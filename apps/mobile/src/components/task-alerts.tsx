import { dateStr, dueAlerts } from '@olw/core';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTasks, type Task } from '@/data/tasks';
import { space } from '@/theme/palettes';
import { Button, Card, Txt } from './ui';

export type AlertState = 'on' | 'ask' | 'off';
const supported = () => Platform.OS === 'web' && typeof Notification !== 'undefined';
export const alertState = (): AlertState => (!supported() ? 'off' : Notification.permission === 'granted' ? 'on' : Notification.permission === 'default' ? 'ask' : 'off');
export async function askAlerts() { if (supported()) await Notification.requestPermission(); return alertState(); }

/** Watches the clock while the app is open. */
export function TaskAlerts() {
  const tasks = useTasks().data; const top = useSafeAreaInsets().top;
  const [showing, setShowing] = useState<Task[]>([]);
  useEffect(() => {
    if (!tasks) return;
    const check = () => {
      const now = new Date(), day = dateStr(now);
      const seen: string[] = JSON.parse(localStorage.getItem('olw-alerted') ?? '[]');
      const fresh = dueAlerts(tasks, day, now.getHours() * 60 + now.getMinutes()).filter((t) => !seen.includes(`${day}:${t.id}:${t.data.time}`));
      if (!fresh.length) return;
      localStorage.setItem('olw-alerted', JSON.stringify([...seen, ...fresh.map((t) => `${day}:${t.id}:${t.data.time}`)].slice(-100)));
      setShowing((old) => [...old, ...fresh]);
      if (alertState() === 'on') void navigator.serviceWorker?.ready.then((sw) => Promise.all(fresh.map((t) => sw.showNotification(t.title, { body: t.data.time ?? '', tag: t.id, icon: '/icons/icon-192.png' })))).catch(() => {});
    };
    if (Platform.OS !== 'web') return;
    check();
    const timer = setInterval(check, 20_000);
    return () => clearInterval(timer);
  }, [tasks]);
  if (!showing.length) return null;
  return (
    <View style={{ position: 'absolute', top: top + space.md, left: space.lg, right: space.lg, alignItems: 'center' }}>
      <Card style={{ width: '100%', maxWidth: 560, gap: space.sm }}>
        {showing.map((t) => <Txt raw key={t.id} kind="strong">🔔 {t.data.time} · {t.title}</Txt>)}
        <Button look="soft" label="OK" onPress={() => setShowing([])} />
      </Card>
    </View>
  );
}
