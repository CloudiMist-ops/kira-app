import { dateStr, dayLabel, monthOf, toCsv, toDb } from '@olw/core';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MonthPicker, TransactionRow } from '@/components/money';
import { SyncBar } from '@/components/sync-bar';
import { Backdrop, Button, Card, Chip, Chips, Empty, Field, Loading, Problem, Txt } from '@/components/ui';
import { historyAll, useCategories, useHistory, useMerchants, usePaymentMethods, usePeople, type HistoryFilter } from '@/data/queries';
import { shareText } from '@/lib/share';
import { space } from '@/theme/palettes';

export default function History() {
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<HistoryFilter>({ month: monthOf(dateStr(new Date())), type: null, category: null, search: '', partner: false });
  const [search, setSearch] = useState('');
  const [more, setMore] = useState(false);
  useEffect(() => { const t = setTimeout(() => setFilter((f) => (f.search === search.trim() ? f : { ...f, search: search.trim() })), 350); return () => clearTimeout(t); }, [search]);
  const categories = useCategories(); const partner = usePeople().data?.partner;
  const methods = usePaymentMethods(); const shops = useMerchants();
  const thisYear = new Date().getFullYear();
  const query = useHistory(filter);
  const rows = query.data?.pages.flat() ?? [];
  const csv = useMutation({
    mutationFn: async () => {
      const all = await historyAll(filter);
      const table = [['Date', 'Type', 'Amount (RM)', 'Category', 'Shop', 'Paid with', 'Note'], ...all.map((r) => [r.occurred_on, r.type, toDb(r.sen), r.category_name ?? '', r.merchant_name ?? '', r.payment_method_name ?? '', r.note ?? ''])];
      await shareText(`records-${dateStr(new Date())}.csv`, '\uFEFF' + toCsv(table), 'text/csv', 'public.comma-separated-values-text');
    },
  });
  const set = (patch: Partial<HistoryFilter>) => setFilter((f) => ({ ...f, ...patch }));

  const header = (
    <View style={{ gap: space.md, paddingBottom: space.md }}>
      <Txt kind="title">History</Txt>
      <SyncBar />
      {filter.month
        ? <MonthPicker month={filter.month} onChange={(month) => set({ month })} />
        : <Txt kind="heading" style={{ textAlign: 'center', paddingVertical: 9 }}>{filter.year ? String(filter.year) : 'All months'}</Txt>}
      <Field label="Search" placeholder="Shop, note or product" value={search} onChangeText={setSearch} autoCorrect={false} returnKeyType="search" clearButtonMode="while-editing" />
      <Chips label="Type">
        <Chip label="All" selected={filter.type === null} onPress={() => set({ type: null })} />
        <Chip label="Expenses" selected={filter.type === 'expense'} onPress={() => set({ type: 'expense' })} />
        <Chip label="Income" selected={filter.type === 'income'} onPress={() => set({ type: 'income' })} />
        <Chip role="button" label={more ? 'Fewer filters' : 'More filters'} selected={filter.category !== null || !filter.month || !!filter.method || !!filter.merchant} onPress={() => setMore(!more)} />
      </Chips>
      {more && (
        <Card style={{ gap: space.md }}>
          <Chip role="button" label="All months" selected={!filter.month && !filter.year} onPress={() => set({ month: filter.month || filter.year ? null : monthOf(dateStr(new Date())), year: null })} />
          <Chips label="Year">{[thisYear, thisYear - 1, thisYear - 2].map((y) => <Chip key={y} role="button" label={String(y)} selected={filter.year === y} onPress={() => set(filter.year === y ? { year: null, month: monthOf(dateStr(new Date())) } : { year: y, month: null })} />)}</Chips>
          <Chips label="Paid with">{methods.data?.map((m) => <Chip key={m.id} role="button" label={m.name} selected={filter.method === m.id} onPress={() => set({ method: filter.method === m.id ? null : m.id })} />)}</Chips>
          {!!shops.data?.length && <Chips label="Shop">{shops.data.map((m) => <Chip key={m.id} role="button" label={m.name} selected={filter.merchant === m.id} onPress={() => set({ merchant: filter.merchant === m.id ? null : m.id })} />)}</Chips>}
          <Chips label="Category">{categories.data?.map((c) => <Chip key={c.id} role="button" label={`${c.emoji} ${c.name}`} selected={filter.category === c.id} onPress={() => set({ category: filter.category === c.id ? null : c.id })} />)}</Chips>
        </Card>
      )}
      {partner && (
        <Chips label="Whose records">
          <Chip label="Mine" selected={!filter.partner} onPress={() => set({ partner: false })} />
          <Chip label={`Shared by ${partner.display_name || 'partner'}`} selected={filter.partner} onPress={() => set({ partner: true, category: null, method: null, merchant: null })} />
        </Chips>
      )}
      <Button look="plain" label="Export CSV" busy={csv.isPending} disabled={!rows.length} onPress={() => csv.mutate()} />
      <Problem error={csv.error} />
      {query.error && <Problem error={query.error} retry={() => void query.refetch()} />}
    </View>
  );
  return (
    <Backdrop>
      <FlatList
        data={rows} keyExtractor={(r) => r.id} ListHeaderComponent={header} contentInsetAdjustmentBehavior="never" keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        contentContainerStyle={{ padding: space.lg, paddingTop: insets.top + space.lg, paddingBottom: insets.bottom + 100, width: '100%', maxWidth: 620, alignSelf: 'center' }}
        renderItem={({ item, index }) => (
          <View>
            {rows[index - 1]?.occurred_on !== item.occurred_on && <Txt kind="small" style={{ fontWeight: '600', paddingTop: space.md }}>{dayLabel(item.occurred_on)}</Txt>}
            <TransactionRow row={item} />
          </View>
        )}
        onRefresh={() => void query.refetch()} refreshing={query.isRefetching && !query.isFetchingNextPage}
        onEndReached={() => { if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage(); }}
        ListEmptyComponent={query.isPending ? <Loading /> : query.error ? undefined : <Empty title="No records found" body={filter.search ? 'Try another word, or look in all months.' : 'There is nothing in this view yet.'} />}
        ListFooterComponent={query.isFetchingNextPage ? <Loading /> : query.hasNextPage ? <Button look="plain" label="Show more" onPress={() => void query.fetchNextPage()} /> : undefined}
      />
    </Backdrop>
  );
}
