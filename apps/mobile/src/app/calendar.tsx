import { addDays, dateStr, dayInMonth, dayLabel, formatMYR, monthOf } from '@olw/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { MonthPicker, TransactionRow } from '@/components/money';
import { Button, Card, Loading, Problem, Screen, Txt } from '@/components/ui';
import { useDay, useMonthDays, useRecurring } from '@/data/planner';
import { useT } from '@/lib/i18n';
import { radius, space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';

const short = (sen: number) => (sen >= 100_000 ? `${(sen / 100_000).toFixed(1)}k` : String(Math.round(sen / 100)));
export default function Calendar() {
  const { colors } = useTheme();
  const t = useT();
  const today = dateStr(new Date());
  const [month, setMonth] = useState(monthOf(today)); const [picked, setPicked] = useState(today);
  const days = useMonthDays(month); const recurring = useRecurring(); const day = useDay(picked);
  const blanks = (new Date(`${month}T00:00:00Z`).getUTCDay() + 6) % 7;
  const last = Number(dayInMonth(month, 31).slice(8));
  const cells: (string | null)[] = [...Array<null>(blanks).fill(null), ...Array.from({ length: last }, (_, i) => addDays(month, i))];
  while (cells.length % 7) cells.push(null);
  const byDay = new Map(days.data?.map((d) => [d.day, d]));
  const busiest = Math.max(1, ...(days.data ?? []).map((d) => d.spent));
  const due = (d: string) => recurring.data?.filter((r) => r.next_due === d) ?? [];
  return (
    <Screen top={false}>
      <MonthPicker month={month} onChange={(m) => { setMonth(m); setPicked(m === monthOf(today) ? today : m); }} />
      <Problem error={days.error} retry={() => void days.refetch()} />
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', gap: 4 }}>{[...t('MTWTFSS')].map((d, i) => <Txt raw key={i} kind="small" style={{ flex: 1, textAlign: 'center' }}>{d}</Txt>)}</View>
        {Array.from({ length: cells.length / 7 }, (_, w) => (
          <View key={w} style={{ flexDirection: 'row', gap: 4 }}>
            {cells.slice(w * 7, w * 7 + 7).map((d, i) => {
              if (!d) return <View key={i} style={{ flex: 1, borderWidth: 2, borderColor: 'transparent' }} />;
              const info = byDay.get(d); const bills = due(d);
              return (
                <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: d === picked }} accessibilityLabel={`${t('{}, spent {}', t(dayLabel(d)), formatMYR(info?.spent ?? 0))}${bills.length ? `, ${t('payment due')}` : ''}`} onPress={() => setPicked(d)}
                  style={{ flex: 1, minHeight: 58, borderRadius: radius.sm, alignItems: 'center', paddingTop: 5, borderWidth: 2, borderColor: d === picked ? colors.accent : 'transparent', backgroundColor: info && info.spent > busiest * 0.6 ? colors.soft : colors.card }}>
                  <Txt kind="small" color={colors.ink} style={{ fontWeight: d === today ? '700' : '400' }}>{Number(d.slice(8))}</Txt>
                  <Txt kind="small" maxFontSizeMultiplier={1} style={{ fontSize: 11, lineHeight: 14 }}>{info?.spent ? short(info.spent) : ''}</Txt>
                  <View style={{ flexDirection: 'row', gap: 3 }}>{info && info.income > 0 && <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.good }} />}{bills.length > 0 && <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent }} />}</View>
                </Pressable>
              );
            })}
          </View>
        ))}
        <Txt kind="small">Numbers are ringgit spent. Green dot: income. Pink dot: payment due.</Txt>
      </View>
      <Card>
        <Txt kind="heading">{dayLabel(picked)}</Txt>
        {due(picked).map((r) => <Txt raw key={r.id}>{t('Due: {}, {}', r.name, formatMYR(r.sen))}</Txt>)}
        {day.isPending ? <Loading /> : day.data?.length ? day.data.map((r) => <TransactionRow key={r.id} row={r} />) : <Txt kind="small">{day.error ? 'Could not load this day.' : 'Nothing recorded.'}</Txt>}
        <Button look="plain" label="Add on this day" onPress={() => router.push({ pathname: '/transaction', params: { type: 'expense', date: picked } })} />
      </Card>
    </Screen>
  );
}
