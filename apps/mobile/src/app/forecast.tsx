import { dateStr, formatMYR, monthOf, project, toSen } from '@olw/core';
import { useState } from 'react';
import { View } from 'react-native';
import { Card, Chip, Chips, Field, Loading, Problem, Screen, Txt } from '@/components/ui';
import { useMonthlySpending } from '@/data/planner';
import { useCategories } from '@/data/queries';
import { useNameOf } from '@/lib/i18n';
import { space } from '@/theme/palettes';

const PERIODS = [[1, '1 month'], [3, '3 months'], [12, '1 year'], [36, '3 years'], [60, '5 years'], [120, '10 years']] as const;
export default function Forecast() {
  const nameOf = useNameOf();
  const [months, setMonths] = useState('12'); const [category, setCategory] = useState<string | null>(null); const [saving, setSaving] = useState('');
  const spending = useMonthlySpending(monthOf(dateStr(new Date())), 7, category); const categories = useCategories();
  const n = Number(months); const valid = Number.isInteger(n) && n >= 1 && n <= 120;
  const result = valid && spending.data ? project(spending.data.map((m) => m.sen), n) : null;
  const less = toSen(saving) ?? 0;
  const line = (label: string, value: string, big = false) => <View style={{ flexDirection: 'row', alignItems: 'center' }}><Txt style={{ flex: 1 }}>{label}</Txt><Txt kind={big ? 'title' : 'strong'}>{value}</Txt></View>;
  return (
    <Screen top={false}>
      <View style={{ gap: space.sm }}><Txt kind="strong">How far ahead</Txt><Chips label="Period">{PERIODS.map(([m, label]) => <Chip key={m} label={label} selected={n === m} onPress={() => setMonths(String(m))} />)}</Chips></View>
      <Field label="Or number of months" value={months} onChangeText={setMonths} keyboardType="number-pad" maxLength={3} error={valid ? undefined : 'Enter 1 to 120'} />
      <View style={{ gap: space.sm }}><Txt kind="strong">Spending on</Txt><Chips label="Category"><Chip label="Everything" selected={!category} onPress={() => setCategory(null)} />{categories.data?.map((c) => <Chip raw key={c.id} label={`${c.emoji} ${nameOf(c.name)}`} selected={category === c.id} onPress={() => setCategory(c.id)} />)}</Chips></View>
      <Field label="If I spend less each month by (RM)" value={saving} onChangeText={setSaving} keyboardType="decimal-pad" placeholder="50.00" />
      {spending.isPending ? <Loading /> : spending.error && !spending.data ? <Problem error={spending.error} retry={() => void spending.refetch()} /> : !result ? <Txt kind="small">{valid ? 'There is no spending to estimate from yet.' : ''}</Txt> : (
        <Card style={{ gap: space.md }}>
          {line('Expected', formatMYR(result.base), true)}
          {line('If you are careful', formatMYR(result.low))}
          {line('If you spend more', formatMYR(result.high))}
          {less > 0 && line('You would keep', formatMYR(less * n))}
          <Txt kind="small">{result.monthsUsed ? `Based on your average of ${formatMYR(result.average)} over ${result.monthsUsed} finished ${result.monthsUsed === 1 ? 'month' : 'months'}.` : 'Based on this month only, which is not finished.'}</Txt>
          <Txt kind="small">{result.assumed ? 'With so few months, the range is simply 15% either way.' : 'The range uses your cheapest and most expensive month.'}</Txt>
          <Txt kind="small">{n > 12 ? 'This is arithmetic, not a promise, and the further ahead, the less certain it is.' : 'This is arithmetic, not a promise.'}</Txt>
        </Card>
      )}
    </Screen>
  );
}
