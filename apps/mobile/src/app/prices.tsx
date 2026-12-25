import { dayLabel, formatMYR } from '@olw/core';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Card, Empty, Field, Loading, Problem, Screen, Txt } from '@/components/ui';
import { usePrices } from '@/data/planner';
import { useT } from '@/lib/i18n';
import { space } from '@/theme/palettes';

export default function Prices() {
  const t = useT();
  const [text, setText] = useState(''); const [search, setSearch] = useState('');
  useEffect(() => { const timer = setTimeout(() => setSearch(text.trim()), 350); return () => clearTimeout(timer); }, [text]);
  const prices = usePrices(search);
  return (
    <Screen top={false} onRefresh={() => void prices.refetch()} refreshing={prices.isRefetching}>
      <Field label="Search" placeholder="Product or shop" value={text} onChangeText={setText} autoCorrect={false} clearButtonMode="while-editing" />
      {prices.isPending ? <Loading /> : !prices.data ? <Problem error={prices.error} retry={() => void prices.refetch()} />
        : prices.data.length === 0 ? <Card><Empty title={search ? 'No product found' : 'No prices yet'} body={search ? 'Try a shorter word.' : 'Add items to an expense, or scan a receipt, and compare what you paid at each shop.'} action={search ? undefined : <Button label="Scan receipt" onPress={() => router.push('/scan')} />} /></Card>
        : prices.data.map((p) => (
          <Pressable key={p.product_id} accessibilityRole="button" accessibilityLabel={t('{}, lowest {}', p.name, formatMYR(p.lowest))} onPress={() => router.push({ pathname: '/product', params: { id: p.product_id, name: p.name } })}>
            <Card style={{ gap: 2 }}>
              <View style={{ flexDirection: 'row', gap: space.md }}><Txt raw kind="strong" style={{ flex: 1 }}>{p.name}</Txt><Txt kind="heading">{formatMYR(p.lowest)}</Txt></View>
              <Txt raw kind="small">{t('Lowest at {}, {}', p.lowest_at ?? t('an unnamed shop'), t(dayLabel(p.lowest_on)))}</Txt>
              {p.times > 1 && <Txt raw kind="small">{t('Last {} at {}. Average {}, bought {} times.', formatMYR(p.latest), p.latest_at ?? t('an unnamed shop'), formatMYR(p.average), p.times)}</Txt>}
            </Card>
          </Pressable>
        ))}
      <Txt kind="small" style={{ textAlign: 'center' }}>Prices per piece, from your own purchases. Shops may charge something else today.</Txt>
    </Screen>
  );
}
