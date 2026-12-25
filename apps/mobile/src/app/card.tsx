import { dateStr, payCycle, toDb, toSen } from '@olw/core';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { CardFace } from '@/components/cards';
import { Button, Card, Chip, Chips, Field, Loading, Problem, Screen, Txt } from '@/components/ui';
import { CARD_COLORS, KINDS, PRESET_CARDS, useCardActions, useDashboard, type CardKind, type MoneyCard } from '@/data/cards';
import { pickPicture, usePicture, useSetPicture } from '@/lib/pictures';
import { useNameOf, useT } from '@/lib/i18n';
import { space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';

const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

export default function CardScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const board = useDashboard(payCycle(dateStr(new Date()), 1));
  const existing = board.data?.cards.find((c) => c.id === id);
  return (
    <Screen top={false}>
      <Stack.Screen options={{ title: t(id ? 'Edit card' : 'Add card') }} />
      {id && !existing ? (board.isPending ? <Loading /> : <Problem error={board.error ?? 'This card is no longer here.'} />) : <Editor existing={existing} />}
    </Screen>
  );
}

function Editor({ existing }: { existing?: MoneyCard }) {
  const { colors } = useTheme();
  const t = useT(); const nameOf = useNameOf();
  const [name, setName] = useState(nameOf(existing?.name ?? ''));
  const [kind, setKind] = useState<CardKind>(existing && existing.kind in KINDS ? existing.kind : 'online_banking');
  const [color, setColor] = useState(existing?.color ?? CARD_COLORS[0]!);
  const [balance, setBalance] = useState(existing ? toDb(existing.balance) : '');
  const saved = usePicture(existing?.id ?? 'new');
  const [picked, setPicked] = useState<string | null | undefined>(undefined); // undefined = not changed
  const picture = picked === undefined ? (existing ? saved : null) : picked;
  const [tried, setTried] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [pictureError, setPictureError] = useState('');
  const { save, remove } = useCardActions();
  const setPicture = useSetPicture();
  const sen = balance.trim() === '' ? 0 : toSen(balance);

  async function submit() {
    setTried(true);
    if (!name.trim() || sen === null) return;
    // A default name such as Cash is shown in the person's language but saved the way it was.
    const typed = name.trim(); const stored = [existing?.name, ...PRESET_CARDS.map((p) => p.name)].find((n) => n && nameOf(n) === typed) ?? typed;
    try {
      const id = await save.mutateAsync({ id: existing?.id ?? null, name: stored, kind, color, balance: sen });
      if (picked !== undefined) await setPicture(id, picked);
      close();
    } catch (e) { if (picked !== undefined && !save.isError) setPictureError('The card is saved but the picture could not be.'); void e; }
  }
  return (
    <View style={{ gap: space.lg }}>
      <CardFace id={existing?.id ?? 'new'} name={name || t('Card name')} kind={kind} color={color} balance={sen ?? 0} moneyIn={existing?.in ?? 0} moneyOut={existing?.out ?? 0} hidden={false} picture={picture} />
      {!existing && (
        <View style={{ gap: space.sm }}>
          <Txt kind="strong">Quick choice</Txt>
          <Chips label="Quick choice">{PRESET_CARDS.map((p) => <Chip raw key={p.name} label={nameOf(p.name)} selected={name === nameOf(p.name)} onPress={() => { setName(nameOf(p.name)); setKind(p.kind); setColor(p.color); }} />)}</Chips>
        </View>
      )}
      <Field label="Card name" value={name} onChangeText={setName} maxLength={40} placeholder="Any bank or e-wallet" error={tried && !name.trim() ? 'Give the card a name' : undefined} />
      <Chips label="Card type">{(Object.keys(KINDS) as CardKind[]).map((k) => <Chip key={k} label={KINDS[k]} selected={kind === k} onPress={() => setKind(k)} />)}</Chips>
      <Field label="Balance today (RM)" value={balance} onChangeText={setBalance} keyboardType="numbers-and-punctuation" placeholder="0.00" hint="Type what your bank shows. It then follows the records you add." error={tried && sen === null ? 'Enter an amount like 250.00' : undefined} />
      <Card style={{ gap: space.md }}>
        <Txt kind="heading">Wallpaper</Txt>
        <Txt kind="small">Choose any picture for this card. It stays on this phone.</Txt>
        <Button look="soft" label={picture ? 'Change picture' : 'Choose picture'} onPress={() => void pickPicture([16, 10]).then((uri) => { if (uri) setPicked(uri); }, () => setPictureError('The picture could not be opened.'))} />
        {picture && <Button look="plain" label="Remove picture" onPress={() => setPicked(null)} />}
        <Txt kind="strong">Card colour</Txt>
        <View accessibilityRole="radiogroup" accessibilityLabel={t('Card colour')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
          {CARD_COLORS.map((c) => <Pressable key={c} accessibilityRole="radio" accessibilityLabel={c} accessibilityState={{ checked: color === c }} onPress={() => setColor(c)} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c, borderWidth: color === c ? 4 : 1, borderColor: color === c ? colors.ink : colors.line }} />)}
        </View>
      </Card>
      <Problem error={pictureError || save.error || remove.error} />
      <Button label="Save card" onPress={() => void submit()} busy={save.isPending} />
      {existing && <>
        <Button look="soft" label="Add expense with this card" onPress={() => router.replace({ pathname: '/transaction', params: { type: 'expense', method: existing.id } })} />
        <Button look="danger" label={confirming ? 'Tap again to remove' : 'Remove card'} busy={remove.isPending} onPress={() => (confirming ? remove.mutate(existing.id, { onSuccess: () => { void setPicture(existing.id, null); close(); } }) : setConfirming(true))} />
        <Txt kind="small" style={{ textAlign: 'center' }}>Removing a card keeps its records.</Txt>
      </>}
    </View>
  );
}
