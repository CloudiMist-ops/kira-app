import { addDays, dateStr, dayInMonth, dayLabel, monthOf } from '@olw/core';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { MonthPicker } from '@/components/money';
import { Remove, ShareSwitch } from '@/components/planner';
import { Button, Card, Chip, Chips, Field, Problem, Screen, Txt } from '@/components/ui';
import { usePlanner, usePlannerActions } from '@/data/life';
import { usePeople } from '@/data/queries';
import { radius, space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';

const TYPES: Record<string, string> = { work: '💼 Work', off: '🛌 Day off', leave: '📝 Leave', vacation: '🏝️ Vacation', plan: '📌 Plan' };

export default function Schedule() {
  const { colors } = useTheme();
  const today = dateStr(new Date());
  const [month, setMonth] = useState(monthOf(today)); const [picked, setPicked] = useState(today);
  const list = usePlanner('day'); const { add, remove } = usePlannerActions('day');
  const partner = usePeople().data?.partner;
  const [type, setType] = useState('work'); const [note, setNote] = useState(''); const [shared, setShared] = useState(true);
  // Two colours: mine and my partner's.
  const colour = (mine: boolean) => (mine ? colors.accent : colors.good);
  const blanks = (new Date(`${month}T00:00:00Z`).getUTCDay() + 6) % 7;
  const last = Number(dayInMonth(month, 31).slice(8));
  const cells: (string | null)[] = [...Array<null>(blanks).fill(null), ...Array.from({ length: last }, (_, i) => addDays(month, i))];
  while (cells.length % 7) cells.push(null);
  const on = (d: string) => (list.data ?? []).filter((i) => i.on_date === d);
  return (
    <Screen top={false}>
      <MonthPicker month={month} onChange={(m) => { setMonth(m); setPicked(m === monthOf(today) ? today : m); }} />
      <View style={{ flexDirection: 'row', gap: space.lg }}>
        <Txt kind="small" color={colour(true)}>● Me</Txt>{partner && <Txt kind="small" color={colour(false)}>● {partner.display_name || 'Partner'}</Txt>}
      </View>
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', gap: 4 }}>{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <Txt key={i} kind="small" style={{ flex: 1, textAlign: 'center' }}>{d}</Txt>)}</View>
        {Array.from({ length: cells.length / 7 }, (_, w) => (
          <View key={w} style={{ flexDirection: 'row', gap: 4 }}>
            {cells.slice(w * 7, w * 7 + 7).map((d, i) => d ? (
              <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: d === picked }} accessibilityLabel={`${dayLabel(d)}${on(d).map((x) => `, ${x.mine ? 'me' : 'partner'} ${x.title}`).join('')}`} onPress={() => setPicked(d)}
                style={{ flex: 1, minHeight: 56, borderRadius: radius.sm, alignItems: 'center', paddingTop: 5, gap: 3, borderWidth: 2, borderColor: d === picked ? colors.accent : 'transparent', backgroundColor: colors.card }}>
                <Txt kind="small" color={colors.ink} style={{ fontWeight: d === today ? '800' : '400' }}>{Number(d.slice(8))}</Txt>
                {on(d).slice(0, 3).map((x) => <View key={x.id} style={{ width: '78%', height: 5, borderRadius: 3, backgroundColor: colour(x.mine) }} />)}
              </Pressable>
            ) : <View key={i} style={{ flex: 1, borderWidth: 2, borderColor: 'transparent' }} />)}
          </View>
        ))}
      </View>
      <Problem error={list.error ?? add.error ?? remove.error} />
      <Card style={{ gap: space.md }}>
        <Txt kind="heading">{dayLabel(picked)}</Txt>
        {on(picked).map((x) => (
          <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <View style={{ width: 8, height: 32, borderRadius: 4, backgroundColor: colour(x.mine) }} />
            <View style={{ flex: 1 }}><Txt>{x.title}</Txt><Txt kind="small">{x.mine ? 'Me' : partner?.display_name || 'Partner'} · {TYPES[x.data.type]}</Txt></View>
            {x.mine && <Remove label={`Remove ${x.title}`} onPress={() => remove.mutate(x.id)} />}
          </View>
        ))}
        <Chips label="Day type">{Object.entries(TYPES).map(([k, l]) => <Chip key={k} label={l} selected={type === k} onPress={() => setType(k)} />)}</Chips>
        <Field label="Plan or note (optional)" value={note} onChangeText={setNote} maxLength={120} />
        <ShareSwitch value={shared} onChange={setShared} />
        <Button label="Mark this day" busy={add.isPending} onPress={() => add.mutate([{ title: note.trim() || TYPES[type]!.split(' ').slice(1).join(' '), on_date: picked, data: { type }, shared: !!partner && shared }], { onSuccess: () => setNote('') })} />
      </Card>
    </Screen>
  );
}
