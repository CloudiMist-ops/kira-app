import { DEFAULT_THEME, type ThemeSettings } from '@olw/core';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Bear, Heart } from '@/components/art';
import { Button, Card, Chip, Chips, Field, Problem, Screen, Txt } from '@/components/ui';
import { useSaveProfile } from '@/data/queries';
import { useT } from '@/lib/i18n';
import { pickPicture, usePicture, useSetPicture } from '@/lib/pictures';
import { buildColors, font, PRESETS, radius, space, SWATCHES } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';

export default function ThemeStudio() {
  const theme = useTheme();
  const { colors } = theme;
  const t = useT();
  const saveProfile = useSaveProfile();
  const ownMascot = usePicture('mascot'); const setPicture = useSetPicture();
  const [draft, setDraft] = useState<ThemeSettings>(theme.settings);
  const [paper, setPaper] = useState<string | null>(theme.wallpaper);
  const [status, setStatus] = useState<{ error?: string; done?: boolean }>({});
  const set = (patch: Partial<ThemeSettings>) => { setDraft((d) => ({ ...d, ...patch })); setStatus({}); };
  const preview = buildColors(draft, draft.mode === 'system' ? colors.dark : draft.mode === 'dark');

  async function pick() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (!result.canceled && result.assets[0]) { setPaper(result.assets[0].uri); setStatus({}); }
  }
  async function pickMascot() {
    try {
      const uri = await pickPicture([1, 1]);
      if (uri) { await setPicture('mascot', uri); set({ mascot: 'mine' }); }
    } catch { setStatus({ error: 'The picture could not be saved. Try another one.' }); }
  }
  async function save() {
    try {
      if (paper !== theme.wallpaper) await theme.setWallpaper(paper);
      theme.apply(draft);
      setStatus({ done: true });
      saveProfile.mutate({ theme: draft }); // the phone already has it; the account copy may follow later
    } catch { setStatus({ error: 'The picture could not be saved. Try another one.' }); }
  }

  const swatches = (label: string, key: 'primary' | 'accent') => (
    <View style={{ gap: space.sm }}>
      <Txt kind="strong">{label}</Txt>
      <View accessibilityRole="radiogroup" accessibilityLabel={t(label)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
        {SWATCHES.map((c) => <Pressable key={c} accessibilityRole="radio" accessibilityLabel={c} accessibilityState={{ checked: draft[key] === c }} onPress={() => set({ [key]: draft[key] === c ? null : c })} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c, borderWidth: draft[key] === c ? 4 : 1, borderColor: draft[key] === c ? colors.ink : colors.line }} />)}
      </View>
      <Field label="Or a colour code" value={draft[key] ?? ''} placeholder="#FFB7C5" autoCapitalize="characters" maxLength={7} onChangeText={(v) => set({ [key]: v || null })} error={draft[key] && !/^#[0-9A-Fa-f]{6}$/.test(draft[key]) ? 'Use # and 6 letters or numbers' : undefined} />
    </View>
  );
  const valid = [draft.primary, draft.accent].every((c) => c === null || /^#[0-9A-Fa-f]{6}$/.test(c));
  const shown = valid ? preview : colors;
  const steps = (label: string, key: 'wallpaperOpacity' | 'cardOpacity', values: number[]) => (
    <View style={{ gap: space.sm }}><Txt kind="strong">{label}</Txt><Chips label={label}>{values.map((v) => <Chip key={v} label={`${Math.round(v * 100)}%`} selected={Math.abs(draft[key] - v) < 0.01} onPress={() => set({ [key]: v })} />)}</Chips></View>
  );
  return (
    <Screen top={false}>
      <View accessibilityLabel={t('Preview')} style={{ borderRadius: radius.lg, overflow: 'hidden', backgroundColor: shown.background, borderWidth: 1, borderColor: colors.line, padding: space.lg, gap: space.md }}>
        {paper && <Image source={{ uri: paper }} style={[StyleSheet.absoluteFill, { opacity: draft.wallpaperOpacity }]} resizeMode="cover" />}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Txt kind="heading" color={shown.ink}>Preview</Txt><Bear size={64} kind={draft.mascot} /></View>
        <View style={{ backgroundColor: shown.card + Math.round(draft.cardOpacity * 255).toString(16).padStart(2, '0'), borderRadius: radius.md, padding: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Heart size={34} filled /><View style={{ flex: 1 }}><Txt kind="strong" color={shown.ink}>Card text</Txt><Txt kind="small" color={shown.muted}>Smaller text</Txt></View>
          <View style={{ backgroundColor: shown.primary, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 9 }}><Text style={{ fontFamily: font.medium, color: shown.onPrimary }}>{t('Button')}</Text></View>
        </View>
      </View>
      <Card style={{ gap: space.xl }}>
        <View style={{ gap: space.sm }}><Txt kind="strong">Theme</Txt><Chips label="Theme">{Object.entries(PRESETS).map(([key, p]) => <Chip key={key} label={p.label} selected={draft.preset === key} onPress={() => set({ preset: key, primary: null, accent: null })} />)}</Chips></View>
        <View style={{ gap: space.sm }}><Txt kind="strong">Appearance</Txt><Chips label="Appearance">{(['system', 'light', 'dark'] as const).map((m) => <Chip key={m} label={{ system: 'Same as phone', light: 'Light', dark: 'Dark' }[m]} selected={draft.mode === m} onPress={() => set({ mode: m })} />)}</Chips></View>
        <View style={{ gap: space.sm }}><Txt kind="strong">Home layout</Txt><Chips label="Home layout">{(['wallet', 'piggy', 'overview'] as const).map((v) => <Chip key={v} label={{ wallet: '💳 Cards', piggy: '🐷 Cute jar', overview: '📊 Overview' }[v]} selected={draft.layout === v} onPress={() => set({ layout: v })} />)}</Chips></View>
        <View style={{ gap: space.sm }}><Txt kind="strong">Mascot</Txt><View accessibilityRole="radiogroup" accessibilityLabel={t('Mascot')} style={{ flexDirection: 'row', gap: space.sm }}>{(['bear', 'piggy', 'cat', 'bunny'] as const).map((m) => <Pressable key={m} accessibilityRole="radio" accessibilityLabel={t(`Mascot ${m}`)} accessibilityState={{ checked: draft.mascot === m }} onPress={() => set({ mascot: m })} style={{ padding: 4, borderRadius: radius.md, borderWidth: 3, borderColor: draft.mascot === m ? colors.accent : 'transparent' }}><Bear size={60} kind={m} /></Pressable>)}</View>
          {ownMascot && <Pressable accessibilityRole="radio" accessibilityLabel={t('Mascot my picture')} accessibilityState={{ checked: draft.mascot === 'mine' }} onPress={() => set({ mascot: 'mine' })} style={{ alignSelf: 'flex-start', padding: 4, borderRadius: radius.md, borderWidth: 3, borderColor: draft.mascot === 'mine' ? colors.accent : 'transparent' }}><Bear size={60} kind="mine" /></Pressable>}
          <Button look="soft" label={ownMascot ? 'Change my mascot picture' : 'Use my own picture'} onPress={() => void pickMascot()} />
          <Txt kind="small">The picture stays on this phone. It is never uploaded.</Txt>
        </View>
        <View style={{ gap: space.sm }}><Txt kind="strong">Language</Txt><Chips label="Language">{(['en', 'ms'] as const).map((l) => <Chip key={l} label={{ en: 'English', ms: 'Bahasa Melayu' }[l]} selected={draft.lang === l} onPress={() => set({ lang: l })} />)}</Chips></View>
        {swatches('Button colour', 'primary')}
        {swatches('Heart colour', 'accent')}
      </Card>
      <Card style={{ gap: space.lg }}>
        <Txt kind="heading">Wallpaper</Txt>
        <Txt kind="small">The picture stays on this phone. It is never uploaded.</Txt>
        <Button look="soft" label={paper ? 'Choose another picture' : 'Choose a picture'} onPress={() => void pick()} />
        {paper && <Button look="plain" label="Remove picture" onPress={() => { setPaper(null); setStatus({}); }} />}
        {steps('Picture strength', 'wallpaperOpacity', [0.15, 0.35, 0.6, 1])}
        {steps('Card strength', 'cardOpacity', [0.7, 0.8, 0.92, 1])}
      </Card>
      <Problem error={status.error} />
      {status.done && <Txt style={{ textAlign: 'center' }} color={colors.good} accessibilityLiveRegion="polite">Saved</Txt>}
      <Button label="Save theme" disabled={!valid} onPress={() => void save()} />
      <Button look="plain" label="Back to default" onPress={() => { set(DEFAULT_THEME); setPaper(null); }} />
    </Screen>
  );
}
