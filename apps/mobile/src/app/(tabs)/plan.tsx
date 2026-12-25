import { addDays, dateStr, dayInMonth, dayLabel, formatMYR, isDoneOn, isTime, monthOf, occursOn, tasksOn, toggleDoneOn } from '@olw/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { MonthPicker } from '@/components/money';
import { Check, Remove, ShareSwitch } from '@/components/planner';
import { SyncBar } from '@/components/sync-bar';
import { alertState, askAlerts } from '@/components/task-alerts';
import { Button, Card, Chip, Chips, Empty, Field, Loading, Problem, Screen, Txt } from '@/components/ui';
import { useCommitments } from '@/data/life';
import { useTaskActions, useTasks } from '@/data/tasks';
import { useDrive } from '@/lib/drive';
import { useT } from '@/lib/i18n';
import { radius, space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';

const REPEAT = [['Once', null], ['Every day', 'daily'], ['Every week', 'weekly']] as const;
const REMIND = [['No alert', null], ['On time', 0], ['10 min before', 10], ['1 hour before', 60]] as const;

export default function Plan() {
  const { colors } = useTheme();
  const tr = useT();
  const today = dateStr(new Date());
  const [month, setMonth] = useState(monthOf(today)); const [day, setDay] = useState(today);
  const tasks = useTasks(); const { add, save, remove } = useTaskActions();
  const bills = useCommitments(month); const google = useDrive().data;
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(''); const [time, setTime] = useState('');
  const [repeat, setRepeat] = useState<'daily' | 'weekly' | null>(null); const [remind, setRemind] = useState<number | null>(0);
  const [shared, setShared] = useState(false); const [gcal, setGcal] = useState(true);
  const [alerts, setAlerts] = useState(alertState);
  const canCalendar = !!google?.calendar && google.status === 'connected';
  const badTime = time !== '' && !isTime(time);

  const all = tasks.data ?? [];
  const blanks = (new Date(`${month}T00:00:00Z`).getUTCDay() + 6) % 7;
  const last = Number(dayInMonth(month, 31).slice(8));
  const cells: (string | null)[] = [...Array<null>(blanks).fill(null), ...Array.from({ length: last }, (_, i) => addDays(month, i))];
  while (cells.length % 7) cells.push(null);
  const dueOn = (d: string) => (bills.data ?? []).filter((c) => dayInMonth(monthOf(d), c.due_day) === d && !c.paid);
  const list = tasksOn(all, day);
  const show = (m: string) => { setMonth(m); setDay(m === monthOf(today) ? today : m); };

  const submit = () => add.mutate(
    { title: title.trim(), on_date: day, shared, data: { time: time || null, repeat, remind: time ? remind : null, gcal: canCalendar && gcal, doneOn: [] } },
    { onSettled: () => { setTitle(''); setTime(''); setOpen(false); } },
  );

  return (
    <Screen onRefresh={() => void tasks.refetch()} refreshing={tasks.isRefetching}>
      <Txt kind="title">Plan</Txt>
      <SyncBar />
      <Card style={{ gap: space.sm }}>
        <MonthPicker month={month} onChange={show} />
        <View style={{ flexDirection: 'row' }}>{[...tr('MTWTFSS')].map((d, i) => <Txt raw key={i} kind="small" style={{ flex: 1, textAlign: 'center' }}>{d}</Txt>)}</View>
        {Array.from({ length: cells.length / 7 }, (_, w) => (
          <View key={w} style={{ flexDirection: 'row' }}>
            {cells.slice(w * 7, w * 7 + 7).map((d, i) => {
              if (!d) return <View key={i} style={{ flex: 1 }} />;
              const count = all.filter((t) => occursOn(t, d)).length, due = dueOn(d).length, on = d === day;
              return (
                <Pressable key={d} accessibilityRole="button" aria-pressed={on} accessibilityLabel={`${tr('{}, tasks: {}', tr(dayLabel(d)), count)}${due ? `, ${tr('payment due')}` : ''}`} onPress={() => setDay(d)} style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                  <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.primary : 'transparent', borderWidth: d === today && !on ? 1.5 : 0, borderColor: colors.accent }}>
                    <Txt kind="small" color={on ? colors.onPrimary : colors.ink}>{Number(d.slice(8))}</Txt>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 2, height: 5 }}>{count > 0 && <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: colors.accent }} />}{due > 0 && <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: colors.danger }} />}</View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </Card>

      <Card style={{ gap: space.md }}>
        <Txt kind="heading">{day === today ? 'Today' : dayLabel(day)}</Txt>
        <Problem error={tasks.error && !tasks.data ? tasks.error : null} />
        {tasks.isPending ? <Loading /> : !list.length && !dueOn(day).length ? <Empty title="Nothing planned" body="Add a task for this day." /> : null}
        {list.map((t) => {
          const done = isDoneOn(t, day);
          return (
            <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <Check on={done} label={t.title} onPress={() => save.mutate({ ...t, data: toggleDoneOn(t.data, day) })} />
              <View style={{ flex: 1 }}>
                <Txt raw style={done ? { textDecorationLine: 'line-through' } : undefined}>{t.title}</Txt>
                <Txt raw kind="small">{[t.data.time, t.data.repeat === 'daily' ? tr('Every day') : t.data.repeat === 'weekly' ? tr('Every week') : null, t.data.remind != null ? '🔔' : null, t.data.gcal ? '📆' : null, t.visibility === 'shared' ? tr('Shared') : null].filter(Boolean).join(' · ') || tr('Any time')}</Txt>
              </View>
              {t.mine && <Remove name={t.title} onPress={() => remove.mutate(t)} />}
            </View>
          );
        })}
        {dueOn(day).map((c) => (
          <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={tr('Payment due {}', c.name)} onPress={() => router.push('/commitments')} style={{ flexDirection: 'row', gap: space.md, padding: space.sm, borderRadius: radius.md, backgroundColor: colors.soft }}>
            <Txt raw style={{ flex: 1 }}>📌 {c.name}</Txt><Txt kind="strong">{formatMYR(c.sen)}</Txt>
          </Pressable>
        ))}
        <Problem error={add.error?.message ?? save.error ?? remove.error?.message} />
        {!open && <Button label="Add task" onPress={() => setOpen(true)} />}
      </Card>

      {open && (
        <Card style={{ gap: space.md }}>
          <Field label="New task" value={title} onChangeText={setTitle} maxLength={120} placeholder="Wash the clothes" autoFocus />
          <Field label="Time (optional)" value={time} onChangeText={setTime} placeholder="18:30" maxLength={5} keyboardType="numbers-and-punctuation" error={badTime ? 'Write the time like 18:30' : undefined} />
          <Chips label="Repeat">{REPEAT.map(([label, value]) => <Chip key={label} label={label} selected={repeat === value} onPress={() => setRepeat(value)} />)}</Chips>
          {time !== '' && <Chips label="Alert">{REMIND.map(([label, value]) => <Chip key={label} label={label} selected={remind === value} onPress={() => setRemind(value)} />)}</Chips>}
          <ShareSwitch value={shared} onChange={setShared} />
          {canCalendar ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <Txt style={{ flex: 1 }}>Add to Google Calendar</Txt>
              <Switch accessibilityLabel={tr('Add to Google Calendar')} value={gcal} onValueChange={setGcal} trackColor={{ true: colors.accent }} />
            </View>
          ) : <Button look="plain" label="Connect Google Calendar" onPress={() => router.push('/drive')} />}
          <Button label="Save task" busy={add.isPending} disabled={!title.trim() || badTime} onPress={submit} />
          <Button look="plain" label="Cancel" onPress={() => setOpen(false)} />
        </Card>
      )}

      {alerts === 'ask' && <Button look="soft" label="Turn on alerts" onPress={() => void askAlerts().then(setAlerts)} />}
      <Txt kind="small">Alerts here ring while the app is open. To be reminded when it is closed, add the task to Google Calendar.</Txt>
    </Screen>
  );
}
