import { dateStr, dayLabel, monthOf, reminders, remindersIcs } from '@olw/core';
import { useMutation } from '@tanstack/react-query';
import { View } from 'react-native';
import { Button, Card, Empty, Loading, Problem, Screen, Txt } from '@/components/ui';
import { itemTitle } from '@/components/planner';
import { useCommitments, usePlanner } from '@/data/life';
import { useTasks } from '@/data/tasks';
import { useT } from '@/lib/i18n';
import { shareText } from '@/lib/share';
import { space } from '@/theme/palettes';

export default function Reminders() {
  const t = useT();
  const today = dateStr(new Date());
  const commitments = useCommitments(monthOf(today)); const vehicles = usePlanner('vehicle'); const wedding = usePlanner('wedding'); const days = usePlanner('day'); const tasks = useTasks();
  const all = [commitments, vehicles, wedding, days, tasks];
  const ready = all.every((q) => q.data);
  const list = ready ? reminders({ today, commitments: commitments.data!, vehicles: vehicles.data!, events: [...wedding.data!, ...days.data!.filter((d) => d.mine && d.data.type === 'plan'), ...tasks.data!.filter((x) => x.mine && !x.data.repeat && !x.data.gcal)].map((e) => ({ ...e, title: itemTitle(e, t) })) }).map((r) => ({ ...r, body: t(r.body) })) : [];
  const add = useMutation({ mutationFn: () => shareText('reminders.ics', remindersIcs(list, today), 'text/calendar', 'com.apple.ical.ics') });
  return (
    <Screen top={false}>
      {!ready ? (all.some((q) => q.error) ? <Problem error={all.find((q) => q.error)?.error} /> : <Loading />) : !list.length ? <Card><Empty title="Nothing coming up" body="Add commitments, vehicle dates or plans first." /></Card> : (
        <>
          <Button label="Add to phone calendar" busy={add.isPending} onPress={() => add.mutate()} />
          <Txt kind="small">The calendar then rings for you, even when this app is closed. Add again after dates change.</Txt>
          <Problem error={add.error} />
          <Card style={{ gap: space.md }}>
            {list.slice(0, 30).map((r, i) => <View key={i}><Txt raw kind="strong">{r.title}</Txt><Txt raw kind="small">{`${t(dayLabel(r.date))} · ${r.body}`}</Txt></View>)}
          </Card>
        </>
      )}
    </Screen>
  );
}
