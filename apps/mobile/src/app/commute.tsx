import { commute, dateStr, formatMYR, toDb, toSen } from '@olw/core';
import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { Switch, View } from 'react-native';
import { Button, Card, Field, Loading, Problem, Screen, Txt } from '@/components/ui';
import { useRouteActions, useRoutes, type SavedRoute } from '@/data/planner';
import { useCategories, useSaveTransaction } from '@/data/queries';
import { useT } from '@/lib/i18n';
import { space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';

const number = (text: string) => (/^\d{1,5}(\.\d{1,3})?$/.test(text.trim()) && Number(text) > 0 ? Number(text) : null);
export default function Commute() {
  const { colors } = useTheme();
  const t = useT();
  const routes = useRoutes(); const { add } = useRouteActions();
  const [form, setForm] = useState({ name: '', km: '', litres: '', price: '', toll: '', roundTrip: true }); const [error, setError] = useState('');
  const km = number(form.km), litres = number(form.litres), petrolPrice = number(form.price), toll = form.toll.trim() ? toSen(form.toll) : 0;
  const ready = km && litres && petrolPrice && toll !== null && toll >= 0;
  const cost = ready ? commute({ km, litresPer100km: litres, petrolPrice, toll, roundTrip: form.roundTrip }) : null;
  const field = (label: string, key: 'km' | 'litres' | 'price' | 'toll', placeholder: string) => <Field label={label} value={form[key]} onChangeText={(v) => setForm({ ...form, [key]: v })} keyboardType="decimal-pad" placeholder={placeholder} />;
  return (
    <Screen top={false}>
      {routes.isPending ? <Loading /> : !routes.data ? <Problem error={routes.error} retry={() => void routes.refetch()} /> : routes.data.map((r) => <RouteCard key={r.id} route={r} />)}
      <Card style={{ gap: space.md }}>
        <Txt kind="heading">Work out a trip</Txt>
        {field('Distance one way (km)', 'km', '20')}{field('Petrol use (litres per 100 km)', 'litres', '7')}{field('Petrol price (RM per litre)', 'price', 'See the pump')}{field('Toll one way (RM)', 'toll', '0.00')}
        <View style={{ flexDirection: 'row', alignItems: 'center' }}><Txt style={{ flex: 1 }}>There and back</Txt><Switch accessibilityLabel={t('There and back')} value={form.roundTrip} onValueChange={(roundTrip) => setForm({ ...form, roundTrip })} trackColor={{ true: colors.accent }} /></View>
        {cost && <View><Txt kind="title">{formatMYR(cost.total)}</Txt><Txt kind="small">Petrol {formatMYR(cost.petrol)}, toll {formatMYR(cost.toll)}</Txt></View>}
        <Field label="Route name" value={form.name} onChangeText={(name) => setForm({ ...form, name })} maxLength={80} placeholder="Home to office" />
        <Problem error={error || add.error} />
        <Button label="Save route" busy={add.isPending} onPress={() => { if (!ready || !form.name.trim()) return setError('Fill in the name, distance, petrol use and price'); setError(''); add.mutate({ name: form.name.trim(), km, litres, petrolPrice, toll, roundTrip: form.roundTrip }, { onSuccess: () => setForm({ ...form, name: '' }) }); }} />
      </Card>
    </Screen>
  );
}

function RouteCard({ route }: { route: SavedRoute }) {
  const { remove } = useRouteActions(); const save = useSaveTransaction(); const categories = useCategories();
  const [ids, setIds] = useState(() => [Crypto.randomUUID(), Crypto.randomUUID()] as const); const [confirming, setConfirming] = useState(false);
  const cost = commute({ km: route.km, litresPer100km: route.litres, petrolPrice: route.petrolPrice, toll: route.toll, roundTrip: route.roundTrip });
  const find = (name: string) => categories.data?.find((c) => c.name === name)?.id ?? null;
  async function record() {
    const one = (id: string, sen: number, category: string) => save.mutateAsync({ id, items: [], form: { type: 'expense', amount: toDb(sen), occurredOn: dateStr(new Date()), merchant: '', note: route.name, categoryId: find(category), paymentMethodId: null, shared: false } });
    try {
      if (cost.petrol > 0) await one(ids[0], cost.petrol, 'Petrol');
      if (cost.toll > 0) await one(ids[1], cost.toll, 'Toll');
      setIds([Crypto.randomUUID(), Crypto.randomUUID()]);
    } catch { /* shown by save.error; the same ids are used again, so nothing is recorded twice */ }
  }
  return (
    <Card style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row' }}><View style={{ flex: 1 }}><Txt raw kind="strong">{route.name}</Txt><Txt kind="small">Petrol {formatMYR(cost.petrol)}, toll {formatMYR(cost.toll)}{route.roundTrip ? ', there and back' : ''}</Txt></View><Txt kind="heading">{formatMYR(cost.total)}</Txt></View>
      <Problem error={save.error ?? remove.error} />
      <Button look="soft" label={save.isSuccess ? 'Recorded. Record again' : 'Record for today'} busy={save.isPending} disabled={!categories.data} onPress={() => void record()} />
      <Button look="danger" label={confirming ? 'Tap again to remove' : `Remove ${route.name}`} busy={remove.isPending} onPress={() => (confirming ? remove.mutate(route.id) : setConfirming(true))} />
    </Card>
  );
}
