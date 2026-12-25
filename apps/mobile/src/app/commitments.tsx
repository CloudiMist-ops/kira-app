import { dateStr, formatMYR, monthOf, toSen } from '@olw/core';
import { useState } from 'react';
import { View } from 'react-native';
import { MonthPicker } from '@/components/money';
import { Check, Remove } from '@/components/planner';
import { Bar, Button, Card, Chip, Chips, Empty, Field, Loading, Problem, Screen, Txt } from '@/components/ui';
import { COMMITMENT_KINDS, useCommitmentActions, useCommitments, type CommitmentKind } from '@/data/life';
import { useT } from '@/lib/i18n';
import { space } from '@/theme/palettes';

export default function Commitments() {
  const t = useT();
  const current = monthOf(dateStr(new Date()));
  const [month, setMonth] = useState(current);
  const list = useCommitments(month); const { add, pay, remove } = useCommitmentActions(month);
  const [kind, setKind] = useState<CommitmentKind>('commitment');
  const [name, setName] = useState(''); const [amount, setAmount] = useState(''); const [day, setDay] = useState('1'); const [owed, setOwed] = useState(''); const [tried, setTried] = useState(false);
  const rows = list.data ?? [];
  const total = rows.reduce((a, r) => a + r.sen, 0), left = rows.filter((r) => !r.paid).reduce((a, r) => a + r.sen, 0);
  const sen = toSen(amount), dueDay = Number(day), owedSen = owed.trim() ? toSen(owed) : null;
  const okDay = Number.isInteger(dueDay) && dueDay >= 1 && dueDay <= 31;
  function submit() {
    setTried(true);
    if (!name.trim() || !sen || sen <= 0 || !okDay || (owed.trim() && !(owedSen && owedSen > 0))) return;
    add.mutate({ kind, name: name.trim(), sen, due_day: dueDay, owed: kind === 'debt' ? owedSen : null }, { onSuccess: () => { setName(''); setAmount(''); setOwed(''); setTried(false); } });
  }
  return (
    <Screen top={false}>
      <MonthPicker month={month} onChange={setMonth} />
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <Card style={{ flex: 1 }}><Txt kind="small">Total this month</Txt><Txt kind="heading">{formatMYR(total)}</Txt></Card>
        <Card style={{ flex: 1 }}><Txt kind="small">Still to pay</Txt><Txt kind="heading">{formatMYR(left)}</Txt></Card>
      </View>
      <Problem error={list.error ?? pay.error ?? remove.error} />
      {list.isPending ? <Loading /> : !rows.length ? <Empty title="No commitments yet" body="Add your car, rent, bills, debts or money for family." /> : (
        <Card style={{ gap: space.md }}>
          {rows.map((r) => (
            <View key={r.id} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                <Check on={r.paid} label={t('Paid {}', r.name)} onPress={() => { if (month === current) pay.mutate({ id: r.id, paid: !r.paid }); }} />
                <View style={{ flex: 1 }}><Txt raw kind="strong" style={r.paid ? { textDecorationLine: 'line-through' } : undefined}>{COMMITMENT_KINDS[r.kind][0]} {r.name}</Txt><Txt kind="small">Due day {r.due_day} · {r.paid ? 'Paid' : 'Not paid yet'}</Txt></View>
                <Txt kind="strong">{formatMYR(r.sen)}</Txt>
                <Remove name={r.name} onPress={() => remove.mutate(r.id)} />
              </View>
              {r.owed !== null && <><Bar percent={(r.paidTotal * 100) / r.owed} height={8} /><Txt kind="small">{formatMYR(Math.max(0, r.owed - r.paidTotal))} left of {formatMYR(r.owed)}</Txt></>}
            </View>
          ))}
          <Txt kind="small">Ticking records an expense today. Only this month can be ticked.</Txt>
        </Card>
      )}
      <Card style={{ gap: space.md }}>
        <Txt kind="heading">Add new</Txt>
        <Chips label="Commitment type">{(Object.keys(COMMITMENT_KINDS) as CommitmentKind[]).map((k) => <Chip key={k} label={COMMITMENT_KINDS[k][1]} selected={kind === k} onPress={() => setKind(k)} />)}</Chips>
        <Field label="Name" value={name} onChangeText={setName} maxLength={80} placeholder="Car, TNB, PTPTN, Mum" error={tried && !name.trim() ? 'Give it a name' : undefined} />
        <Field label="Amount each month (RM)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" error={tried && !(sen && sen > 0) ? 'Enter an amount like 250' : undefined} />
        <Field label="Due day of the month" value={day} onChangeText={setDay} keyboardType="number-pad" maxLength={2} error={tried && !okDay ? 'Enter a day from 1 to 31' : undefined} />
        {kind === 'debt' && <Field label="Total still owed (RM, optional)" value={owed} onChangeText={setOwed} keyboardType="decimal-pad" />}
        <Problem error={add.error} />
        <Button label="Add commitment" onPress={submit} busy={add.isPending} />
      </Card>
    </Screen>
  );
}
