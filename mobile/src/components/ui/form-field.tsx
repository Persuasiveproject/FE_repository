import { useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { AppColors, AppControl, AppSpacing, AppTypography } from '@/constants/theme';

// 입력칸: 연한 면 + 둥글기 14. 글자 수는 칸 안 오른쪽 아래에 넣어 칸 하나가 한 덩어리로 보이게 한다.
// 쓰는 중에는 테두리가 진해진다.
type Props = TextInputProps & { label: string; error?: string; counter?: boolean };
export function FormField({ label, error, counter, multiline, style, onFocus, onBlur, ...props }: Props) {
  const [focused, setFocused] = useState(false);
  const count = counter && props.maxLength ? `${props.value?.length ?? 0} / ${props.maxLength.toLocaleString()}` : null;
  return <View style={styles.field}>
    {!!label && <Text style={styles.label}>{label}</Text>}
    <View style={[styles.box, multiline ? styles.boxMulti : styles.boxLine, focused && styles.focused, !!error && styles.boxError]}>
      <TextInput {...props} accessibilityLabel={props.accessibilityLabel || label} multiline={multiline}
        onFocus={(event) => { setFocused(true); onFocus?.(event); }} onBlur={(event) => { setFocused(false); onBlur?.(event); }}
        placeholderTextColor={AppColors.textFaint} style={[styles.input, multiline && styles.multiline, style]} />
      {count && <Text numberOfLines={1} style={[styles.counter, multiline && styles.counterMulti]}>{count}</Text>}
    </View>
    {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
  </View>;
}
const styles = StyleSheet.create({
  field: { gap: AppSpacing.sm },
  label: { ...AppTypography.label, fontSize: 14, fontWeight: '700', color: AppColors.text },
  box: { borderRadius: AppControl.radius, backgroundColor: AppColors.soft, borderWidth: 1.5, borderColor: AppColors.soft },
  boxLine: { flexDirection: 'row', alignItems: 'center', minHeight: AppControl.height },
  boxMulti: { paddingBottom: 8 },
  focused: { borderColor: AppColors.text, backgroundColor: AppColors.surface },
  boxError: { borderColor: AppColors.danger },
  // 웹 브라우저의 기본 포커스 테두리는 끈다(칸 테두리가 대신 진해진다).
  input: { ...AppTypography.body, color: AppColors.text, flex: 1, minWidth: 0, minHeight: AppControl.height - 3, paddingHorizontal: AppSpacing.lg, paddingVertical: AppSpacing.md, outlineWidth: 0, outlineStyle: 'none' } as object,
  multiline: { flex: 0, minHeight: 140, textAlignVertical: 'top', lineHeight: 25 },
  counter: { ...AppTypography.caption, fontSize: 12, color: AppColors.textFaint, paddingRight: AppSpacing.lg, paddingLeft: 4, flexShrink: 0, fontVariant: ['tabular-nums'] },
  counterMulti: { textAlign: 'right' },
  error: { ...AppTypography.caption, color: AppColors.danger },
});
