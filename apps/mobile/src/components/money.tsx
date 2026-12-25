import { addMonths, dayLabel, formatMYR, monthLabel, type MonthStr } from '@olw/core';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import type { HistoryRow } from '@/data/queries';
import { useNameOf, useT } from '@/lib/i18n';
import { radius, space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';
import { Txt } from './ui';

export function TransactionRow({ row, showDate = false, hidden = false }: { row: HistoryRow; showDate?: boolean; hidden?: boolean }) {
  const { colors } = useTheme();
  const t = useT(); const nameOf = useNameOf();
  const category = row.category_name && nameOf(row.category_name);
  const title = row.merchant_name ?? row.note ?? category ?? t(row.type === 'income' ? 'Income' : 'Expense');
  const detail = [showDate && t(dayLabel(row.occurred_on)), category !== title && category, row.payment_method_name && nameOf(row.payment_method_name)].filter(Boolean).join(' · ');
  const amount = hidden ? 'RM •••' : `${row.type === 'income' ? '+' : '-'}${formatMYR(row.sen)}`;
  return (
    <Pressable disabled={!row.mine} accessibilityRole={row.mine ? 'button' : undefined} accessibilityLabel={`${title}, ${amount}, ${detail}`}
      onPress={() => router.push({ pathname: '/transaction', params: { id: row.id } })}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 10, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ width: 42, height: 42, borderRadius: radius.sm, backgroundColor: (row.category_color ?? colors.accent) + '26', alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 20 }} maxFontSizeMultiplier={1}>{row.category_emoji ?? (row.type === 'income' ? '💰' : '🍓')}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Txt raw kind="strong" numberOfLines={1}>{title}</Txt>
        {detail !== '' && <Txt raw kind="small" numberOfLines={1}>{detail}</Txt>}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Txt kind="strong" color={row.type === 'income' ? colors.good : undefined}>{amount}</Txt>
        {row.visibility === 'shared' && row.mine && <Txt kind="small">Shared</Txt>}
      </View>
    </Pressable>
  );
}

export function MonthPicker({ month, onChange }: { month: MonthStr; onChange: (m: MonthStr) => void }) {
  const { colors } = useTheme();
  const t = useT();
  const arrow = (label: string, sign: string, by: number) => (
    <Pressable accessibilityRole="button" accessibilityLabel={t(label)} onPress={() => onChange(addMonths(month, by))} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: 28, lineHeight: 32, color: colors.accentText }}>{sign}</Text>
    </Pressable>
  );
  return <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>{arrow('Previous month', '‹', -1)}<Txt kind="heading">{monthLabel(month)}</Txt>{arrow('Next month', '›', 1)}</View>;
}
