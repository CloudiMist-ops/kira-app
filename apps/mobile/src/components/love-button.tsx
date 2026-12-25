import { dateStr } from '@olw/core';
import * as Haptics from 'expo-haptics';
import { Platform, Pressable } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useCheckin, type Streak } from '@/data/queries';
import { useT } from '@/lib/i18n';
import { Heart } from './art';

export function LoveButton({ streak, size }: { streak: Streak; size: number }) {
  const done = streak.last_checkin === dateStr(new Date());
  const checkin = useCheckin();
  const t = useT();
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const tap = () => {
    scale.value = withSequence(withTiming(0.86, { duration: 90 }), withSpring(1, { damping: 7, stiffness: 180 }));
    if (Platform.OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
    if (!done && !checkin.isPending) checkin.mutate();
  };
  return (
    <Pressable onPress={tap} accessibilityRole="button" accessibilityLabel={t(done ? "Today's heart is sent" : "Send today's heart")} accessibilityState={{ busy: checkin.isPending }}>
      <Animated.View style={style}><Heart size={size} filled={done || checkin.isPending} /></Animated.View>
    </Pressable>
  );
}
