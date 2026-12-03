import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/components/ui/icon';
import { AppColors, AppLayout, AppSpacing, AppTypography } from '@/constants/theme';
import { useWide } from '@/hooks/use-wide';

type Props = { title: string; back?: boolean; brand?: boolean; right?: ReactNode; extra?: ReactNode };

// 헤더: 홈은 오른쪽 버튼만, 하위 화면은 뒤로 가기 + 가운데 제목.
export function ScreenHeader({ title, back = false, brand = false, right, extra }: Props) {
  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }
  // 깊이 들어간 화면에서도 한 번에 홈으로 돌아간다. 스택을 홈까지 정리해 뒤로 가기가 꼬이지 않게 한다.
  function goHome() {
    if (router.canDismiss()) router.dismissTo('/');
    else router.replace('/');
  }
  const wide = useWide();
  return (
    <View style={[styles.header, wide && styles.headerWide]}>
      {back && <Pressable accessibilityRole="button" accessibilityLabel="뒤로 가기" onPress={goBack} hitSlop={8} style={styles.side}>
        <Text style={styles.backText}>‹</Text>
      </Pressable>}
      {back && !!extra && <View style={styles.side} />}
      {brand ? <View style={styles.brandRow} accessibilityRole="header" accessibilityLabel={title}>
        <Image source={require('@/assets/images/brand-mark.png')} style={styles.brandMark} accessibilityIgnoresInvertColors />
        <Text style={styles.brandName}>{title}</Text>
      </View> : <Text accessibilityRole="header" numberOfLines={1} style={[styles.title, back && styles.centered]}>{title}</Text>}
      {extra}
      {right ?? (back ? <Pressable accessibilityRole="button" accessibilityLabel="홈으로" onPress={goHome} hitSlop={8} style={styles.side}>
        <Icon name="home" size={22} color={AppColors.text} />
      </Pressable> : null)}
    </View>
  );
}
const styles = StyleSheet.create({
  // 머리와 본문 바탕을 같은 색으로 둬서 가운데 상자처럼 보이지 않게 한다.
  header: { backgroundColor: AppColors.background, paddingHorizontal: AppSpacing.lg, minHeight: 52,
    flexDirection: 'row', alignItems: 'center', gap: AppSpacing.sm },
  title: { ...AppTypography.display, color: AppColors.text, flex: 1, paddingHorizontal: AppSpacing.xs },
  centered: { ...AppTypography.label, fontSize: 17, fontWeight: '700', textAlign: 'center' },
  brandRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: AppSpacing.xs },
  brandMark: { width: 30, height: 30, borderRadius: 8 },
  brandName: { ...AppTypography.logo, fontSize: 21, lineHeight: 28, color: AppColors.text },
  // 넓은 화면에서는 회색 바탕 위에 바로 놓는다.
  headerWide: { backgroundColor: 'transparent', paddingHorizontal: 0, minHeight: 64 },
  side: { minWidth: AppLayout.touchTarget, minHeight: AppLayout.touchTarget, alignItems: 'center', justifyContent: 'center' },
  backText: { color: AppColors.text, fontSize: 32, lineHeight: 34 },
});
