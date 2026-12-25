import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { isLockOn, lockSupported, setLock } from '@/components/app-lock';
import { Button, Card, Chip, Chips, Screen, Txt } from '@/components/ui';
import { usePartnerRequests, usePeople, useSaveProfile } from '@/data/queries';
import { useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';

export default function Settings() {
  const { colors, settings, apply } = useTheme();
  const t = useT();
  const saveProfile = useSaveProfile();
  const quick = (patch: Partial<typeof settings>) => { const next = { ...settings, ...patch }; apply(next); saveProfile.mutate({ theme: next }); };
  const { session } = useSession();
  const people = usePeople().data;
  const waiting = usePartnerRequests().data?.incoming.length;
  const [lock, setLockState] = useState(isLockOn);
  const [lockNote, setLockNote] = useState('');
  const link = (title: string, detail: string, href: Href) => (
    <Pressable accessibilityRole="button" onPress={() => router.push(href)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', minHeight: 60, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ flex: 1 }}><Txt kind="strong">{title}</Txt><Txt kind="small">{detail}</Txt></View><Txt color={colors.muted}>›</Txt>
    </Pressable>
  );
  return (
    <Screen>
      <Txt kind="title">Settings</Txt>
      <Card style={{ gap: space.md }}>
        <Chips label="Appearance"><Chip label="Day mode" selected={!colors.dark} onPress={() => quick({ mode: 'light' })} /><Chip label="Dark mode" selected={colors.dark} onPress={() => quick({ mode: 'dark' })} /></Chips>
        <Chips label="Language"><Chip label="English" selected={settings.lang === 'en'} onPress={() => quick({ lang: 'en' })} /><Chip label="Bahasa Melayu" selected={settings.lang === 'ms'} onPress={() => quick({ lang: 'ms' })} /></Chips>
      </Card>
      <Card>
        {link('Theme & wallpaper', 'Colours, light or dark, your own picture', '/theme')}
        {link('Categories', 'Add your own or remove some', '/categories')}
        {link('Partner', people?.partner ? t('Connected with {}', people.partner.display_name || t('your partner')) : waiting ? '💌 A request is waiting for you' : 'Not connected', '/partner')}
        {link('AI analysis', 'Ask Gemini about a month', '/ai')}
        {link('Reminders', 'Bills, road tax and dates', '/reminders')}
        {link('Google Drive & Calendar', 'Receipt originals and task reminders', '/drive')}
        {link('Import', 'From a Kira backup or a CSV file', '/import-kira')}
        {link('Account & data', session?.user.email ?? '', '/account')}
      </Card>
      {lockSupported && (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View style={{ flex: 1 }}><Txt kind="strong">App lock</Txt><Txt kind="small">{lockNote || 'Ask for Face ID or the phone passcode when opening the app'}</Txt></View>
          <Switch accessibilityLabel={t('App lock')} value={lock} trackColor={{ true: colors.accent }} onValueChange={async (on) => { const changed = await setLock(on, t(on ? 'Turn on app lock' : 'Turn off app lock')); if (changed) setLockState(on); setLockNote(changed ? '' : 'Not changed. Set up Face ID or a passcode in iPhone Settings first.'); }} />
        </Card>
      )}
      <Button look="plain" label="Sign out" onPress={() => void supabase.auth.signOut({ scope: 'local' })} />
    </Screen>
  );
}
