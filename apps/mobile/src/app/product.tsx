import { dayLabel, formatMYR } from '@olw/core';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Bar, Button, Card, Chip, Chips, Loading, Problem, Screen, Txt } from '@/components/ui';
import { useMergeProducts, usePrices, useProductPrices } from '@/data/planner';
import { useT } from '@/lib/i18n';
import { space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';

export default function Product() {
  const { colors } = useTheme();
  const t = useT();
  const { id, name } = useLocalSearchParams<{ id: string; name: string }>();
  const prices = useProductPrices(id); const others = usePrices(''); const merge = useMergeProducts();
  const [into, setInto] = useState<string | null>(null); const [open, setOpen] = useState(false);
  const rows = prices.data ?? [];
  const highest = Math.max(1, ...rows.map((r) => r.sen)); const lowest = Math.min(...rows.map((r) => r.sen));
  return (
    <Screen top={false}>
      <Stack.Screen options={{ title: t('Price history') }} />
      <Txt raw kind="title">{name}</Txt>
      {prices.isPending ? <Loading /> : !prices.data ? <Problem error={prices.error} retry={() => void prices.refetch()} /> : (
        <Card style={{ gap: space.md }}>
          {rows.map((r, i) => (
            <View key={i} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row' }}><View style={{ flex: 1 }}><Txt raw kind="strong">{r.merchant ?? t('Unnamed shop')}</Txt><Txt kind="small">{dayLabel(r.date)}</Txt></View><Txt kind="strong" color={r.sen === lowest ? colors.good : undefined}>{formatMYR(r.sen)}{r.sen === lowest && rows.length > 1 ? ' lowest' : ''}</Txt></View>
              <Bar percent={(r.sen * 100) / highest} color={r.sen === lowest ? colors.good : undefined} height={8} />
            </View>
          ))}
        </Card>
      )}
      <Button look="plain" label="Same as another product" onPress={() => setOpen(!open)} />
      {open && (
        <Card style={{ gap: space.md }}>
          <Txt kind="small">Shops print names differently. Join this one to another product and later receipts follow by themselves. This cannot be split again.</Txt>
          <Chips label="Product">{others.data?.filter((p) => p.product_id !== id).map((p) => <Chip raw key={p.product_id} label={p.name} selected={into === p.product_id} onPress={() => setInto(p.product_id)} />)}</Chips>
          <Problem error={merge.error} />
          <Button label="Join" disabled={!into} busy={merge.isPending} onPress={() => merge.mutate({ from: id, into: into! }, { onSuccess: () => (router.canGoBack() ? router.back() : router.replace('/prices')) })} />
        </Card>
      )}
    </Screen>
  );
}
