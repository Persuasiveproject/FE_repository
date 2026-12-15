import { useEffect, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { AppColors, AppSpacing, AppTypography } from '@/constants/theme';

// 화면 가운데 확인 창. 짧게 나타난다(크기 변화·튕김 없음).
export function Dialog({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const reduce = useReducedMotion();
  const opacity = useSharedValue(0);
  useEffect(() => {
    if (!visible) return;
    opacity.set(reduce ? 1 : 0);
    if (!reduce) opacity.set(withTiming(1, { duration: 120 }));
  }, [visible, reduce, opacity]);
  const pop = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <View style={styles.backdrop}>
      <Pressable accessibilityLabel="닫기" style={StyleSheet.absoluteFill} onPress={onClose} />
      <Animated.View accessibilityViewIsModal style={[styles.dialog, pop]}>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        {children}
      </Animated.View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: AppSpacing.lg, backgroundColor: AppColors.scrim },
  dialog: { backgroundColor: AppColors.surface, borderRadius: 20, padding: AppSpacing.lg, gap: AppSpacing.sm, width: '100%', maxWidth: 380, alignSelf: 'center' },
  title: { ...AppTypography.heading, color: AppColors.text, paddingBottom: 4 },
});
