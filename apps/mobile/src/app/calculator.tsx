import { formatMYR, toSen } from '@olw/core';
import { useState } from 'react';
import { View } from 'react-native';
import { Bar, Button, Card, Field, Screen, Txt } from '@/components/ui';
import { useT } from '@/lib/i18n';
import { space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';

/** A what-if sheet. Nothing here is saved. */
export default function Calculator() {
  const { colors } = useTheme();
  const t = useT();
  const [income, setIncome] = useState('');
  const [lines, setLines] = useState(['House', 'Car', 'Food'].map((name) => ({ name: t(name), amount: '' })));
  const total = lines.reduce((a, l) => a + Math.max(0, toSen(l.amount) ?? 0), 0);
  const inSen = Math.max(0, toSen(income) ?? 0);
  const edit = (i: number, patch: object) => setLines((all) => all.map((l, x) => (x === i ? { ...l, ...patch } : l)));
  return (
    <Screen top={false}>
      <Card style={{ gap: space.sm }}>
        <Txt kind="small">Left over</Txt>
        <Txt kind="hero" color={inSen < total ? colors.danger : colors.good}>{formatMYR(inSen - total)}</Txt>
        <Bar percent={inSen ? (total * 100) / inSen : 0} />
        <Txt kind="small">{formatMYR(total)} of {formatMYR(inSen)} planned</Txt>
      </Card>
      <Field label="Monthly income (RM)" value={income} onChangeText={setIncome} keyboardType="decimal-pad" />
      {lines.map((l, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: space.md }}>
          <View style={{ flex: 3 }}><Field label={`Spending ${i + 1}`} value={l.name} onChangeText={(name) => edit(i, { name })} /></View>
          <View style={{ flex: 2 }}><Field label={`RM ${i + 1}`} value={l.amount} onChangeText={(amount) => edit(i, { amount })} keyboardType="decimal-pad" /></View>
        </View>
      ))}
      <Button look="soft" label="Add line" onPress={() => setLines((l) => [...l, { name: '', amount: '' }])} />
      <Txt kind="small">Nothing on this page is saved.</Txt>
    </Screen>
  );
}
