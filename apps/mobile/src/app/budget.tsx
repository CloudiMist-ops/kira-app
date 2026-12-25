import { dateStr, formatMYR, monthOf, toDb, toSen, type Sen } from '@olw/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { MonthPicker } from '@/components/money';
import { Button, Field, Loading, Problem, Screen, Txt } from '@/components/ui';
import { useBudget, useCategories, useSaveBudget } from '@/data/queries';
import { useNameOf } from '@/lib/i18n';
import { space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';

export default function Budget() {
  const [month, setMonth] = useState(() => monthOf(dateStr(new Date())));
  return <Screen top={false}><MonthPicker month={month} onChange={setMonth} /><MonthBudget key={month} month={month} /></Screen>;
}

function MonthBudget({ month }: { month: string }) {
  const budget = useBudget(month, true); const categories = useCategories();
  if (budget.error || categories.error) return <Problem error={budget.error ?? categories.error} retry={() => { void budget.refetch(); void categories.refetch(); }} />;
  // Wait for the newest figures once. Later refreshes never replace what is being typed.
  if (!budget.isFetchedAfterMount || !budget.data || !categories.data) return <Loading />;
  return <Editor month={month} data={budget.data} categories={categories.data} />;
}

function Editor({ month, data, categories }: { month: string; data: NonNullable<ReturnType<typeof useBudget>['data']>; categories: NonNullable<ReturnType<typeof useCategories>['data']> }) {
  const { colors } = useTheme();
  const nameOf = useNameOf();
  const show = (sen: Sen | null | undefined) => (sen === null || sen === undefined ? '' : toDb(sen));
  const [total, setTotal] = useState(show(data.total));
  const [limits, setLimits] = useState<Record<string, string>>(() => Object.fromEntries(categories.map((c) => [c.id, show(data.limits[c.id])])));
  const [tried, setTried] = useState(false);
  const save = useSaveBudget();
  const bad = (v: string) => v.trim() !== '' && (toSen(v) ?? -1) < 0;
  const planned = Object.values(limits).reduce((sum, v) => sum + Math.max(0, toSen(v) ?? 0), 0);
  const totalSen = toSen(total);

  function submit() {
    setTried(true);
    if (totalSen === null || totalSen <= 0 || Object.values(limits).some(bad)) return;
    const chosen = Object.fromEntries(Object.entries(limits).filter(([, v]) => v.trim() !== '').map(([k, v]) => [k, toSen(v)!]));
    save.mutate({ month, total: totalSen, limits: chosen }, { onSuccess: () => (router.canGoBack() ? router.back() : router.replace('/')) });
  }
  return (
    <View style={{ gap: space.lg }}>
      {data.copied && <Txt kind="small">Filled in from last month. Nothing changes until you save.</Txt>}
      <Field label="Total for the month (RM)" value={total} onChangeText={setTotal} keyboardType="decimal-pad" placeholder="1500.00" error={tried && !(totalSen && totalSen > 0) ? 'Enter an amount like 1500' : undefined} />
      <Txt kind="heading">Limits per category</Txt>
      <Txt kind="small" color={totalSen !== null && planned > totalSen ? colors.danger : undefined}>{formatMYR(planned)} planned{totalSen ? planned > totalSen ? `, ${formatMYR(planned - totalSen)} more than the total` : `, ${formatMYR(totalSen - planned)} not assigned` : ''}. Leave empty for no limit.</Txt>
      {categories.map((c) => <Field key={c.id} label={`${c.emoji}  ${nameOf(c.name)}`} value={limits[c.id] ?? ''} onChangeText={(v) => setLimits((l) => ({ ...l, [c.id]: v }))} keyboardType="decimal-pad" placeholder="No limit" error={tried && bad(limits[c.id] ?? '') ? 'Enter an amount like 250' : undefined} />)}
      <Problem error={save.error} />
      <Button label="Save budget" onPress={submit} busy={save.isPending} />
    </View>
  );
}
