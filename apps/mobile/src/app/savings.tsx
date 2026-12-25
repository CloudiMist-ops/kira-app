import { dateStr, dayLabel, formatMYR, isValidDate, monthlyNeeded, toSen } from '@olw/core';
import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { View } from 'react-native';
import { Bar, Button, Card, Empty, Field, Loading, Problem, Screen, Txt } from '@/components/ui';
import { useGoalActions, useGoals, type Goal } from '@/data/planner';
import { space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';

export default function Savings() {
  const goals = useGoals(); const { add } = useGoalActions();
  const [form, setForm] = useState({ name: '', target: '', due: '' }); const [error, setError] = useState('');
  function submit() {
    const target = toSen(form.target);
    if (!form.name.trim() || !target || target <= 0) return setError('Enter a name and an amount like 1000');
    if (form.due && !isValidDate(form.due)) return setError('Enter the date like 2027-06-30, or leave it empty');
    setError(''); add.mutate({ name: form.name.trim(), target, due: form.due || null }, { onSuccess: () => setForm({ name: '', target: '', due: '' }) });
  }
  return (
    <Screen top={false} onRefresh={() => void goals.refetch()} refreshing={goals.isRefetching}>
      {goals.isPending ? <Loading /> : !goals.data ? <Problem error={goals.error} retry={() => void goals.refetch()} /> : goals.data.length === 0 ? <Empty title="No savings goal yet" body="A holiday, an emergency fund, something nice. Make the first one below." /> : goals.data.map((g) => <GoalCard key={g.id} goal={g} />)}
      <Card style={{ gap: space.md }}>
        <Txt kind="heading">New goal</Txt>
        <Field label="Goal name" value={form.name} onChangeText={(name) => setForm({ ...form, name })} maxLength={60} placeholder="Holiday fund" />
        <Field label="Goal amount (RM)" value={form.target} onChangeText={(target) => setForm({ ...form, target })} keyboardType="decimal-pad" placeholder="1000.00" />
        <Field label="Target date" value={form.due} onChangeText={(due) => setForm({ ...form, due })} keyboardType="numbers-and-punctuation" maxLength={10} hint="Optional. Year-month-day" />
        <Problem error={error || add.error} />
        <Button label="Create goal" busy={add.isPending} onPress={submit} />
      </Card>
    </Screen>
  );
}

function GoalCard({ goal }: { goal: Goal }) {
  const { colors } = useTheme();
  const { move, remove } = useGoalActions();
  const [amount, setAmount] = useState(''); const [error, setError] = useState(''); const [confirming, setConfirming] = useState(false); const [id, setId] = useState(() => Crypto.randomUUID());
  const today = dateStr(new Date()); const reached = goal.saved >= goal.target; const needed = monthlyNeeded(goal.target, goal.saved, goal.due, today);
  function change(sign: 1 | -1) {
    const sen = toSen(amount);
    if (!sen || sen <= 0) return setError('Enter an amount like 50');
    if (sign < 0 && sen > goal.saved) return setError(`There is only ${formatMYR(goal.saved)} in this goal`);
    setError(''); move.mutate({ id, goal: goal.id, sen: sign * sen, date: today }, { onSuccess: () => { setAmount(''); setId(Crypto.randomUUID()); } });
  }
  return (
    <Card style={{ gap: space.md }}>
      <View style={{ gap: 6 }}>
        <Txt raw kind="heading">{goal.name}</Txt>
        <Bar percent={Math.floor((goal.saved * 100) / goal.target)} color={reached ? colors.good : undefined} height={14} />
        <Txt>{formatMYR(goal.saved)} of {formatMYR(goal.target)}</Txt>
        <Txt kind="small">{reached ? 'Goal reached. Well done!' : needed ? `Put aside ${formatMYR(needed)} a month to be ready by ${dayLabel(goal.due!)}` : `${formatMYR(goal.target - goal.saved)} to go`}</Txt>
      </View>
      <Field label={`Amount for ${goal.name} (RM)`} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="50.00" />
      <Problem error={error || move.error || remove.error} />
      <View style={{ flexDirection: 'row', gap: space.md }}><View style={{ flex: 1 }}><Button label="Put in" busy={move.isPending} onPress={() => change(1)} /></View><View style={{ flex: 1 }}><Button look="soft" label="Take out" disabled={move.isPending || goal.saved <= 0} onPress={() => change(-1)} /></View></View>
      {goal.history.slice(0, 5).map((h) => <View key={h.id} style={{ flexDirection: 'row' }}><Txt kind="small" style={{ flex: 1 }}>{dayLabel(h.date)}</Txt><Txt kind="small">{h.sen > 0 ? '+' : ''}{formatMYR(h.sen)}</Txt></View>)}
      <Button look="danger" label={confirming ? 'Tap again to delete this goal and its history' : 'Delete goal'} busy={remove.isPending} onPress={() => (confirming ? remove.mutate(goal.id) : setConfirming(true))} />
    </Card>
  );
}
