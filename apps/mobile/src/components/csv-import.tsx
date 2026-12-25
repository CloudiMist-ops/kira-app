import { readCsvRecords } from '@olw/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import { useState } from 'react';
import { useCategories, usePaymentMethods } from '@/data/queries';
import { sha256 } from '@/lib/hash';
import { supabase } from '@/lib/supabase';
import { useUserId } from '@/lib/session';
import { sameName } from '@/lib/translate';
import { space } from '@/theme/palettes';
import { Button, Card, Problem, Txt } from './ui';

/** The same row gives the same id, so importing a file twice adds nothing the second time. */
async function rowId(text: string) {
  const h = await sha256(new TextEncoder().encode(text));
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export function CsvImport() {
  const user = useUserId(); const client = useQueryClient();
  const categories = useCategories(); const methods = usePaymentMethods();
  const [found, setFound] = useState<ReturnType<typeof readCsvRecords> | null>(null);
  const open = useMutation({
    mutationFn: async () => {
      const result = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'text/plain'] });
      const file = result.assets?.[0]?.file;
      return file ? readCsvRecords(await file.text()) : null;
    },
    onSuccess: (r) => { if (r) { setFound(r); send.reset(); } },
  });
  const send = useMutation({
    mutationFn: async () => {
      const { data: have, error: readError } = await supabase.from('transactions').select('id').eq('user_id', user).limit(20000);
      if (readError) throw readError;
      const known = new Set((have ?? []).map((r) => r.id as string));
      const seen = new Map<string, number>(); let added = 0;
      const named = <T extends { name: string }>(list: T[] | undefined, name: string) => list?.find((x) => sameName(x.name, name));
      for (const r of found!.records) {
        const key = JSON.stringify([user, r]); const nth = (seen.get(key) ?? 0) + 1; seen.set(key, nth);
        const id = await rowId(`${key}#${nth}`);
        if (known.has(id)) continue;
        const { error } = await supabase.rpc('save_transaction', { p_id: id, p_data: { type: r.type, amount: r.amount, occurred_on: r.date, note: r.note, merchant: r.shop, category_id: r.type === 'expense' ? (named(categories.data, r.category)?.id ?? null) : null, payment_method_id: named(methods.data, r.method)?.id ?? null, visibility: 'private' }, p_items: [] });
        if (error) throw error;
        added++;
      }
      return added;
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['money'] }),
  });
  return (
    <Card style={{ gap: space.sm }}>
      <Txt kind="heading">From a CSV file</Txt>
      <Txt kind="small">Needs Date (year-month-day) and Amount columns. New records are private.</Txt>
      <Problem error={open.error?.message ?? send.error} />
      <Button look="soft" label="Choose CSV file" busy={open.isPending} onPress={() => open.mutate()} />
      {found && send.data === undefined && <><Txt>{found.records.length} records found, {found.skipped} rows could not be read.</Txt><Button label="Import CSV" busy={send.isPending} disabled={!found.records.length || !categories.data} onPress={() => send.mutate()} /></>}
      {send.data !== undefined && <Txt>Added {send.data} records.</Txt>}
    </Card>
  );
}
