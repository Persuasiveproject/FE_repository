import { useState, type PropsWithChildren, type ReactNode } from 'react';
import { useTablet, useWide } from '@/hooks/use-wide';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/components/screen-header';
import { AppColors, AppLayout, AppSpacing, AppTypography, PanelSurface, WideLayout } from '@/constants/theme';

// aside: 넓은 화면에서 본문 오른쪽에 놓을 패널들(휴대폰에서는 보이지 않음).
type Props = PropsWithChildren<{ title: string; back?: boolean; footer?: ReactNode; demo?: boolean; tab?: boolean; aside?: ReactNode; headerRight?: ReactNode; full?: boolean; bare?: boolean }>;
// bare: PC에서 제목 줄을 빼고(위쪽 메뉴가 있다) 버튼(footer)을 본문 위쪽에 둔다. 첫 화면에 내용을 더 담기 위해서다.
// full: 세로 태블릿에서 넓게(960) 쓰는 화면(토론 상세 등). 나머지는 600 폭으로 가운데에 둔다.
export function Page({ title, children, back = true, footer, demo = true, tab = false, aside, headerRight, full = false, bare = false }: Props) {
  const wide = useWide();
  const tablet = useTablet();
  // bare일 때 첫 자식(머리)은 버튼 위, 나머지는 버튼 아래에 둔다.
  const list = Array.isArray(children) ? children : [children];
  const childrenTop = list.slice(0, 1);
  const childrenRest = list.slice(1);
  const [viewport, setViewport] = useState(0);
  const [content, setContent] = useState(0);
  // 내용(붙인 버튼 포함)이 보이는 칸 안에 들어오면 버튼을 내용 아래에 붙인다.
  const inline = viewport > 0 && content > 0 && content <= viewport;
  // PC: 회색 바탕 위에 본문 패널과 오른쪽 보조 패널을 나란히 둔다.
  if (wide) return <SafeAreaView style={styles.safeWide} edges={['top', 'left', 'right']}>
    <ScrollView contentContainerStyle={styles.canvas} keyboardShouldPersistTaps="handled">
      <View style={[styles.wideInner, !aside && styles.wideSolo]}>
        {!bare && <ScreenHeader title={title} back={back} extra={headerRight} />}
        <View style={[styles.columns, bare && styles.columnsBare]}>
          <View style={[styles.mainPanel, !aside && styles.mainSolo]}>{bare ? <>{childrenTop}{footer}{childrenRest}</> : <>{children}{footer}</>}</View>
          {aside && <View style={[styles.aside, styles.sticky]}>{aside}</View>}
        </View>
      </View>
    </ScrollView>
  </SafeAreaView>;
  return <SafeAreaView style={styles.safe} edges={tab ? ['top', 'left', 'right'] : ['top', 'bottom', 'left', 'right']}>
    <KeyboardAvoidingView style={[styles.frame, tablet && { maxWidth: full ? 960 : 600 }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScreenHeader title={title} back={back} extra={headerRight} />
      <ScrollView onLayout={(e) => setViewport(e.nativeEvent.layout.height)} onContentSizeChange={(_w, h) => setContent(h)}
        contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {children}
        {/* 내용이 짧으면 버튼을 내용 바로 아래에 붙인다. 길어서 스크롤이 생기면 화면 아래에 고정한다. */}
        {footer && inline && <View style={styles.footerInline}>{footer}</View>}
      </ScrollView>
      {footer && !inline && <View style={styles.footer}>{footer}</View>}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: AppColors.surface },
  frame: { flex: 1, width: '100%', maxWidth: AppLayout.maxWidth, alignSelf: 'center', backgroundColor: AppColors.background },
  content: { padding: AppSpacing.xl, gap: AppSpacing.lg },
  footerInline: { gap: AppSpacing.sm, paddingTop: AppSpacing.sm },
  footer: { paddingHorizontal: AppSpacing.xl, paddingTop: AppSpacing.sm, paddingBottom: AppSpacing.md, gap: AppSpacing.sm, backgroundColor: AppColors.surface },
  demo: { ...AppTypography.caption, color: AppColors.textSecondary },
  safeWide: { flex: 1, backgroundColor: AppColors.canvas },
  canvas: { paddingHorizontal: 32, paddingBottom: 40, alignItems: 'center' },
  wideInner: { width: '100%', maxWidth: WideLayout.maxWidth, gap: 8 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: WideLayout.gap },
  mainPanel: { ...PanelSurface, flex: 1, minWidth: 0, gap: AppSpacing.lg },
  mainSolo: { maxWidth: WideLayout.mainMaxWidth },
  wideSolo: { maxWidth: WideLayout.mainMaxWidth },
  aside: { width: WideLayout.panelWidth, gap: WideLayout.gap },
  columnsBare: { paddingTop: 24 },
  // 웹: 본문을 내려 읽어도 오른쪽 패널은 화면에 붙어 있다.
  sticky: Platform.OS === 'web' ? ({ position: 'sticky', top: 16 } as object) : {},
});
