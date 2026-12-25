import { dateStr, dayLabel, formatMYR, toSen } from '@olw/core';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Chip, Chips, Empty, Field, Loading, Problem, Screen, Txt } from '@/components/ui';
import { useRecurring, useRecurringActions } from '@/data/planner';
import { useCategories } from '@/data/queries';
import { useNameOf } from '@/lib/i18n';
import { space } from '@/theme/palettes';

export default function RecurringScreen() {
  const nameOf = useNameOf(); const list = useRecurring(); const categories = useCategories(); const { add, remove } = useRecurringActions();
  const blank = { name: '', amount: '', day: '', type: 'expense' as 'expense' | 'income', categoryId: null as string | null };
  const [form, setForm] = useState(blank); const [error, setError] = useState(''); const [confirming, setConfirming] = useState<string | null>(null);
  function submit() {
    const sen = toSen(form.amount); const day = Number(form.day);
    if (!form.name.trim() || !sen || sen <= 0) return setError('Enter a name and an amount like 54.90');
    if (!Number.isInteger(day) || day < 1 || day > 31) return setError('Enter a day from 1 to 31');
    if (form.type === 'expense' && !form.categoryId) return setError('Choose a category');
    setError(''); add.mutate({ name: form.name.trim(), sen, day, type: form.type, categoryId: form.type === 'expense' ? form.categoryId : null, today: dateStr(new Date()) }, { onSuccess: () => setForm(blank) });
  }
  return (
    <Screen top={false}>
      <Txt kind="small">These are recorded by themselves on their day, the next time you open the app.</Txt>
      {list.isPending ? <Loading /> : !list.data ? <Problem error={list.error} retry={() => void list.refetch()} /> : list.data.length === 0 ? <Empty title="No regular payments yet" body="Add rent, subscriptions or your salary below." /> : list.data.map((r) => (
        <Card key={r.id} style={{ gap: space.sm }}>
          <View style={{ flexDirection: 'row' }}><View style={{ flex: 1 }}><Txt raw kind="strong">{r.name}</Txt><Txt kind="small">Next on {dayLabel(r.next_due)}</Txt></View><Txt kind="strong">{r.type === 'income' ? '+' : '-'}{formatMYR(r.sen)}</Txt></View>
          <Button look="danger" label={confirming === r.id ? 'Tap again to stop it' : `Stop ${r.name}`} busy={remove.isPending && confirming === r.id} onPress={() => (confirming === r.id ? remove.mutate(r.id) : setConfirming(r.id))} />
        </Card>
      ))}
      <Card style={{ gap: space.md }}>
        <Txt kind="heading">New regular payment</Txt>
        <Chips label="Type"><Chip label="Expense" selected={form.type === 'expense'} onPress={() => setForm({ ...form, type: 'expense' })} /><Chip label="Income" selected={form.type === 'income'} onPress={() => setForm({ ...form, type: 'income' })} /></Chips>
        <Field label="Name" value={form.name} onChangeText={(name) => setForm({ ...form, name })} maxLength={80} placeholder={form.type === 'income' ? 'Salary' : 'Netflix'} />
        <Field label="Amount (RM)" value={form.amount} onChangeText={(amount) => setForm({ ...form, amount })} keyboardType="decimal-pad" placeholder="54.90" />
        <Field label="Day of the month" value={form.day} onChangeText={(day) => setForm({ ...form, day })} keyboardType="number-pad" maxLength={2} hint="29 to 31 become the last day in short months" />
        {form.type === 'expense' && <Chips label="Category">{categories.data?.map((c) => <Chip raw key={c.id} label={`${c.emoji} ${nameOf(c.name)}`} selected={form.categoryId === c.id} onPress={() => setForm({ ...form, categoryId: c.id })} />)}</Chips>}
        <Problem error={error || add.error || remove.error} />
        <Button label="Add payment" busy={add.isPending} onPress={submit} />
      </Card>
    </Screen>
  );
}
