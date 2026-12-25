import { addDays, checkItems, dateStr, formatMYR, transactionForm, type ItemInput, type TransactionForm } from '@olw/core';
import * as Crypto from 'expo-crypto';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { ReceiptFile } from '@/components/receipt-file';
import { Button, Card, Chip, Chips, Field, Loading, Problem, Screen, Txt } from '@/components/ui';
import { useCategories, useDeleteTransaction, usePaymentMethods, usePeople, useSaveTransaction, useTransaction, type TransactionDraft } from '@/data/queries';
import { useNameOf, useT } from '@/lib/i18n';
import { uploadReceipt } from '@/lib/drive';
import { getScan } from '@/lib/scan';
import { font, radius, space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';

const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

export default function TransactionScreen() {
  const { id, type, date, receipt, method } = useLocalSearchParams<{ id?: string; type?: string; date?: string; receipt?: string; method?: string }>();
  const existing = useTransaction(id);
  const t = useT();
  const scan = id ? null : getScan(receipt);
  const title = id ? 'Edit record' : scan ? 'Check the receipt' : type === 'income' ? 'Add income' : 'Add expense';
  const blank: TransactionDraft = { form: { type: type === 'income' ? 'income' : 'expense', amount: '', occurredOn: date ?? dateStr(new Date()), merchant: '', note: '', categoryId: null, paymentMethodId: method ?? null, shared: false }, items: [] };
  return (
    <Screen top={false}>
      <Stack.Screen options={{ title: t(title) }} />
      {scan && <Card style={{ gap: space.sm }}><Txt kind="strong">Not saved yet</Txt><Txt kind="small">Compare this with the receipt, fix what is wrong, then save.</Txt>{scan.warnings.map((w) => <Txt raw key={w}>⚠️ {t(w)}</Txt>)}</Card>}
      {id && existing.data && <ReceiptFile transactionId={id} />}
      {id && existing.isPending ? <Loading /> : id && !existing.data ? <Problem error={existing.error} retry={() => void existing.refetch()} /> : <Editor id={id} initial={existing.data ?? scan?.draft ?? blank} />}
    </Screen>
  );
}

function Editor({ id, initial }: { id?: string; initial: TransactionDraft }) {
  const { colors } = useTheme();
  const t = useT(); const nameOf = useNameOf();
  const [newId] = useState(() => Crypto.randomUUID());
  const [form, setForm] = useState(initial.form);
  const [items, setItems] = useState<ItemInput[]>(initial.items);
  const [itemError, setItemError] = useState('');
  const [errors, setErrors] = useState<Partial<Record<keyof TransactionForm, string>>>({});
  const [confirming, setConfirming] = useState(false);
  const categories = useCategories(); const methods = usePaymentMethods(); const partner = usePeople().data?.partner;
  const save = useSaveTransaction(); const remove = useDeleteTransaction();
  const set = <K extends keyof TransactionForm>(key: K, value: TransactionForm[K]) => { setForm((f) => ({ ...f, [key]: value })); setErrors((e) => ({ ...e, [key]: undefined })); };
  const today = dateStr(new Date());

  function submit() {
    const parsed = transactionForm.safeParse(form);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [i.path[0], i.message]).reverse()));
      return;
    }
    const checked = checkItems(parsed.data.type === 'expense' ? items : []);
    if (checked.bad) { setItemError(`Check item ${checked.bad}: it needs a name and a price like 24.90`); return; }
    const receiptId = initial.receiptId;
    save.mutate({ id: id ?? newId, form: parsed.data, items: checked.items, receiptId }, {
      onSuccess: () => {
        // Copy the original to Google Drive if it is connected. A failure never undoes the record;
        // the picture can be attached later from the record itself.
        const scanned = getScan(receiptId);
        if (scanned && receiptId) void uploadReceipt(receiptId, scanned.file).catch(() => {});
        close();
      },
    });
  }
  return (
    <View style={{ gap: space.xl }}>
      <Field label="Amount (RM)" value={form.amount} onChangeText={(v) => set('amount', v)} error={errors.amount} placeholder="0.00" keyboardType="decimal-pad" autoFocus={!id && !initial.receiptId} style={{ fontFamily: font.display, fontSize: 34, minHeight: 72 }} />
      {form.type === 'expense' && (
        <View style={{ gap: space.sm }}>
          <Txt kind="strong">Category</Txt>
          {categories.isPending && <Loading />}<Problem error={categories.error} retry={() => void categories.refetch()} />
          <View accessibilityRole="radiogroup" accessibilityLabel={t('Category')} style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space.sm }}>
            {categories.data?.map((c) => {
              const on = form.categoryId === c.id;
              return (
                <Pressable key={c.id} accessibilityRole="radio" accessibilityLabel={`${c.emoji} ${nameOf(c.name)}`} accessibilityState={{ checked: on }} onPress={() => set('categoryId', c.id)} style={{ width: '25%', paddingHorizontal: 3 }}>
                  <View style={{ alignItems: 'center', justifyContent: 'center', minHeight: 78, borderRadius: radius.md, borderWidth: 2.5, borderColor: on ? colors.accent : 'transparent', backgroundColor: on ? colors.soft : colors.card, padding: 4 }}>
                    <Text style={{ fontSize: 26 }} maxFontSizeMultiplier={1}>{c.emoji}</Text>
                    <Txt raw kind="small" color={colors.ink} numberOfLines={2} style={{ textAlign: 'center', fontSize: 12, lineHeight: 15 }}>{nameOf(c.name)}</Txt>
                  </View>
                </Pressable>
              );
            })}
          </View>
          {errors.categoryId && <Txt kind="small" color={colors.danger}>{errors.categoryId}</Txt>}
        </View>
      )}
      <Field label={form.type === 'expense' ? 'Shop' : 'From'} value={form.merchant} onChangeText={(v) => set('merchant', v)} placeholder={form.type === 'expense' ? 'Watsons, 99 Speedmart…' : 'Salary, refund…'} maxLength={120} />
      <View style={{ gap: space.sm }}>
        <Field label="Date" value={form.occurredOn} onChangeText={(v) => set('occurredOn', v)} error={errors.occurredOn} hint="Year-month-day" keyboardType="numbers-and-punctuation" maxLength={10} />
        <Chips label="Quick date">
          <Chip label="Today" selected={form.occurredOn === today} onPress={() => set('occurredOn', today)} />
          <Chip label="Yesterday" selected={form.occurredOn === addDays(today, -1)} onPress={() => set('occurredOn', addDays(today, -1))} />
        </Chips>
      </View>
      <View style={{ gap: space.sm }}>
        <Txt kind="strong">{form.type === 'expense' ? 'Paid with' : 'Received by'}</Txt>
        <Chips label="Payment method">{methods.data?.map((m) => <Chip raw key={m.id} label={nameOf(m.name)} selected={form.paymentMethodId === m.id} onPress={() => set('paymentMethodId', form.paymentMethodId === m.id ? null : m.id)} />)}</Chips>
      </View>
      {form.type === 'expense' && <Items rows={items} error={itemError} onChange={(next) => { setItems(next); setItemError(''); }} />}
      <Field label="Note" value={form.note} onChangeText={(v) => set('note', v)} maxLength={500} multiline />
      {partner && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View style={{ flex: 1 }}><Txt raw kind="strong">{t('Share with {}', partner.display_name || t('partner'))}</Txt><Txt kind="small">They can see this record but not change it.</Txt></View>
          <Switch accessibilityLabel={t('Share this record')} value={form.shared} onValueChange={(v) => set('shared', v)} trackColor={{ true: colors.accent }} />
        </View>
      )}
      <Problem error={save.error ?? remove.error} />
      <View style={{ gap: space.sm }}>
        <Button label="Save" onPress={submit} busy={save.isPending} />
        {id && <Button look="danger" label={confirming ? 'Tap again to delete' : 'Delete'} busy={remove.isPending} onPress={() => (confirming ? remove.mutate(id, { onSuccess: close }) : setConfirming(true))} />}
      </View>
    </View>
  );
}

function Items({ rows, error, onChange }: { rows: ItemInput[]; error: string; onChange: (rows: ItemInput[]) => void }) {
  const { colors } = useTheme();
  const edit = (index: number, patch: Partial<ItemInput>) => onChange(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  const checked = checkItems(rows);
  return (
    <View style={{ gap: space.md }}>
      <View><Txt kind="strong">Items</Txt><Txt kind="small">{checked.items.length ? `${checked.items.length === 1 ? '1 item' : `${checked.items.length} items`}, ${formatMYR(checked.items.reduce((a, i) => a + i.sen, 0))}` : 'Optional. Items build your price history.'}</Txt></View>
      {rows.map((row, i) => (
        <Card key={i} style={{ gap: space.sm }}>
          <Field label={`Item ${i + 1}`} value={row.name} onChangeText={(name) => edit(i, { name })} maxLength={200} placeholder="Micellar Water 400ml" />
          <View style={{ flexDirection: 'row', gap: space.md }}>
            <View style={{ flex: 1 }}><Field label="How many" value={row.quantity} onChangeText={(quantity) => edit(i, { quantity })} keyboardType="decimal-pad" /></View>
            <View style={{ flex: 2 }}><Field label="Price paid for all (RM)" value={row.price} onChangeText={(price) => edit(i, { price })} keyboardType="decimal-pad" placeholder="0.00" /></View>
          </View>
          <Button look="plain" label={`Remove item ${i + 1}`} onPress={() => onChange(rows.filter((_, x) => x !== i))} />
        </Card>
      ))}
      {error !== '' && <Txt kind="small" color={colors.danger}>{error}</Txt>}
      <Button look="soft" label="Add item" onPress={() => onChange([...rows, { name: '', quantity: '1', price: '' }])} />
    </View>
  );
}
