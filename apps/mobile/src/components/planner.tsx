import { Pressable, Switch, Text, View } from 'react-native';
import { WEDDING_STARTER } from '@olw/core';
import type { PlannerItem } from '@/data/life';
import { usePeople } from '@/data/queries';
import { useT, type Translate } from '@/lib/i18n';
import { space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';
import { Txt } from './ui';

export const DAY_TYPES: Record<string, string> = { work: '💼 Work', off: '🛌 Day off', leave: '📝 Leave', vacation: '🏝️ Vacation', plan: '📌 Plan' };
const wordOf = (label: string) => label.split(' ').slice(1).join(' ');
/** The title saved when a day is marked without a note. */
export const plainDayTitle = (type: string) => wordOf(DAY_TYPES[type]!);
/** Titles the app wrote itself (a day type, the starter checklist) follow the language. Typed ones stay as they are. */
export function itemTitle(item: Pick<PlannerItem, 'kind' | 'title' | 'data'>, t: Translate): string {
  const type = DAY_TYPES[item.data.type];
  if (item.kind === 'day' && type && item.title === wordOf(type)) return wordOf(t(type));
  return item.kind === 'wedding' && WEDDING_STARTER.includes(item.title) ? t(item.title) : item.title;
}

/** `label` is read out as it is given. */
export function Check({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="checkbox" aria-checked={on} accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={onPress} hitSlop={8}
      style={{ width: 32, height: 32, borderRadius: 11, borderWidth: 2, borderColor: on ? colors.good : colors.line, backgroundColor: on ? colors.good : colors.card, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontWeight: '800', fontSize: 17 }} maxFontSizeMultiplier={1}>{on ? '✓' : ''}</Text>
    </Pressable>
  );
}
export function Remove({ name, onPress }: { name: string; onPress: () => void }) {
  const { colors } = useTheme();
  const t = useT();
  return <Pressable accessibilityRole="button" accessibilityLabel={t('Remove {}', name)} onPress={onPress} hitSlop={8} style={{ padding: 6 }}><Text style={{ color: colors.muted, fontSize: 18 }} maxFontSizeMultiplier={1}>✕</Text></Pressable>;
}
/** Only shown once a partner is connected. */
export function ShareSwitch({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const { colors } = useTheme();
  const partner = usePeople().data?.partner;
  const t = useT();
  if (!partner) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <Txt style={{ flex: 1 }}>Share with partner</Txt>
      <Switch accessibilityLabel={t('Share with partner')} value={value} onValueChange={onChange} trackColor={{ true: colors.accent }} />
    </View>
  );
}
