import { dateStr, dayLabel, daysUntil, formatMYR, isValidDate, toDb, toSen, WEDDING_STARTER } from '@olw/core';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Check, itemTitle, Remove, ShareSwitch } from '@/components/planner';
import { Bar, Button, Card, Field, Loading, Problem, Screen, Txt } from '@/components/ui';
import { usePlanner, usePlannerActions, type PlannerItem } from '@/data/life';
import { useT } from '@/lib/i18n';
import { space } from '@/theme/palettes';

export default function Wedding() {
  const t = useT();
  const today = dateStr(new Date());
  const list = usePlanner('wedding'); const { add, change, remove } = usePlannerActions('wedding');
  const [title, setTitle] = useState(''); const [shared, setShared] = useState(true); const [open, setOpen] = useState<string | null>(null);
  const rows = list.data ?? [];
  const sum = (key: string) => rows.reduce((a, r) => a + (r.data[key] ?? 0), 0);
  const budget = sum('budget'), paid = sum('paid'), done = rows.filter((r) => r.done).length;
  const next = rows.filter((r) => !r.done && r.on_date && r.on_date >= today)[0];
  return (
    <Screen top={false}>
      <Card style={{ gap: space.sm }}>
        <Txt kind="heading">💍 {done} of {rows.length} done</Txt>
        <Bar percent={rows.length ? (done * 100) / rows.length : 0} />
        <Txt>Budget {formatMYR(budget)} · Paid {formatMYR(paid)} · Left {formatMYR(budget - paid)}</Txt>
        {next && <Txt raw kind="small">{t('Next: {}, in {} days', itemTitle(next, t), daysUntil(today, next.on_date!))}</Txt>}
      </Card>
      <Problem error={list.error ?? add.error ?? change.error ?? remove.error} />
      {list.isPending ? <Loading /> : !rows.length ? (
        <Card style={{ gap: space.md }}>
          <Txt>Start with a common checklist, then change it to suit you.</Txt>
          <Txt kind="small">Steps and forms differ by state. Check with your district religious office.</Txt>
          <ShareSwitch value={shared} onChange={setShared} />
          <Button label="Use the starter checklist" busy={add.isPending} onPress={() => add.mutate(WEDDING_STARTER.map((step) => ({ title: step, shared })))} />
        </Card>
      ) : (
        <Card style={{ gap: space.md }}>
          {rows.map((r) => (
            <View key={r.id} style={{ gap: space.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                <Check on={r.done} label={itemTitle(r, t)} onPress={() => change.mutate({ id: r.id, done: !r.done })} />
                <Pressable accessibilityRole="button" accessibilityLabel={t('Details of {}', itemTitle(r, t))} onPress={() => setOpen(open === r.id ? null : r.id)} style={{ flex: 1 }}>
                  <Txt raw style={r.done ? { textDecorationLine: 'line-through' } : undefined}>{itemTitle(r, t)}</Txt>
                  <Txt raw kind="small">{[r.on_date && t(dayLabel(r.on_date)), r.data.place, r.data.budget ? formatMYR(r.data.budget) : null].filter(Boolean).join(' · ') || t('Add date, venue and budget')}</Txt>
                </Pressable>
                {r.mine && <Remove name={itemTitle(r, t)} onPress={() => remove.mutate(r.id)} />}
              </View>
              {open === r.id && <Details item={r} busy={change.isPending} save={(patch) => change.mutate({ id: r.id, ...patch }, { onSuccess: () => setOpen(null) })} />}
            </View>
          ))}
        </Card>
      )}
      <Card style={{ gap: space.md }}>
        <Field label="Add another item" value={title} onChangeText={setTitle} maxLength={120} placeholder="Wedding dais" />
        <ShareSwitch value={shared} onChange={setShared} />
        <Button label="Add to checklist" disabled={!title.trim()} onPress={() => add.mutate([{ title: title.trim(), shared }], { onSuccess: () => setTitle('') })} />
      </Card>
    </Screen>
  );
}

function Details({ item, busy, save }: { item: PlannerItem; busy: boolean; save: (patch: { on_date: string | null; data: Record<string, unknown> }) => void }) {
  const [date, setDate] = useState(item.on_date ?? ''); const [place, setPlace] = useState<string>(item.data.place ?? '');
  const [budget, setBudget] = useState(item.data.budget ? toDb(item.data.budget) : ''); const [paid, setPaid] = useState(item.data.paid ? toDb(item.data.paid) : '');
  const money = (v: string) => (v.trim() ? toSen(v) : 0);
  const ok = (date === '' || isValidDate(date)) && (money(budget) ?? -1) >= 0 && (money(paid) ?? -1) >= 0;
  return (
    <View style={{ gap: space.sm }}>
      <Field label="Date" value={date} onChangeText={setDate} placeholder="2027-06-12" hint="Year-month-day" maxLength={10} keyboardType="numbers-and-punctuation" />
      <Field label="Venue or vendor" value={place} onChangeText={setPlace} maxLength={160} />
      <Field label="Budget (RM)" value={budget} onChangeText={setBudget} keyboardType="decimal-pad" />
      <Field label="Paid so far (RM)" value={paid} onChangeText={setPaid} keyboardType="decimal-pad" />
      <Button label="Save details" disabled={!ok} busy={busy} onPress={() => save({ on_date: date || null, data: { ...item.data, place: place.trim(), budget: money(budget), paid: money(paid) } })} />
    </View>
  );
}
