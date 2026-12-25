import { formatMYR, type Sen } from '@olw/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { KINDS, type CardKind, type MoneyCard } from '@/data/cards';
import { usePicture } from '@/lib/pictures';
import { useNameOf, useT } from '@/lib/i18n';
import { font, radius, space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';
import { Bear } from './art';
import { Txt } from './ui';

const HIDDEN = 'RM •••••';
export const money = (sen: Sen, hidden: boolean) => (hidden ? HIDDEN : formatMYR(sen));

/** Default card art: the app's own bear and a scatter of strawberries. */
function Berries() {
  const at: [number, number, number][] = [[196, 26, 1], [250, 70, 0.7], [170, 108, 0.55], [292, 22, 0.8], [146, 40, 0.45]];
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice">
      <Circle cx={262} cy={132} r={78} fill="#fff" opacity={0.1} />
      {at.map(([x, y, s]) => (
        <G key={x} transform={`translate(${x} ${y}) scale(${s})`} opacity={0.55}>
          <Path d="M0 18C-10 12-11 3-9-1-6-6 6-6 9-1c2 4 1 13-9 19z" fill="#FF9DAE" /><Path d="M0-3l-8-2 4-2-1-4 5 3 5-3-1 4 4 2z" fill="#BFE3B4" />
        </G>
      ))}
    </Svg>
  );
}

export function CardFace({ id, name, kind, color, balance, moneyIn, moneyOut, hidden, picture }: { id: string; name: string; kind: CardKind; color: string; balance: Sen; moneyIn: Sen; moneyOut: Sen; hidden: boolean; picture?: string | null }) {
  const nameOf = useNameOf(); const label = nameOf(name);
  const stored = usePicture(id);
  const uri = picture === undefined ? stored : picture;
  const white = '#FFFFFF';
  const line = (label: string, value: Sen) => <View style={{ flex: 1 }}><Txt kind="small" color={white} style={styles.shadow}>{label}</Txt><Txt kind="strong" color={white} style={styles.shadow}>{money(value, hidden)}</Txt></View>;
  return (
    <View style={[styles.face, { backgroundColor: color }]}>
      {uri
        ? <><Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors /><View style={[StyleSheet.absoluteFill, { backgroundColor: '#00000066' }]} /></>
        : <><Berries /><View style={{ position: 'absolute', right: 8, top: 8 }}><Bear size={84} /></View></>}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={styles.badge}><Text maxFontSizeMultiplier={1} style={{ fontFamily: font.display, color, fontSize: 15 }}>{label.slice(0, 3).toUpperCase()}</Text></View>
        <View style={{ flex: 1 }}><Txt raw kind="heading" color={white} numberOfLines={1} style={styles.shadow}>{label}</Txt><Txt kind="small" color={white} style={styles.shadow}>{KINDS[kind] ?? 'Card'}</Txt></View>
      </View>
      <View><Txt kind="small" color={white} style={styles.shadow}>Balance</Txt><Txt kind="hero" color={white} numberOfLines={1} adjustsFontSizeToFit style={styles.shadow}>{money(balance, hidden)}</Txt></View>
      <View style={{ flexDirection: 'row', gap: space.lg }}>{line('In this month', moneyIn)}{line('Out this month', moneyOut)}</View>
    </View>
  );
}

export function CardCarousel({ cards, hidden }: { cards: MoneyCard[]; hidden: boolean }) {
  const { colors } = useTheme();
  const t = useT(); const nameOf = useNameOf();
  const screen = useWindowDimensions().width;
  const width = Math.min(screen, 620) - space.lg * 2 - 28;
  const [index, setIndex] = useState(0);
  const add = () => router.push('/card');
  return (
    <View style={{ gap: space.sm }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={width + space.md} decelerationRate="fast" contentContainerStyle={{ gap: space.md }} scrollEventThrottle={32}
        onScroll={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / (width + space.md)))}>
        {cards.map((c) => (
          <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={t('Card {}, balance {}. Change it', nameOf(c.name), money(c.balance, hidden))} onPress={() => router.push({ pathname: '/card', params: { id: c.id } })} style={{ width }}>
            <CardFace {...c} moneyIn={c.in} moneyOut={c.out} hidden={hidden} />
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" accessibilityLabel={t('Add card')} onPress={add} style={[styles.face, styles.add, { width, borderColor: colors.accent, backgroundColor: colors.card }]}>
          <Text style={{ fontSize: 40, color: colors.accentText }} maxFontSizeMultiplier={1}>＋</Text>
          <Txt kind="heading">Add card</Txt>
          <Txt kind="small" style={{ textAlign: 'center' }}>CIMB, Bank Rakyat, TnG eWallet, or your own</Txt>
        </Pressable>
      </ScrollView>
      {cards.length > 0 && (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }} accessibilityElementsHidden>
          {[...cards, null].map((c, i) => <View key={c?.id ?? 'add'} style={{ width: i === index ? 20 : 7, height: 7, borderRadius: 4, backgroundColor: i === index ? colors.accent : colors.line }} />)}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  face: { height: 196, borderRadius: radius.lg, padding: space.lg, justifyContent: 'space-between', overflow: 'hidden' },
  add: { borderWidth: 2, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 4 },
  badge: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  shadow: { textShadowColor: '#00000080', textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } },
});
