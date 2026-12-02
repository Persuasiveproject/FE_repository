import { useState } from 'react';
import { Modal, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { FormField } from '@/components/ui/form-field';
import { Icon } from '@/components/ui/icon';
import { AppColors, AppSpacing, AppSurfaces, AppTypography } from '@/constants/theme';

export const MAX_LINKS = 3;
export function linkError(value: string) {
  return /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(value.trim()) ? undefined : 'http:// 또는 https://로 시작하는 주소를 넣어 주세요.';
}

// 피그마 03-A·03-D: 출처 번호, 주소, 수정·삭제.
export function LinkRow({ index, url, note, onEdit, onDelete, disabled }: { index: number; url: string | null; note?: string; onEdit: () => void; onDelete: () => void; disabled?: boolean }) {
  return <View style={styles.row}>
    <Text style={styles.small}>출처 {index + 1}</Text>
    <Text numberOfLines={2} style={styles.url}>{url ?? note}</Text>
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" accessibilityLabel={`출처 ${index + 1} 수정`} disabled={disabled} hitSlop={8} onPress={onEdit}><Text style={styles.action}>수정</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`출처 ${index + 1} 삭제`} disabled={disabled} hitSlop={8} onPress={onDelete}><Text style={styles.action}>삭제</Text></Pressable>
    </View>
  </View>;
}

type EditorProps = { mode: 'add' | 'edit'; initial: string; busy?: boolean; error?: string | null;
  onSubmit: (url: string) => void; onDelete?: () => void; onClose: () => void };

// 피그마 03-B(추가)·03-C(수정). 잘못된 주소는 필드 아래 오류로 알리고 입력은 그대로 둔다.
export function LinkEditor({ mode, initial, busy, error, onSubmit, onDelete, onClose }: EditorProps) {
  const [value, setValue] = useState(initial);
  const [touched, setTouched] = useState(false);
  const invalid = linkError(value);
  return <Modal visible animationType="slide" onRequestClose={onClose}>
    <SafeAreaView style={styles.screen}>
      <View style={styles.nav}>
        <Pressable accessibilityRole="button" accessibilityLabel="뒤로" hitSlop={10} onPress={onClose}><Icon name="back" size={24} /></Pressable>
        <Text accessibilityRole="header" style={styles.navTitle}>{mode === 'add' ? '근거 링크 추가' : '근거 링크 수정'}</Text>
        <View style={styles.navSpace} />
      </View>
      <View style={styles.body}>
        <Text style={styles.title}>{mode === 'add' ? '생각의 근거를 연결해요' : '출처 수정하기'}</Text>
        <FormField label="링크 주소" value={value} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://"
          onChangeText={(text) => { setValue(text); setTouched(true); }} error={touched && value ? invalid : undefined} />
        {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
        {mode === 'edit' && onDelete && <View style={styles.deleteBlock}>
          <Text style={styles.label}>삭제하려면</Text>
          <AppButton label="이 링크 삭제" disabled={busy} onPress={onDelete} />
        </View>}
      </View>
      <View style={styles.footer}>
        <AppButton label={mode === 'add' ? '링크 추가하기' : '변경 내용 저장'} variant="primary" disabled={!!invalid} loading={busy} onPress={() => onSubmit(value.trim())} />
        <AppButton label="취소" disabled={busy} onPress={onClose} />
      </View>
    </SafeAreaView>
  </Modal>;
}

export function DeleteLinkConfirm({ busy, error, onConfirm, onClose }: { busy?: boolean; error?: string | null; onConfirm: () => void; onClose: () => void }) {
  return <Modal visible transparent animationType="fade" onRequestClose={onClose}>
    <Pressable accessibilityLabel="닫기" style={styles.backdrop} onPress={onClose}>
      <Pressable accessibilityViewIsModal style={styles.dialog} onPress={() => undefined}>
        <Text accessibilityRole="header" style={styles.dialogTitle}>이 링크를 삭제할까요?</Text>
        <Text style={styles.small}>의견 내용은 그대로 유지돼요.</Text>
        {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
        <AppButton label="삭제하기" variant="primary" loading={busy} onPress={onConfirm} />
        <AppButton label="계속 보관하기" disabled={busy} onPress={onClose} />
      </Pressable>
    </Pressable>
  </Modal>;
}

const styles = StyleSheet.create({
  row: { gap: 6, padding: AppSpacing.md, borderRadius: 16, backgroundColor: AppColors.soft },
  small: { ...AppTypography.caption, fontSize: 12, color: AppColors.textSecondary },
  url: { ...AppTypography.caption, color: AppColors.text },
  actions: { flexDirection: 'row', gap: AppSpacing.lg, paddingTop: 2 },
  action: { ...AppTypography.caption, fontSize: 12, color: AppColors.textSecondary },
  screen: { flex: 1, backgroundColor: AppColors.surface },
  nav: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: AppSpacing.lg },
  navTitle: { ...AppTypography.label, fontWeight: '700', color: AppColors.text },
  navSpace: { width: 24 },
  body: { flex: 1, padding: AppSpacing.lg, gap: AppSpacing.lg, width: '100%', maxWidth: 720, alignSelf: 'center' },
  title: { ...AppTypography.title, color: AppColors.text },
  label: { ...AppTypography.label, color: AppColors.text },
  deleteBlock: { gap: AppSpacing.md, marginTop: AppSpacing.xl },
  error: { ...AppTypography.caption, color: AppColors.danger },
  footer: { padding: AppSpacing.lg, gap: AppSpacing.sm, width: '100%', maxWidth: 720, alignSelf: 'center' },
  backdrop: { flex: 1, justifyContent: 'center', padding: AppSpacing.lg, backgroundColor: AppColors.scrim },
  dialog: { ...AppSurfaces.card, gap: AppSpacing.md, width: '100%', maxWidth: 400, alignSelf: 'center' },
  dialogTitle: { ...AppTypography.heading, color: AppColors.text },
});
