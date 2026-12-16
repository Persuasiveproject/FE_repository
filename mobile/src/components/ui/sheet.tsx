import { useEffect, useState, type ReactNode } from 'react';
import { Dimensions, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { Easing, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { Icon } from '@/components/ui/icon';
import { AppColors, AppSpacing, AppTypography } from '@/constants/theme';

// 튕기지 않고 짧게 올라온다.
const EASE = { duration: 200, easing: Easing.out(Easing.cubic) };

// 아래에서 올라오는 창. 모든 창은 같은 높이(화면의 55%)로 열린다. 내용이 짧으면 버튼은 내용 바로 아래에 붙는다.
// expandable이면 손잡이를 끌어올려 전체 화면으로 키울 수 있다.
// 끌어내리거나 바깥을 누르면 닫힌다.
export function Sheet({ visible, title, dialogLabel, onClose, children, expandable = false, footer }: {
  visible: boolean; title: string; dialogLabel?: string; onClose: () => void; children: ReactNode; expandable?: boolean; footer?: ReactNode;
}) {
  const screen = Dimensions.get('window').height;
  const full = screen * 0.9;
  const half = screen * 0.55;
  const reduce = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const height = useSharedValue(half);
  const offset = useSharedValue(screen);
  useEffect(() => {
    if (!visible) return;
    height.set(half); offset.set(reduce ? 0 : screen);
    if (!reduce) offset.set(withTiming(0, EASE));
  }, [visible, half, screen, reduce, height, offset]);
  const close = () => { setExpanded(false); onClose(); };
  const drag = Gesture.Pan()
    .onUpdate((event) => {
      if (event.translationY > 0 && height.value <= half + 1) offset.set(event.translationY);
      else if (expandable) height.set(Math.min(full, Math.max(half, (expanded ? full : half) - event.translationY)));
    })
    .onEnd((event) => {
      if (offset.value > 120 || event.velocityY > 900) { offset.set(withTiming(screen, { duration: 180 })); runOnJS(close)(); return; }
      offset.set(withTiming(0, EASE));
      if (!expandable) return;
      const up = height.value > (half + full) / 2 || event.velocityY < -700;
      height.set(withTiming(up ? full : half, EASE));
      runOnJS(setExpanded)(up);
    });
  const sized = useAnimatedStyle(() => ({ height: height.value, transform: [{ translateY: offset.value }] }));
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value }] }));
  return <Modal visible={visible} aria-label={dialogLabel} transparent animationType="fade" onRequestClose={close}>
    <GestureHandlerRootView style={styles.root}>
      <Pressable accessibilityRole={dialogLabel ? 'button' : undefined} accessibilityLabel="닫기" style={styles.backdrop} onPress={close} />
      <Animated.View accessibilityViewIsModal style={[styles.sheet, expandable ? sized : [{ minHeight: half, maxHeight: full }, slide]]}>
        <GestureDetector gesture={drag}>
          <View style={styles.grab}>
            <View style={styles.handle} />
            <View style={styles.head}>
              <Text accessibilityRole="header" style={styles.title}>{title}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="닫기" hitSlop={10} onPress={close}><Icon name="close" size={22} /></Pressable>
            </View>
          </View>
        </GestureDetector>
        <ScrollView style={expandable ? styles.flex : styles.shrink} contentContainerStyle={styles.body}>
          {children}
          {footer && <View style={styles.footerInline}>{footer}</View>}
        </ScrollView>
      </Animated.View>
    </GestureHandlerRootView>
  </Modal>;
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: AppColors.scrim },
  sheet: { backgroundColor: AppColors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, width: '100%', maxWidth: 560, alignSelf: 'center', overflow: 'hidden' },
  grab: { paddingTop: 8, paddingHorizontal: AppSpacing.xl },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: AppColors.border, marginBottom: 10 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: AppSpacing.md },
  title: { ...AppTypography.heading, color: AppColors.text },
  flex: { flex: 1 },
  shrink: { flexGrow: 0 },
  footerInline: { gap: AppSpacing.sm, paddingTop: AppSpacing.sm },
  body: { paddingHorizontal: AppSpacing.xl, paddingBottom: AppSpacing.xl, gap: AppSpacing.md },
  footer: { paddingHorizontal: AppSpacing.xl, paddingTop: AppSpacing.sm, paddingBottom: AppSpacing.xl, gap: AppSpacing.sm },
});
