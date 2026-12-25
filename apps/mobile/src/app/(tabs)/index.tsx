import { addDays, budgetStatus, dateStr, dayLabel, formatMYR, healthScore, isDoneOn, liveStreak, monthLabel, monthOf, payCycle, savingsRate, tasksOn, toggleDoneOn, type Sen } from '@olw/core';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bear } from '@/components/art';
import { SyncBar } from '@/components/sync-bar';
import { CardCarousel, money } from '@/components/cards';
import { HealthCard, MonthBars } from '@/components/insights';
import { Donut } from '@/components/donut';
import { LoveButton } from '@/components/love-button';
import { TransactionRow } from '@/components/money';
import { Bar, Button, Card, Chip, Chips, Empty, Loading, Problem, Screen, Txt } from '@/components/ui';
import { useDashboard } from '@/data/cards';
import { useBalanceBefore, useCommitments } from '@/data/life';
import { useGoals, useMonthlySpending, useRecurring, useRecurringActions } from '@/data/planner';
import { useBudget, useCategoryNames, useLove, usePartnerRequests, usePeople, useRecent, useSaveProfile } from '@/data/queries';
import { pickPicture, usePicture, useSetPicture } from '@/lib/pictures';
import { useNameOf, useT } from '@/lib/i18n';
import { useUserId } from '@/lib/session';
import { Check } from '@/components/planner';
import { useTaskActions, useTasks } from '@/data/tasks';
import { radius, space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';

const GROUPS: Record<string, [string, string, Href][]> = {
  Money: [['🎯', 'Budget', '/budget'], ['📌', 'Commitments', '/commitments'], ['🫙', 'Savings', '/savings'], ['🔁', 'Regular', '/recurring'], ['🧾', 'History', '/history'], ['🏷️', 'Prices', '/prices']],
  Plan: [['✅', 'Daily tasks', '/plan'], ['🗓️', 'Our schedule', '/schedule'], ['🍳', 'Daily menu', '/meals'], ['💍', 'Wedding', '/wedding']],
  'Home & life': [['🧺', 'Stock', '/stock'], ['🚗', 'Vehicles', '/vehicles'], ['⛽', 'Petrol & toll', '/commute'], ['⏰', 'Reminders', '/reminders']],
  Reports: [['📊', 'Analysis', '/analysis'], ['✨', 'AI analysis', '/ai'], ['📅', 'Calendar', '/calendar'], ['🔮', 'Forecast', '/forecast'], ['🧮', 'Calculator', '/calculator'], ['📄', 'PDF & Excel', '/report']],
};
const CYCLE_DAYS = [1, 5, 15, 25, 26, 27, 28];

/** A choice that is only about this phone. */
function useSaved<T>(key: string, initial: T): [T, (v: T) => void] {
  const [value, setValue] = useState(initial);
  useEffect(() => { AsyncStorage.getItem(key).then((v) => { if (v !== null) setValue(JSON.parse(v) as T); }).catch(() => {}); }, [key]);
  return [value, (v: T) => { setValue(v); void AsyncStorage.setItem(key, JSON.stringify(v)); }];
}

export default function Home() {
  const { colors } = useTheme();
  const tr = useT(); const nameOf = useNameOf();
  const insets = useSafeAreaInsets();
  const user = useUserId();
  const today = dateStr(new Date());
  const [startDay, setStartDay] = useSaved('cycle-day', 1);
  const [hidden, setHidden] = useSaved('hide-amounts', false);
  const [group, setGroup] = useSaved('feature-group', 'Money');
  const request = usePartnerRequests().data?.incoming[0];
  const tasks = useTasks(); const { save: saveTask } = useTaskActions();
  const [offset, setOffset] = useState(0);
  const [picking, setPicking] = useState(false);
  const [adding, setAdding] = useState(false);
  const cycle = payCycle(today, startDay, offset);
  const board = useDashboard(cycle);
  const d0 = board.data;
  const budgetMonth = useBudget(monthOf(cycle.from));
  const recent = useRecent(); const love = useLove(); const categories = useCategoryNames(); const people = usePeople();
  const recurring = useRecurring(); const { post } = useRecurringActions();
  const postDue = post.mutate;
  useEffect(() => { postDue(undefined); }, [postDue, today]); // records regular payments whose day has come
  const photo = usePicture(`me-${user}`); const setPicture = useSetPicture();
  const { settings } = useTheme();
  const layout = settings.layout;
  const forward = useBalanceBefore(cycle.from); const everything = useBalanceBefore('2100-01-01');
  const commitments = useCommitments(monthOf(today)); const trend = useMonthlySpending(monthOf(today), 6); const goals = useGoals();
  const toPay = (commitments.data ?? []).filter((c) => !c.paid).reduce((a, c) => a + c.sen, 0);
  const health = d0 && healthScore({ income: d0.income, expense: d0.expense, budget: budgetMonth.data?.total ?? null, saved: (goals.data ?? []).reduce((a, g) => a + g.saved, 0) });
  const bills = recurring.data?.filter((r) => r.type === 'expense' && r.next_due <= addDays(today, 7)) ?? [];
  const all = [forward, everything, commitments, board, budgetMonth, recurring, recent, love, categories, people];
  const d = board.data;
  const planned = budgetMonth.data?.total ?? null;
  const budget = d && planned ? budgetStatus(d.expense, planned) : null;
  const rate = d ? savingsRate(d.income, d.expense) : null;
  const name = people.data?.me?.display_name;
  const short = (day: string) => dayLabel(day).slice(0, -5);
  const change = (now: Sen, before: Sen) => (before === 0 ? 'vs last: —' : `${now >= before ? '▲' : '▼'} ${Math.abs(Math.round(((now - before) * 100) / before))}% vs last`);

  const figure = (label: string, value: string, note: string) => (
    <View style={{ flex: 1, gap: 2 }}><Txt kind="small">{label}</Txt><Txt kind="heading" numberOfLines={1} adjustsFontSizeToFit>{value}</Txt><Txt kind="small">{note}</Txt></View>
  );
  const todays = tasksOn(tasks.data ?? [], today);
  const round = (label: string, sign: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={tr(label)} onPress={onPress} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: 20, color: colors.accentText }} maxFontSizeMultiplier={1}>{sign}</Text>
    </Pressable>
  );
  const go = (to: () => void) => () => { setAdding(false); to(); };

  return (
    <View style={{ flex: 1 }}>
      <Screen onRefresh={() => all.forEach((q) => void q.refetch())} refreshing={board.isRefetching}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <View style={{ flex: 1 }}><Txt kind="small">Hi, how are you?</Txt><Txt raw kind="title" numberOfLines={1}>{name || tr('Friend')}</Txt></View>
          {round(hidden ? 'Show amounts' : 'Hide amounts', hidden ? '🙈' : '👁️', () => setHidden(!hidden))}
          <Pressable accessibilityRole="button" accessibilityLabel={tr('Change my photo')} onPress={() => void pickPicture([1, 1]).then((uri) => (uri ? setPicture(`me-${user}`, uri) : undefined)).catch(() => {})}
            style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.soft, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
            {photo ? <Image source={{ uri: photo }} style={{ width: 52, height: 52 }} accessibilityIgnoresInvertColors /> : <Bear size={48} />}
          </Pressable>
        </View>
        <SyncBar />
        {request && (
          <Pressable accessibilityRole="button" accessibilityLabel={tr('Partner request')} onPress={() => router.push('/partner')}>
            <Card style={{ flexDirection: 'row', alignItems: 'center' }}><Txt raw kind="strong" style={{ flex: 1 }}>{tr('💌 {} wants to connect', request.name || request.email)}</Txt><Txt kind="heading">›</Txt></Card>
          </Pressable>
        )}

        {layout === 'piggy' && d && (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Bear size={84} />
              <Card style={{ flex: 1 }}><Txt kind="strong">{hidden ? 'Saved safely 🌷' : d.income >= d.expense ? `You kept ${formatMYR(d.income - d.expense)} this month. 💖` : `Spent ${formatMYR(d.expense - d.income)} more than came in.`}</Txt></Card>
            </View>
            <View style={{ backgroundColor: colors.primary, borderRadius: 28, padding: space.xl, gap: space.sm }}>
              <Txt color={colors.onPrimary}>Balance now</Txt>
              <Txt kind="hero" color={colors.onPrimary} numberOfLines={1} adjustsFontSizeToFit>{money((forward.data ?? 0) + d.income - d.expense, hidden)}</Txt>
              <View style={{ flexDirection: 'row', gap: space.md }}>
                {([['Money in', d.income], ['Money out', d.expense]] as const).map(([label, sen]) => <View key={label} style={{ flex: 1, backgroundColor: colors.card, borderRadius: radius.md, padding: space.md }}><Txt kind="small">{label}</Txt><Txt kind="heading">{money(sen, hidden)}</Txt></View>)}
              </View>
              <Txt color={colors.onPrimary}>{`Brought forward: ${money(forward.data ?? 0, hidden)}`}</Txt>
            </View>
          </>
        )}
        {layout === 'overview' && d && (
          <Card style={{ gap: space.sm }}>
            <Txt kind="small">Total balance (all records)</Txt>
            <Txt kind="hero" numberOfLines={1} adjustsFontSizeToFit>{money(everything.data ?? 0, hidden)}</Txt>
            <Txt kind="small">{`Net cash flow this period: ${money(d.income - d.expense, hidden)}`}</Txt>
          </Card>
        )}
        {layout !== 'wallet' && commitments.data && commitments.data.length > 0 && (
          <Pressable accessibilityRole="button" accessibilityLabel={tr('Monthly commitments')} onPress={() => router.push('/commitments')}>
            <Card style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ flex: 1 }}><Txt kind="strong">📌 Monthly commitments</Txt><Txt kind="small">{`Still to pay: ${money(toPay, hidden)}`}</Txt></View><Txt kind="heading">›</Txt></Card>
          </Pressable>
        )}
        {layout === 'overview' && <>{health && <HealthCard health={health} />}<MonthBars points={trend.data ?? []} month={monthOf(today)} hidden={hidden} /></>}

        {board.isPending ? <Loading /> : board.error && !d ? <Problem error={board.error} retry={() => void board.refetch()} /> : d && layout === 'wallet' && <CardCarousel cards={d.cards} hidden={hidden} />}

        <Card style={{ gap: space.md, paddingVertical: space.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            {round('Previous period', '‹', () => setOffset(offset - 1))}
            <Pressable accessibilityRole="button" accessibilityLabel={tr('Choose when the month starts')} accessibilityState={{ expanded: picking }} onPress={() => setPicking(!picking)} style={{ flex: 1, alignItems: 'center', minHeight: 44, justifyContent: 'center' }}>
              <Txt kind="strong">{monthLabel(monthOf(cycle.from))} ▾</Txt>
              <Txt kind="small">{short(cycle.from)} – {short(cycle.to)}</Txt>
            </Pressable>
            {round('Next period', '›', () => setOffset(offset + 1))}
          </View>
          {picking && (
            <View style={{ gap: space.sm, paddingBottom: space.sm }}>
              <Txt kind="small">My month starts on day</Txt>
              <Chips label="Month start day">{CYCLE_DAYS.map((day) => <Chip key={day} label={String(day)} selected={startDay === day} onPress={() => { setStartDay(day); setOffset(0); setPicking(false); }} />)}</Chips>
            </View>
          )}
        </Card>

        {d && layout === 'wallet' && (
          <Card style={{ gap: space.md }}>
            <View style={{ flexDirection: 'row', gap: space.md }}>
              {figure('Income', money(d.income, hidden), change(d.income, d.prevIncome))}
              {figure('Expenses', money(d.expense, hidden), change(d.expense, d.prevExpense))}
            </View>
            {budget && planned
              ? <View style={{ gap: 4 }}><View style={{ flexDirection: 'row' }}><Txt kind="small" style={{ flex: 1 }}>{budget.remaining >= 0 ? 'Left in budget' : 'Over budget'}</Txt><Txt kind="strong" color={budget.remaining < 0 ? colors.danger : undefined}>{money(Math.abs(budget.remaining), hidden)}</Txt></View><Bar percent={budget.percent} height={8} /><Txt kind="small">{`of ${money(planned, hidden)} planned`}</Txt></View>
              : <Button look="soft" label="Set a budget" onPress={() => router.push('/budget')} />}
            {rate !== null && <Txt kind="small" color={rate < 0 ? colors.danger : colors.good}>{`${money(d.income - d.expense, hidden)} saved`} ({rate}%)</Txt>}
          </Card>
        )}

        <Card style={{ gap: space.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Txt kind="heading" style={{ flex: 1 }}>Today</Txt>
            <Pressable accessibilityRole="button" accessibilityLabel={tr('Open plan')} onPress={() => router.push('/plan')} hitSlop={10}><Txt kind="strong" color={colors.accentText}>Plan ›</Txt></Pressable>
          </View>
          {!todays.length && !bills.length && <Txt kind="small">Nothing planned today.</Txt>}
          {todays.slice(0, 4).map((t) => (
            <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <Check on={isDoneOn(t, today)} label={t.title} onPress={() => saveTask.mutate({ ...t, data: toggleDoneOn(t.data, today) })} />
              <Txt raw style={{ flex: 1 }} numberOfLines={1}>{t.title}</Txt><Txt kind="small">{t.data.time ?? ''}</Txt>
            </View>
          ))}
          {bills.map((r) => <View key={r.id} style={{ flexDirection: 'row' }}><View style={{ flex: 1 }}><Txt raw>{r.name}</Txt><Txt kind="small">{r.next_due === addDays(today, 1) ? 'Tomorrow' : dayLabel(r.next_due)}</Txt></View><Txt kind="strong">{hidden ? money(r.sen, true) : formatMYR(r.sen)}</Txt></View>)}
        </Card>

        <Card style={{ gap: space.md }}>
          <Txt kind="heading">Features</Txt>
          <Chips label="Feature group">{Object.keys(GROUPS).map((g) => <Chip key={g} label={g} selected={group === g} onPress={() => setGroup(g)} />)}</Chips>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md }}>
            {(GROUPS[group] ?? GROUPS.Money!).map(([icon, label, href]) => (
              <Pressable key={label} accessibilityRole="button" accessibilityLabel={tr(label)} onPress={() => router.push(href)} style={({ pressed }) => ({ width: '25%', alignItems: 'center', gap: 4, opacity: pressed ? 0.6 : 1 })}>
                <View style={{ width: 50, height: 50, borderRadius: radius.md, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 23 }} maxFontSizeMultiplier={1}>{icon}</Text></View>
                <Txt kind="small" color={colors.ink} style={{ textAlign: 'center', fontSize: 12, lineHeight: 15 }}>{label}</Txt>
              </Pressable>
            ))}
          </View>
        </Card>

        {d && d.categories.length > 0 && (
          <Card style={{ gap: space.md }}>
            <Txt kind="heading">Spending analytics</Txt>
            <Donut slices={d.categories.map((c) => { const k = categories.data?.find((x) => x.id === c.id); return { key: c.id ?? 'none', label: k ? nameOf(k.name) : tr('No category'), color: k?.color ?? colors.accent, value: c.spent }; })} />
            <Button look="plain" label="Open analysis" onPress={() => router.push('/analysis')} />
          </Card>
        )}


        <Card>
          <Txt kind="heading">Recent transactions</Txt>
          {recent.isPending ? <Loading /> : recent.error && !recent.data ? <Problem error={recent.error} retry={() => void recent.refetch()} />
            : recent.data.length === 0 ? <Empty title="Nothing here yet" body="Add your first expense and it will show up here." />
            : <>{recent.data.map((r) => <TransactionRow key={r.id} row={r} showDate hidden={hidden} />)}<Button look="plain" label="See all" onPress={() => router.push('/history')} /></>}
        </Card>

        {love.data && (
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
            <LoveButton streak={love.data.mine} size={74} />
            <View style={{ flex: 1 }}>
              <Txt kind="heading">{love.data.mine.last_checkin === today ? 'Heart sent today' : "Tap to send today's heart"}</Txt>
              <Txt kind="small">{streakText(liveStreak(love.data.mine.current_streak, love.data.mine.last_checkin, today))}</Txt>
            </View>
          </Card>
        )}
      </Screen>

      {adding && <Pressable accessibilityLabel={tr('Close menu')} onPress={() => setAdding(false)} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: '#00000055' }} />}
      <View pointerEvents="box-none" style={{ position: 'absolute', right: space.lg, bottom: insets.bottom + 64, alignItems: 'flex-end', gap: space.sm }}>
        {adding && (
          <View style={{ gap: space.sm, width: 220, padding: space.sm, borderRadius: radius.lg, backgroundColor: colors.card }}>
            <Button label="Add expense" onPress={go(() => router.push({ pathname: '/transaction', params: { type: 'expense' } }))} />
            <Button look="soft" label="Add income" onPress={go(() => router.push({ pathname: '/transaction', params: { type: 'income' } }))} />
            <Button look="soft" label="Scan receipt" onPress={go(() => router.push('/scan'))} />
            <Button look="soft" label="New card" onPress={go(() => router.push('/card'))} />
          </View>
        )}
        <Pressable accessibilityRole="button" accessibilityLabel={tr('Add')} accessibilityState={{ expanded: adding }} onPress={() => setAdding(!adding)} style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } }}>
          <Text style={{ fontSize: 30, lineHeight: 34, color: '#fff' }} maxFontSizeMultiplier={1}>{adding ? '✕' : '＋'}</Text>
        </Pressable>
      </View>
    </View>
  );
}
const streakText = (n: number) => (n === 0 ? 'Start whenever you like.' : n === 1 ? '1 day in a row' : `${n} days in a row`);
