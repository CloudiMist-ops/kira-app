import { Pressable, Switch, Text, View } from 'react-native';
import { usePeople } from '@/data/queries';
import { space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';
import { Txt } from './ui';

export function Check({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="checkbox" aria-checked={on} accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={onPress} hitSlop={8}
      style={{ width: 32, height: 32, borderRadius: 11, borderWidth: 2, borderColor: on ? colors.good : colors.line, backgroundColor: on ? colors.good : colors.card, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontWeight: '800', fontSize: 17 }} maxFontSizeMultiplier={1}>{on ? '✓' : ''}</Text>
    </Pressable>
  );
}
export function Remove({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={{ padding: 6 }}><Text style={{ color: colors.muted, fontSize: 18 }} maxFontSizeMultiplier={1}>✕</Text></Pressable>;
}
/** Only shown once a partner is connected. */
export function ShareSwitch({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const { colors } = useTheme();
  const partner = usePeople().data?.partner;
  if (!partner) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <Txt style={{ flex: 1 }}>Share with partner</Txt>
      <Switch accessibilityLabel="Share with partner" value={value} onValueChange={onChange} trackColor={{ true: colors.accent }} />
    </View>
  );
}
