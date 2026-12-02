import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { AppColors, AppSpacing, AppTypography } from '@/constants/theme';
import { AppButton } from '@/components/ui/app-button';

type Props = { kind: 'loading' | 'error' | 'empty'; message?: string; onRetry?: () => void };
export function ResourceState({ kind, message, onRetry }: Props) {
  if (kind === 'loading') return <LoadingBlocks />;
  const text = message ?? { loading: '', error: '토론을 불러오지 못했어요', empty: '해당하는 토론이 없습니다.' }[kind];
  return <View style={styles.container} accessibilityLiveRegion="polite">
    <Text style={styles.text}>{text}</Text>
    {kind === 'error' && onRetry && <AppButton label="다시 시도" onPress={onRetry} />}
  </View>;
}

// 불러오는 동안: 내용이 들어올 자리에 회색 칸을 두고 천천히 숨 쉬듯 밝아졌다 어두워진다. '동작 줄이기'면 멈춰 둔다.
function LoadingBlocks() {
  const reduce = useReducedMotion();
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (!reduce) pulse.set(withRepeat(withTiming(0.45, { duration: 800, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [reduce, pulse]);
  const style = useAnimatedStyle(() => ({ opacity: pulse.value }));
  return <Animated.View accessible accessibilityLabel="불러오는 중" accessibilityLiveRegion="polite" style={[styles.blocks, style]}>
    <View style={[styles.bar, { width: '40%' }]} />
    <View style={[styles.bar, styles.title]} />
    <View style={[styles.bar, { width: '85%' }]} />
    <View style={styles.card} />
    <View style={[styles.bar, { width: '60%' }]} />
    <View style={styles.card} />
  </Animated.View>;
}

const styles = StyleSheet.create({
  container: { paddingVertical: AppSpacing.xl, gap: AppSpacing.lg },
  text: { ...AppTypography.body, color: AppColors.textSecondary, textAlign: 'center' },
  blocks: { gap: AppSpacing.md, paddingVertical: AppSpacing.sm },
  bar: { height: 14, borderRadius: 7, backgroundColor: AppColors.soft },
  title: { height: 24, width: '75%', borderRadius: 8 },
  card: { height: 96, borderRadius: 18, backgroundColor: AppColors.soft },
});
