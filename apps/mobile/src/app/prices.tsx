import { dayLabel, formatMYR } from '@olw/core';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Card, Empty, Field, Loading, Problem, Screen, Txt } from '@/components/ui';
import { usePrices } from '@/data/planner';
import { space } from '@/theme/palettes';

export default function Prices() {
  const [text, setText] = useState(''); const [search, setSearch] = useState('');
  useEffect(() => { const t = setTimeout(() => setSearch(text.trim()), 350); return () => clearTimeout(t); }, [text]);
  const prices = usePrices(search);
  return (
    <Screen top={false} onRefresh={() => void prices.refetch()} refreshing={prices.isRefetching}>
      <Field label="Search" placeholder="Product or shop" value={text} onChangeText={setText} autoCorrect={false} clearButtonMode="while-editing" />
      {prices.isPending ? <Loading /> : !prices.data ? <Problem error={prices.error} retry={() => void prices.refetch()} />
        : prices.data.length === 0 ? <Card><Empty title={search ? 'No product found' : 'No prices yet'} body={search ? 'Try a shorter word.' : 'Add items to an expense, or scan a receipt, and compare what you paid at each shop.'} action={search ? undefined : <Button label="Scan receipt" onPress={() => router.push('/scan')} />} /></Card>
        : prices.data.map((p) => (
          <Pressable key={p.product_id} accessibilityRole="button" accessibilityLabel={`${p.name}, lowest ${formatMYR(p.lowest)}`} onPress={() => router.push({ pathname: '/product', params: { id: p.product_id, name: p.name } })}>
            <Card style={{ gap: 2 }}>
              <View style={{ flexDirection: 'row', gap: space.md }}><Txt kind="strong" style={{ flex: 1 }}>{p.name}</Txt><Txt kind="heading">{formatMYR(p.lowest)}</Txt></View>
              <Txt kind="small">Lowest at {p.lowest_at ?? 'an unnamed shop'}, {dayLabel(p.lowest_on)}</Txt>
              {p.times > 1 && <Txt kind="small">Last {formatMYR(p.latest)} at {p.latest_at ?? 'an unnamed shop'}. Average {formatMYR(p.average)}, bought {p.times} times.</Txt>}
            </Card>
          </Pressable>
        ))}
      <Txt kind="small" style={{ textAlign: 'center' }}>Prices per piece, from your own purchases. Shops may charge something else today.</Txt>
    </Screen>
  );
}
