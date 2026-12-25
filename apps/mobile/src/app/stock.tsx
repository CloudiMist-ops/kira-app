import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Remove, ShareSwitch } from '@/components/planner';
import { Button, Card, Empty, Field, Loading, Problem, Screen, Txt } from '@/components/ui';
import { usePlanner, usePlannerActions, type PlannerItem } from '@/data/life';
import { useT } from '@/lib/i18n';
import { space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';

export default function Stock() {
  const { colors } = useTheme();
  const t = useT();
  const list = usePlanner('stock'); const { add, change, remove } = usePlannerActions('stock');
  const [title, setTitle] = useState(''); const [qty, setQty] = useState('1'); const [min, setMin] = useState('1'); const [shared, setShared] = useState(false);
  const rows = list.data ?? [];
  const low = rows.filter((r) => r.data.qty <= r.data.min);
  const valid = title.trim() && /^\d{1,4}$/.test(qty) && /^\d{1,4}$/.test(min);
  const step = (r: PlannerItem, by: number) => change.mutate({ id: r.id, data: { ...r.data, qty: Math.max(0, Math.min(9999, r.data.qty + by)) } });
  const round = (label: string, sign: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 20, color: colors.ink }} maxFontSizeMultiplier={1}>{sign}</Text></Pressable>
  );
  return (
    <Screen top={false}>
      {low.length > 0 && <Card tint={colors.soft}><Txt kind="heading">Time to buy</Txt><Txt raw>{low.map((r) => r.title).join(', ')}</Txt></Card>}
      <Card style={{ gap: space.md }}>
        <Field label="Item name" value={title} onChangeText={setTitle} maxLength={120} placeholder="Rice 5kg" />
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <View style={{ flex: 1 }}><Field label="In the house" value={qty} onChangeText={setQty} keyboardType="number-pad" /></View>
          <View style={{ flex: 1 }}><Field label="Buy when at" value={min} onChangeText={setMin} keyboardType="number-pad" /></View>
        </View>
        <ShareSwitch value={shared} onChange={setShared} />
        <Button label="Add item" busy={add.isPending} disabled={!valid} onPress={() => add.mutate([{ title: title.trim(), data: { qty: Number(qty), min: Number(min) }, shared }], { onSuccess: () => setTitle('') })} />
      </Card>
      <Problem error={list.error ?? add.error ?? change.error ?? remove.error} />
      {list.isPending ? <Loading /> : !rows.length ? <Empty title="No stock yet" body="Keep count of rice, soap, diapers and more." /> : (
        <Card style={{ gap: space.md }}>
          {rows.map((r) => (
            <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <View style={{ flex: 1 }}><Txt raw kind="strong">{r.title}</Txt>{r.data.qty <= r.data.min && <Txt kind="small" color={colors.danger}>Running low</Txt>}</View>
              {round(t('Less {}', r.title), '−', () => step(r, -1))}
              <Txt kind="strong" style={{ minWidth: 30, textAlign: 'center' }}>{r.data.qty}</Txt>
              {round(t('More {}', r.title), '＋', () => step(r, 1))}
              {r.mine && <Remove name={r.title} onPress={() => remove.mutate(r.id)} />}
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}
