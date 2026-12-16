import { tabState } from '@/components/ui/choice-state';
import { useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, withTiming } from 'react-native-reanimated';
import { AppColors, AppControl, AppTypography } from '@/constants/theme';

type Option<T extends string> = { value: T; label: string; count?: number };

// 같은 너비로 나뉜 탭. 고른 칸의 흰 바탕이 짧게(0.16초) 옆 칸으로 옮겨 간다. 튕김 없음.
export function Segmented<T extends string>({ options, value, onChange }: { options: Option<T>[]; value: T; onChange: (value: T) => void }) {
  const [width, setWidth] = useState(0);
  const reduce = useReducedMotion();
  const index = Math.max(0, options.findIndex((option) => option.value === value));
  const cell = width ? (width - 8) / options.length : 0;
  const thumb = useAnimatedStyle(() => ({
    width: cell,
    transform: [{ translateX: reduce ? index * cell : withTiming(index * cell, { duration: 160, easing: Easing.out(Easing.quad) }) }],
  }), [cell, index, reduce]);
  return <View accessibilityRole="tablist" style={styles.track} onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}>
    {cell > 0 && <Animated.View style={[styles.thumb, thumb]} />}
    {options.map((option) => { const on = option.value === value;
      return <Pressable key={option.value} accessibilityRole="tab" {...tabState(on)} onPress={() => onChange(option.value)} style={styles.cell}>
        <Text numberOfLines={1} style={[styles.label, on && styles.labelOn]}>{option.label}{option.count ? ` ${option.count}` : ''}</Text>
      </Pressable>; })}
  </View>;
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', padding: 4, borderRadius: AppControl.radius, backgroundColor: AppColors.soft, minHeight: AppControl.height },
  thumb: { position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: AppControl.radius - 4, backgroundColor: AppColors.surface,
    boxShadow: '0 1px 3px rgba(22, 24, 28, 0.12)' },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  label: { ...AppTypography.label, fontSize: 14, color: AppColors.textSecondary },
  labelOn: { color: AppColors.text, fontWeight: '800' },
});
