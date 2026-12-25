import { addDays, dateStr, dayInMonth, dayLabel, monthOf } from '@olw/core';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { MonthPicker } from '@/components/money';
import { DAY_TYPES as TYPES, itemTitle, plainDayTitle, Remove, ShareSwitch } from '@/components/planner';
import { Button, Card, Chip, Chips, Field, Problem, Screen, Txt } from '@/components/ui';
import { usePlanner, usePlannerActions } from '@/data/life';
import { usePeople } from '@/data/queries';
import { useT } from '@/lib/i18n';
import { radius, space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';

export default function Schedule() {
  const { colors } = useTheme();
  const t = useT();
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
        <View style={{ flexDirection: 'row', gap: 4 }}>{[...t('MTWTFSS')].map((d, i) => <Txt raw key={i} kind="small" style={{ flex: 1, textAlign: 'center' }}>{d}</Txt>)}</View>
        {Array.from({ length: cells.length / 7 }, (_, w) => (
          <View key={w} style={{ flexDirection: 'row', gap: 4 }}>
            {cells.slice(w * 7, w * 7 + 7).map((d, i) => d ? (
              <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: d === picked }} accessibilityLabel={`${t(dayLabel(d))}${on(d).map((x) => `, ${t(x.mine ? 'Me' : 'Partner')} ${itemTitle(x, t)}`).join('')}`} onPress={() => setPicked(d)}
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
            <View style={{ flex: 1 }}><Txt raw>{itemTitle(x, t)}</Txt><Txt raw kind="small">{x.mine ? t('Me') : partner?.display_name || t('Partner')} · {t(TYPES[x.data.type] ?? '')}</Txt></View>
            {x.mine && <Remove name={itemTitle(x, t)} onPress={() => remove.mutate(x.id)} />}
          </View>
        ))}
        <Chips label="Day type">{Object.entries(TYPES).map(([k, l]) => <Chip key={k} label={l} selected={type === k} onPress={() => setType(k)} />)}</Chips>
        <Field label="Plan or note (optional)" value={note} onChangeText={setNote} maxLength={120} />
        <ShareSwitch value={shared} onChange={setShared} />
        <Button label="Mark this day" busy={add.isPending} onPress={() => add.mutate([{ title: note.trim() || plainDayTitle(type), on_date: picked, data: { type }, shared: !!partner && shared }], { onSuccess: () => setNote('') })} />
      </Card>
    </Screen>
  );
}
