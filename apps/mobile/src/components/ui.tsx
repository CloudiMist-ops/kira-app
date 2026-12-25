import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps, type TextProps, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { friendlyError } from '@/lib/supabase';
import { useT } from '@/lib/i18n';
import { font, radius, space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';
import { Bear } from './art';

/** Page background with the optional wallpaper. */
export function Backdrop({ children }: { children: ReactNode }) {
  const { colors, wallpaper, settings } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {wallpaper && <Image source={{ uri: wallpaper }} style={[StyleSheet.absoluteFill, { opacity: settings.wallpaperOpacity }]} resizeMode="cover" accessibilityIgnoresInvertColors />}
      {children}
    </View>
  );
}

export function Screen({ children, onRefresh, refreshing = false, top = true }: { children: ReactNode; onRefresh?: () => void; refreshing?: boolean; top?: boolean }) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  return (
    <Backdrop>
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[styles.page, { paddingTop: (top ? insets.top : 0) + space.lg, paddingBottom: insets.bottom + 100 }]}
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} /> : undefined}>
        {children}
      </ScrollView>
    </Backdrop>
  );
}

type Kind = 'hero' | 'title' | 'heading' | 'body' | 'strong' | 'small';
const kinds = StyleSheet.create({
  hero: { fontFamily: font.display, fontSize: 40, lineHeight: 48 },
  title: { fontFamily: font.display, fontSize: 28, lineHeight: 34 },
  heading: { fontFamily: font.medium, fontSize: 19, lineHeight: 25 },
  body: { fontSize: 16, lineHeight: 23 },
  strong: { fontSize: 16, lineHeight: 23, fontWeight: '600' },
  small: { fontSize: 14, lineHeight: 20 },
});
/** `raw` is for words the person typed and for text that is already translated: it is shown exactly as it is. */
export function Txt({ kind = 'body', color, raw = false, style, children, ...rest }: TextProps & { kind?: Kind; color?: string; raw?: boolean }) {
  const { colors } = useTheme();
  const t = useT();
  const parts = Array.isArray(children) ? children : [children];
  const words = !raw && parts.every((c) => typeof c === 'string' || typeof c === 'number') ? t(parts.join('')) : children;
  return <Text maxFontSizeMultiplier={1.6} accessibilityRole={kind === 'title' || kind === 'heading' ? 'header' : undefined} {...rest} style={[kinds[kind], { color: color ?? (kind === 'small' ? colors.muted : colors.ink), fontVariant: ['tabular-nums'] }, style]}>{words}</Text>;
}

const alpha = (hex: string, a: number) => hex + Math.round(a * 255).toString(16).padStart(2, '0');

export function Card({ children, style, tint }: { children: ReactNode; style?: ViewStyle; tint?: string }) {
  const { colors, settings } = useTheme();
  return <View style={[styles.card, { backgroundColor: alpha(tint ?? colors.card, settings.cardOpacity) }, style]}>{children}</View>;
}

export function Button({ label, onPress, busy = false, disabled = false, look = 'fill' }: { label: string; onPress: () => void; busy?: boolean; disabled?: boolean; look?: 'fill' | 'soft' | 'plain' | 'danger' }) {
  const { colors } = useTheme();
  const background = { fill: colors.primary, soft: colors.soft, plain: 'transparent', danger: 'transparent' }[look];
  const text = { fill: colors.onPrimary, soft: colors.ink, plain: colors.accentText, danger: colors.danger }[look];
  const off = busy || disabled;
  const t = useT();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: off, busy }} disabled={off} onPress={onPress}
      style={({ pressed }) => [styles.button, { backgroundColor: background, opacity: off ? 0.55 : pressed ? 0.75 : 1 }]}>
      {busy ? <ActivityIndicator color={text} /> : <Text maxFontSizeMultiplier={1.4} style={{ fontFamily: font.medium, fontSize: 17, color: text }}>{t(label)}</Text>}
    </Pressable>
  );
}

export function Field({ label, error, hint, style, ...input }: TextInputProps & { label: string; error?: string; hint?: string }) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const t = useT();
  return (
    <View style={{ gap: 6 }}>
      <Txt kind="small" color={colors.ink} style={{ fontWeight: '600' }}>{label}</Txt>
      <TextInput accessibilityLabel={t(label)} placeholderTextColor={colors.muted} selectionColor={colors.accent} {...input} placeholder={input.placeholder && t(input.placeholder)}
        onFocus={() => setFocused(true)} onBlur={(e) => { setFocused(false); input.onBlur?.(e); }}
        style={[styles.input, { color: colors.ink, backgroundColor: colors.card, borderColor: error ? colors.danger : focused ? colors.accent : colors.line }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object), style]} />
      {error ? <Txt kind="small" color={colors.danger} accessibilityLiveRegion="polite">{error}</Txt> : hint ? <Txt kind="small">{hint}</Txt> : null}
    </View>
  );
}

export function Chip({ label, selected, onPress, role = 'radio', raw = false }: { label: string; selected: boolean; onPress: () => void; role?: 'radio' | 'button'; raw?: boolean }) {
  const { colors } = useTheme();
  const t = useT();
  return (
    <Pressable accessibilityRole={role} accessibilityState={role === 'radio' ? { checked: selected } : { selected }} onPress={onPress} hitSlop={2}
      style={[styles.chip, { backgroundColor: selected ? colors.primary : colors.card, borderColor: selected ? colors.accent : colors.line }]}>
      <Text maxFontSizeMultiplier={1.5} style={{ fontSize: 15, color: selected ? colors.onPrimary : colors.ink, fontWeight: selected ? '600' : '400' }}>{raw ? label : t(label)}</Text>
    </Pressable>
  );
}
export function Chips({ children, label }: { children: ReactNode; label: string }) {
  const t = useT();
  return <View accessibilityRole="radiogroup" accessibilityLabel={t(label)} style={styles.chips}>{children}</View>;
}

export function Bar({ percent, color, height = 10 }: { percent: number; color?: string; height?: number }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.min(100, percent) }} style={{ height, borderRadius: height, backgroundColor: colors.soft, overflow: 'hidden' }}>
      <View style={{ width: `${Math.min(100, Math.max(percent > 0 ? 3 : 0, percent))}%`, height, borderRadius: height, backgroundColor: color ?? colors.accent }} />
    </View>
  );
}

export function Loading() {
  const { colors } = useTheme();
  const t = useT();
  return <View style={{ padding: space.xxl }}><ActivityIndicator accessibilityLabel={t('Loading')} color={colors.accent} size="large" /></View>;
}
export function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <View style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.xl, paddingHorizontal: space.lg }}>
      <Bear size={112} asleep />
      <Txt kind="heading" style={{ textAlign: 'center' }}>{title}</Txt>
      <Txt kind="small" style={{ textAlign: 'center' }}>{body}</Txt>
      {action && <View style={{ alignSelf: 'stretch', marginTop: space.sm }}>{action}</View>}
    </View>
  );
}
export function Problem({ error, retry }: { error: unknown; retry?: () => void }) {
  const { colors } = useTheme();
  if (!error) return null;
  return (
    <Card tint={colors.soft} style={{ gap: space.sm }}>
      <Txt color={colors.danger} accessibilityLiveRegion="polite">{typeof error === 'string' ? error : friendlyError(error)}</Txt>
      {retry && <Button look="plain" label="Try again" onPress={retry} />}
    </Card>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: space.lg, gap: space.lg, width: '100%', maxWidth: 620, alignSelf: 'center' },
  card: { borderRadius: radius.lg, padding: space.lg, shadowColor: '#7A2E3E', shadowOpacity: 0.07, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
  button: { minHeight: 52, borderRadius: 26, paddingHorizontal: space.xl, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 50, borderRadius: radius.md, borderWidth: 1.5, paddingHorizontal: space.lg, paddingVertical: space.md, fontSize: 17 },
  chip: { minHeight: 42, borderRadius: 21, borderWidth: 1.5, paddingHorizontal: 14, justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
