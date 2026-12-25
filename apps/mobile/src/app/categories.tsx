import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Card, Field, Loading, Problem, Screen, Txt } from '@/components/ui';
import { useCategoryActions } from '@/data/planner';
import { useCategories } from '@/data/queries';
import { useNameOf, useT } from '@/lib/i18n';
import { sameName } from '@/lib/translate';
import { space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';

const COLOURS = ['#C2415A', '#A14E9B', '#6F5BB5', '#3F77B0', '#2E8584', '#3E8455', '#9A6B12', '#B8562B'];
export default function Categories() {
  const { colors } = useTheme();
  const t = useT(); const nameOf = useNameOf();
  const list = useCategories(); const { add, hide } = useCategoryActions();
  const [form, setForm] = useState({ name: '', emoji: '', color: COLOURS[0]! }); const [confirming, setConfirming] = useState<string | null>(null); const [error, setError] = useState('');
  function submit() {
    const name = form.name.trim();
    if (!name) return setError('Enter a name');
    if (list.data?.some((c) => sameName(c.name, name))) return setError('You already have this category');
    setError(''); add.mutate({ name, emoji: form.emoji.trim() || '🍓', color: form.color }, { onSuccess: () => setForm({ ...form, name: '', emoji: '' }) });
  }
  const duplicate = (add.error as { code?: string } | null)?.code === '23505';
  return (
    <Screen top={false}>
      <Card style={{ gap: space.md }}>
        <Txt kind="heading">New category</Txt>
        <Field label="Name" value={form.name} onChangeText={(name) => setForm({ ...form, name })} maxLength={40} />
        <Field label="Emoji" value={form.emoji} onChangeText={(emoji) => setForm({ ...form, emoji })} maxLength={8} placeholder="🍓" />
        <View accessibilityRole="radiogroup" accessibilityLabel={t('Colour')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>{COLOURS.map((c) => <Pressable key={c} accessibilityRole="radio" accessibilityLabel={c} accessibilityState={{ checked: form.color === c }} onPress={() => setForm({ ...form, color: c })} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c, borderWidth: form.color === c ? 4 : 0, borderColor: colors.ink }} />)}</View>
        <Problem error={error || (duplicate ? 'That name was used by a category you removed. Choose another name.' : add.error)} />
        <Button label="Add category" busy={add.isPending} onPress={submit} />
      </Card>
      {list.isPending ? <Loading /> : !list.data ? <Problem error={list.error} retry={() => void list.refetch()} /> : (
        <Card>{list.data.map((c) => <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center' }}><Txt raw style={{ flex: 1 }}>{c.emoji}  {nameOf(c.name)}</Txt><Button look="plain" label={confirming === c.id ? 'Tap again' : 'Remove'} onPress={() => (confirming === c.id ? hide.mutate(c.id) : setConfirming(c.id))} /></View>)}</Card>
      )}
      <Problem error={hide.error} />
      <Txt kind="small" style={{ textAlign: 'center' }}>Removing hides the category from new records. Old records keep it.</Txt>
    </Screen>
  );
}
