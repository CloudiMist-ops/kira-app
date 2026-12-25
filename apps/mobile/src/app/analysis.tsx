import { dateStr, formatMYR, monthLabel, monthOf } from '@olw/core';
import { useState } from 'react';
import { View } from 'react-native';
import { MonthPicker } from '@/components/money';
import { Card, Empty, Loading, Problem, Screen, Txt } from '@/components/ui';
import { useAnalysis, useMonthlySpending } from '@/data/planner';
import { useCategoryNames } from '@/data/queries';
import { useNameOf, useT } from '@/lib/i18n';
import { space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';

export default function Analysis() {
  const { colors } = useTheme();
  const t = useT(); const nameOf = useNameOf();
  const thisMonth = monthOf(dateStr(new Date()));
  const [month, setMonth] = useState(thisMonth);
  const analysis = useAnalysis(month); const trend = useMonthlySpending(month, 6); const categories = useCategoryNames();
  const a = analysis.data;
  const label = (id: string | null) => { const c = categories.data?.find((x) => x.id === id); return c ? `${c.emoji}  ${nameOf(c.name)}` : t('Other category'); };
  const row = (name: string, value: string, detail?: string) => <View key={name} style={{ flexDirection: 'row', gap: space.md }}><View style={{ flex: 1 }}><Txt raw numberOfLines={1}>{name}</Txt>{detail && <Txt kind="small">{detail}</Txt>}</View><Txt kind="strong">{value}</Txt></View>;
  const change = a && a.before ? Math.round(((a.spent - a.before) * 100) / a.before) : null;
  const bars = [...(trend.data ?? [])].reverse(); const top = Math.max(1, ...bars.map((b) => b.sen));
  const period = month === thisMonth ? 'the same days last month' : 'the month before';
  return (
    <Screen top={false}>
      <MonthPicker month={month} onChange={setMonth} />
      {analysis.isPending ? <Loading /> : !a ? <Problem error={analysis.error} retry={() => void analysis.refetch()} /> : a.spent === 0 && a.before === 0 ? <Card><Empty title="Nothing to analyse" body="There is no spending in this month." /></Card> : (
        <>
          <Card style={{ gap: space.sm }}>
            <Txt kind="hero" adjustsFontSizeToFit numberOfLines={1}>{formatMYR(a.spent)}</Txt>
            <Txt>{change === null ? `Nothing to compare with in ${period}.` : change === 0 ? `About the same as ${period}.` : `${Math.abs(change)}% ${change > 0 ? 'more' : 'less'} than ${period}.`}</Txt>
            <Txt kind="small">{formatMYR(Math.round(a.spent / a.days))} a day on average</Txt>
          </Card>
          {bars.length > 1 && (
            <Card style={{ gap: space.md }}>
              <Txt kind="heading">By month</Txt>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.sm }}>
                {bars.map((b) => <View key={b.month} accessible accessibilityLabel={`${t(monthLabel(b.month))}, ${formatMYR(b.sen)}`} style={{ flex: 1, alignItems: 'center', gap: 4 }}><Txt kind="small" maxFontSizeMultiplier={1} style={{ fontSize: 12 }}>{Math.round(b.sen / 100)}</Txt><View style={{ width: '70%', height: Math.max(3, (b.sen / top) * 110), borderRadius: 8, backgroundColor: b.month === month ? colors.accent : colors.primary }} /><Txt kind="small">{monthLabel(b.month).slice(0, 3)}</Txt></View>)}
              </View>
              <Txt kind="small">In ringgit</Txt>
            </Card>
          )}
          <Card style={{ gap: space.md }}>
            <Txt kind="heading">Categories</Txt>
            {a.categories.map((c) => row(label(c.id), formatMYR(c.sen), !a.before ? undefined : c.sen === c.before ? 'No change' : `${formatMYR(Math.abs(c.sen - c.before))} ${c.sen > c.before ? 'more' : 'less'} than ${period}`))}
          </Card>
          {a.merchants.length > 0 && <Card style={{ gap: space.md }}><Txt kind="heading">Top shops</Txt>{a.merchants.map((m) => row(m.name, formatMYR(m.sen)))}</Card>}
          {a.payments.length > 0 && <Card style={{ gap: space.md }}><Txt kind="heading">Paid with</Txt>{a.payments.map((m) => row(nameOf(m.name), formatMYR(m.sen)))}</Card>}
        </>
      )}
    </Screen>
  );
}
