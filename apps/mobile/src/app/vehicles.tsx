import { dateStr, dayLabel, daysUntil, dueState, isValidDate } from '@olw/core';
import { useState } from 'react';
import { View } from 'react-native';
import { ShareSwitch } from '@/components/planner';
import { Button, Card, Chip, Chips, Empty, Field, Loading, Problem, Screen, Txt } from '@/components/ui';
import { usePlanner, usePlannerActions, type PlannerItem } from '@/data/life';
import { useT } from '@/lib/i18n';
import { space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';

const TYPES: Record<string, string> = { car: '🚗 Car', motor: '🏍️ Motorcycle', other: '🚲 Other' };
const DATES: [string, string][] = [['lastService', 'Last service'], ['nextService', 'Next service'], ['roadtax', 'Road tax due'], ['insurance', 'Insurance due']];

export default function Vehicles() {
  const list = usePlanner('vehicle'); const actions = usePlannerActions('vehicle');
  const [editing, setEditing] = useState<PlannerItem | 'new' | null>(null);
  const t = useT(); const { colors } = useTheme(); const today = dateStr(new Date());
  return (
    <Screen top={false}>
      <Problem error={list.error} />
      {list.isPending ? <Loading /> : !list.data?.length && !editing ? <Empty title="No vehicles yet" body="Keep service, road tax and insurance dates in one place." /> : list.data?.map((v) => (
        <Card key={v.id} style={{ gap: space.sm }}>
          <Txt raw kind="heading">{(TYPES[v.data.type] ?? '🚗').split(' ')[0]} {v.title}</Txt>
          {DATES.map(([key, label]) => {
            const date = v.data[key] as string | undefined; const state = key === 'lastService' ? 'later' : dueState(date, today);
            return <View key={key} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Txt kind="small">{label}</Txt><Txt raw kind="small" color={state === 'overdue' ? colors.danger : state === 'soon' ? colors.accentText : colors.ink} style={{ fontWeight: '600' }}>{date ? `${t(dayLabel(date))}${state === 'overdue' ? ` · ${t('Overdue')}` : state === 'soon' ? ` · ${t('{} days', daysUntil(today, date))}` : ''}` : '—'}</Txt></View>;
          })}
          <Button look="soft" label={`Change ${v.title}`} onPress={() => setEditing(v)} />
        </Card>
      ))}
      {editing ? <Editor key={editing === 'new' ? 'new' : editing.id} item={editing === 'new' ? null : editing} actions={actions} close={() => setEditing(null)} /> : <Button label="Add vehicle" onPress={() => setEditing('new')} />}
    </Screen>
  );
}

function Editor({ item, actions, close }: { item: PlannerItem | null; actions: ReturnType<typeof usePlannerActions>; close: () => void }) {
  const [title, setTitle] = useState(item?.title ?? ''); const [type, setType] = useState<string>(item?.data.type ?? 'car');
  const [dates, setDates] = useState<Record<string, string>>(() => Object.fromEntries(DATES.map(([k]) => [k, item?.data[k] ?? ''])));
  const [shared, setShared] = useState(item?.visibility === 'shared'); const [tried, setTried] = useState(false); const [confirm, setConfirm] = useState(false);
  const bad = (v: string) => v !== '' && !isValidDate(v);
  function save() {
    setTried(true);
    if (!title.trim() || Object.values(dates).some(bad)) return;
    const data = { type, ...Object.fromEntries(Object.entries(dates).filter(([, v]) => v)) };
    if (item) actions.change.mutate({ id: item.id, title: title.trim(), data, ...(item.mine ? { visibility: shared ? ('shared' as const) : ('private' as const) } : {}) }, { onSuccess: close });
    else actions.add.mutate([{ title: title.trim(), data, shared }], { onSuccess: close });
  }
  return (
    <Card style={{ gap: space.md }}>
      <Txt kind="heading">{item ? 'Change vehicle' : 'New vehicle'}</Txt>
      <Chips label="Vehicle type">{Object.entries(TYPES).map(([k, l]) => <Chip key={k} label={l} selected={type === k} onPress={() => setType(k)} />)}</Chips>
      <Field label="Vehicle name or plate" value={title} onChangeText={setTitle} maxLength={120} placeholder="Myvi ABC 1234" error={tried && !title.trim() ? 'Give it a name' : undefined} />
      {DATES.map(([k, label]) => <Field key={k} label={label} value={dates[k] ?? ''} onChangeText={(v) => setDates((d) => ({ ...d, [k]: v.trim() }))} placeholder="2027-03-31" hint="Year-month-day" maxLength={10} keyboardType="numbers-and-punctuation" error={tried && bad(dates[k] ?? '') ? 'Enter a date like 2027-03-31' : undefined} />)}
      {(!item || item.mine) && <ShareSwitch value={shared} onChange={setShared} />}
      <Problem error={actions.add.error ?? actions.change.error ?? actions.remove.error} />
      <Button label="Save vehicle" onPress={save} busy={actions.add.isPending || actions.change.isPending} />
      <Button look="plain" label="Cancel" onPress={close} />
      {item?.mine && <Button look="danger" label={confirm ? 'Tap again to remove' : 'Remove vehicle'} onPress={() => (confirm ? actions.remove.mutate(item.id, { onSuccess: close }) : setConfirm(true))} />}
    </Card>
  );
}
