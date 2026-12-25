import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useT } from '@/lib/i18n';
import { space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';
import { Txt } from './ui';

export interface Slice { key: string; label: string; color: string; value: number }
/** Labels are shown as given. Category share: the five largest, the rest as one slice. */
export function Donut({ slices }: { slices: Slice[] }) {
  const { colors } = useTheme();
  const t = useT();
  const total = slices.reduce((a, s) => a + s.value, 0);
  const rest = slices.slice(5).reduce((a, s) => a + s.value, 0);
  const shown = [...slices.slice(0, 5), ...(rest ? [{ key: 'rest', label: t('Everything else'), color: colors.muted, value: rest }] : [])];
  const r = 42, round = 2 * Math.PI * r;
  let before = 0;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
      <Svg width={110} height={110} viewBox="0 0 110 110">
        {shown.map((s) => {
          const length = (s.value / total) * round, offset = -before; before += length;
          return <Circle key={s.key} cx={55} cy={55} r={r} fill="none" stroke={s.color} strokeWidth={18} strokeDasharray={`${Math.max(length - (shown.length > 1 ? 2 : 0), 0.5)} ${round}`} strokeDashoffset={offset} transform="rotate(-90 55 55)" />;
        })}
      </Svg>
      <View style={{ flex: 1, gap: 4 }}>
        {shown.map((s) => (
          <View key={s.key} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: s.color }} />
            <Txt raw kind="small" color={colors.ink} numberOfLines={1} style={{ flex: 1 }}>{s.label}</Txt>
            <Txt kind="small" color={colors.ink} style={{ fontWeight: '600' }}>{Math.round((s.value * 100) / total)}%</Txt>
          </View>
        ))}
      </View>
    </View>
  );
}
