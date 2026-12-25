import { formatMYR, monthLabel, type Health, type MonthStr, type Sen } from '@olw/core';
import { View } from 'react-native';
import { useT } from '@/lib/i18n';
import { space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';
import { Bar, Card, Txt } from './ui';

export function MonthBars({ points, month, hidden = false }: { points: { month: MonthStr; sen: Sen }[]; month: MonthStr; hidden?: boolean }) {
  const { colors } = useTheme();
  const t = useT();
  const sorted = [...points].sort((a, b) => a.month.localeCompare(b.month));
  const top = Math.max(1, ...sorted.map((p) => p.sen));
  if (!sorted.length) return null;
  return (
    <Card style={{ gap: space.sm }}>
      <Txt kind="heading">Spending, last months</Txt>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, height: 140 }}>
        {sorted.map((p) => <View key={p.month} style={{ flex: 1, alignItems: 'center', gap: 4 }}><View accessibilityLabel={`${t(monthLabel(p.month))} ${hidden ? t('hidden') : formatMYR(p.sen)}`} style={{ width: '70%', height: Math.max(4, (p.sen / top) * 110), borderRadius: 8, backgroundColor: p.month === month ? colors.accent : colors.primary }} /><Txt kind="small">{monthLabel(p.month).slice(0, 3)}</Txt></View>)}
      </View>
    </Card>
  );
}

export function HealthCard({ health }: { health: Health }) {
  const { colors } = useTheme();
  return (
    <Card style={{ gap: space.md }}>
      <Txt kind="heading">{`Financial health: ${health.score} / 100`}</Txt>
      <Txt color={health.score >= 50 ? colors.good : colors.danger}>{health.label}</Txt>
      {health.parts.map((p) => <View key={p.label} style={{ gap: 4 }}><View style={{ flexDirection: 'row', gap: space.sm }}><Txt kind="small" style={{ flex: 1 }}>{p.label}</Txt><Txt kind="small">{`${p.got}/${p.of}`}</Txt></View><Bar percent={(p.got * 100) / p.of} height={8} /></View>)}
      <Txt kind="small">A simple guide from your own records, not financial advice.</Txt>
    </Card>
  );
}
