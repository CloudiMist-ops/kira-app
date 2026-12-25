import { addDays, dateStr, dayLabel, liveStreak, plantStage } from '@olw/core';
import { useState } from 'react';
import { Switch, View } from 'react-native';
import { Heart, Plant } from '@/components/art';
import { LoveButton } from '@/components/love-button';
import { Button, Card, Field, Loading, Problem, Screen, Txt } from '@/components/ui';
import { useLove, usePeople } from '@/data/queries';
import { useAddMemory, useMemories } from '@/data/planner';
import { useT } from '@/lib/i18n';
import { useUserId } from '@/lib/session';
import { space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';

const REWARDS = [
  ['first_heart', 'First heart', '1 heart'], ['berry_heart', 'Berry heart', '7 days in a row'], ['blossom_heart', 'Blossom heart', '14 days in a row'],
  ['golden_heart', 'Golden heart', '30 days in a row'], ['garden_30', 'Little garden', '30 hearts'], ['garden_100', 'Big garden', '100 hearts'],
] as const;
const MESSAGES = ['Hope today is gentle with you.', 'Drink some water, you two.', 'Small things count.', 'You make ordinary days nicer.', 'A little love goes a long way.', 'Rest is allowed.', 'Thank you for being here.'];
const weekday = (d: string, letters: string) => letters[(new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7]!;

export default function Love() {
  const { colors } = useTheme();
  const t = useT();
  const love = useLove(); const partner = usePeople().data?.partner;
  const today = dateStr(new Date());
  if (love.isPending) return <Screen><Txt kind="title">Love</Txt><Loading /></Screen>;
  if (!love.data) return <Screen><Txt kind="title">Love</Txt><Problem error={love.error} retry={() => void love.refetch()} /></Screen>;
  const { mine, days, partnerDays, rewards } = love.data;
  const done = mine.last_checkin === today;
  const streak = liveStreak(mine.current_streak, mine.last_checkin, today);
  const plant = plantStage(mine.total_hearts);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));

  const row = (label: string, sent: string[]) => (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Txt raw kind="small" style={{ width: 76 }} numberOfLines={1}>{label}</Txt>
      {week.map((d) => <View key={d} accessible accessibilityLabel={`${label}, ${t(dayLabel(d))}, ${t(sent.includes(d) ? 'heart sent' : 'no heart')}`} style={{ flex: 1, alignItems: 'center' }}><Heart size={24} filled={sent.includes(d)} /></View>)}
    </View>
  );
  return (
    <Screen onRefresh={() => void love.refetch()} refreshing={love.isRefetching}>
      <View style={{ alignItems: 'center', gap: space.sm, paddingTop: space.md }}>
        <LoveButton streak={mine} size={210} />
        <Txt kind="title" style={{ textAlign: 'center' }}>{done ? 'Sent with love' : 'Send a little love today'}</Txt>
        <Txt color={colors.muted} style={{ textAlign: 'center' }}>{done ? MESSAGES[Number(today.replaceAll('-', '')) % MESSAGES.length] : 'Tap the heart. One a day is enough.'}</Txt>
      </View>
      <View style={{ flexDirection: 'row' }}>
        {([['Days in a row', streak], ['Longest', mine.longest_streak], ['All hearts', mine.total_hearts]] as const).map(([label, n]) => (
          <View key={label} style={{ flex: 1, alignItems: 'center' }}><Txt kind="title">{n}</Txt><Txt kind="small">{label}</Txt></View>
        ))}
      </View>
      <Card style={{ gap: space.md }}>
        <Txt kind="heading">This week</Txt>
        <View style={{ flexDirection: 'row' }}><View style={{ width: 76 }} />{week.map((d) => <Txt raw key={d} kind="small" style={{ flex: 1, textAlign: 'center' }}>{weekday(d, t('MTWTFSS'))}</Txt>)}</View>
        {row(t('You'), days)}
        {partner && row(partner.display_name || t('Partner'), partnerDays)}
      </Card>
      <MemoryJar partner={partner?.display_name ?? null} connected={!!partner} />
      <Card style={{ alignItems: 'center' }}>
        <Txt kind="heading" style={{ alignSelf: 'flex-start' }}>Strawberry garden</Txt>
        <Plant total={mine.total_hearts} size={230} />
        <Txt kind="strong">{plant.name}</Txt>
        <Txt kind="small" style={{ textAlign: 'center' }}>{plant.next ? `${plant.next - mine.total_hearts} more ${plant.next - mine.total_hearts === 1 ? 'heart' : 'hearts'} until it grows. Missing a day never makes it shrink.` : 'Fully grown. Thank you for looking after it.'}</Txt>
      </Card>
      <Card style={{ gap: space.md }}>
        <Txt kind="heading">Collection</Txt>
        {REWARDS.map(([key, name, how]) => (
          <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <Heart size={34} filled={rewards.includes(key)} />
            <View style={{ flex: 1 }}><Txt kind="strong">{name}</Txt><Txt kind="small">{rewards.includes(key) ? 'Unlocked' : how}</Txt></View>
          </View>
        ))}
      </Card>
    </Screen>
  );
}

function MemoryJar({ partner, connected }: { partner: string | null; connected: boolean }) {
  const { colors } = useTheme();
  const t = useT();
  const me = useUserId(); const memories = useMemories(); const add = useAddMemory();
  const [body, setBody] = useState(''); const [shared, setShared] = useState(true);
  const name = partner || t('your partner');
  return (
    <Card style={{ gap: space.md }}>
      <Txt kind="heading">Memory jar</Txt>
      <Field label="A few words for today" value={body} onChangeText={setBody} maxLength={280} multiline placeholder="Thank you for dinner" />
      {connected && <View style={{ flexDirection: 'row', alignItems: 'center' }}><Txt raw style={{ flex: 1 }}>{t('Show it to {}', name)}</Txt><Switch accessibilityLabel={t('Show it to {}', name)} value={shared} onValueChange={setShared} trackColor={{ true: colors.accent }} /></View>}
      <Problem error={add.error ?? memories.error} />
      <Button look="soft" label="Keep it" disabled={!body.trim()} busy={add.isPending} onPress={() => add.mutate({ body: body.trim(), date: dateStr(new Date()), shared: connected && shared }, { onSuccess: () => setBody('') })} />
      {memories.data?.slice(0, 10).map((m) => <View key={m.id}><Txt raw>{m.body}</Txt><Txt raw kind="small">{m.user_id === me ? t('You') : name}, {t(dayLabel(m.memory_date))}</Txt></View>)}
    </Card>
  );
}
