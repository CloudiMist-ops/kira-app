import { dateStr, formatMYR, healthScore, monthLabel, monthOf, reportHtml, toCsv, toDb } from '@olw/core';
import { useMutation } from '@tanstack/react-query';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { HealthCard, MonthBars } from '@/components/insights';
import { MonthPicker } from '@/components/money';
import { Button, Card, Loading, Problem, Screen, Txt } from '@/components/ui';
import { useMonthlySpending, useGoals } from '@/data/planner';
import { historyAll, useBudget, useMonth } from '@/data/queries';
import { saveFile } from '@/lib/files';
import { shareText } from '@/lib/share';
import { space } from '@/theme/palettes';

export default function Report() {
  const [month, setMonth] = useState(monthOf(dateStr(new Date())));
  const summary = useMonth(month); const budget = useBudget(month); const trend = useMonthlySpending(month, 6); const savings = useGoals();
  const m = summary.data;
  const saved = (savings.data ?? []).reduce((a, g) => a + g.saved, 0);
  const health = m ? healthScore({ income: m.income, expense: m.expense, budget: budget.data?.total ?? null, saved }) : null;
  const rows = () => historyAll({ month, type: null, category: null, search: '', partner: false });
  const pdf = useMutation({
    mutationFn: async () => {
      const html = reportHtml(`Summary ${monthLabel(month)}`, (await rows()).map((r) => ({ date: r.occurred_on, type: r.type, sen: r.sen, category: r.category_name ?? '', shop: r.merchant_name ?? '', note: r.note ?? '' })));
      if (Platform.OS === 'web') return saveFile(`report-${month.slice(0, 7)}.html`, html, 'text/html');
      const { uri } = await Print.printToFileAsync({ html });
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
    },
  });
  const excel = useMutation({
    mutationFn: async () => {
      const table = [['Date', 'Type', 'Amount (RM)', 'Category', 'Shop', 'Paid with', 'Note'], ...(await rows()).map((r) => [r.occurred_on, r.type, toDb(r.sen), r.category_name ?? '', r.merchant_name ?? '', r.payment_method_name ?? '', r.note ?? ''])];
      await shareText(`summary-${month.slice(0, 7)}.csv`, '\uFEFF' + toCsv(table), 'text/csv', 'public.comma-separated-values-text');
    },
  });
  return (
    <Screen top={false}>
      <MonthPicker month={month} onChange={setMonth} />
      {summary.isPending ? <Loading /> : m && (
        <Card style={{ gap: space.sm }}>
          <Txt>Income {formatMYR(m.income)}</Txt><Txt>Expenses {formatMYR(m.expense)}</Txt><Txt kind="heading">Left {formatMYR(m.income - m.expense)}</Txt>
          <Button label="Download PDF" busy={pdf.isPending} onPress={() => pdf.mutate()} />
          <Button look="soft" label="Download for Excel (CSV)" busy={excel.isPending} onPress={() => excel.mutate()} />
          <Problem error={summary.error ?? pdf.error ?? excel.error} />
        </Card>
      )}
      {health && <HealthCard health={health} />}
      <MonthBars points={trend.data ?? []} month={month} />
    </Screen>
  );
}
