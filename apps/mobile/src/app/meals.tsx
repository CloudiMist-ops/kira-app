import { addDays, dateStr, dayLabel, formatMYR, toSen } from '@olw/core';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Remove, ShareSwitch } from '@/components/planner';
import { Button, Card, Chip, Chips, Field, Problem, Screen, Txt } from '@/components/ui';
import { usePlanner, usePlannerActions } from '@/data/life';
import { useT } from '@/lib/i18n';
import { space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';

const SLOTS: Record<string, string> = { breakfast: '🌅 Breakfast', lunch: '🍱 Lunch', dinner: '🌙 Dinner' };

export default function Meals() {
  const { colors } = useTheme();
  const t = useT();
  const [day, setDay] = useState(dateStr(new Date()));
  const list = usePlanner('meal'); const { add, remove } = usePlannerActions('meal');
  const [slot, setSlot] = useState('breakfast'); const [title, setTitle] = useState(''); const [cost, setCost] = useState(''); const [ingredients, setIngredients] = useState(''); const [shared, setShared] = useState(true);
  const rows = (list.data ?? []).filter((m) => m.on_date === day);
  const sen = cost.trim() ? toSen(cost) : 0;
  const arrow = (label: string, sign: string, by: number) => <Pressable accessibilityRole="button" accessibilityLabel={t(label)} onPress={() => setDay(addDays(day, by))} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 28, color: colors.accentText }}>{sign}</Text></Pressable>;
  return (
    <Screen top={false}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>{arrow('Previous day', '‹', -1)}<Txt kind="heading">{dayLabel(day)}</Txt>{arrow('Next day', '›', 1)}</View>
      <Card style={{ gap: space.md }}>
        {Object.entries(SLOTS).map(([key, label]) => (
          <View key={key} style={{ gap: 4 }}>
            <Txt kind="strong">{label}</Txt>
            {rows.filter((r) => r.data.slot === key).map((r) => (
              <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                <View style={{ flex: 1 }}><Txt raw>{r.title}</Txt>{r.data.ingredients ? <Txt raw kind="small">{r.data.ingredients}</Txt> : null}</View>
                <Txt kind="strong">{formatMYR(r.data.cost ?? 0)}</Txt>
                {r.mine && <Remove name={r.title} onPress={() => remove.mutate(r.id)} />}
              </View>
            ))}
            {!rows.some((r) => r.data.slot === key) && <Txt kind="small">Nothing planned</Txt>}
          </View>
        ))}
        <Txt kind="heading">Cost for the day: {formatMYR(rows.reduce((a, r) => a + (r.data.cost ?? 0), 0))}</Txt>
      </Card>
      <Card style={{ gap: space.md }}>
        <Chips label="Meal">{Object.entries(SLOTS).map(([k, l]) => <Chip key={k} label={l} selected={slot === k} onPress={() => setSlot(k)} />)}</Chips>
        <Field label="Menu" value={title} onChangeText={setTitle} maxLength={120} placeholder="Fried rice" />
        <Field label="Ingredients" value={ingredients} onChangeText={setIngredients} maxLength={800} multiline placeholder="Eggs, rice, sauce" />
        <Field label="Estimated cost (RM)" value={cost} onChangeText={setCost} keyboardType="decimal-pad" />
        <ShareSwitch value={shared} onChange={setShared} />
        <Problem error={list.error ?? add.error ?? remove.error} />
        <Button label="Add to menu" busy={add.isPending} disabled={!title.trim() || sen === null || sen < 0} onPress={() => add.mutate([{ title: title.trim(), on_date: day, data: { slot, cost: sen, ingredients: ingredients.trim() }, shared }], { onSuccess: () => { setTitle(''); setCost(''); setIngredients(''); } })} />
      </Card>
    </Screen>
  );
}
