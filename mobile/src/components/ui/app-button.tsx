import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { PressScale } from '@/components/ui/press-scale';
import { AppColors, AppControl, AppTypography } from '@/constants/theme';

type Props = { label: string; onPress: () => void; disabled?: boolean; selected?: boolean; loading?: boolean; variant?: 'primary' | 'secondary' | 'danger'; flex?: boolean };
export function AppButton({ label, onPress, disabled = false, selected = false, loading = false, variant = 'secondary', flex = false }: Props) {
  const filled = selected || variant === 'primary';
  return (
    <PressScale accessibilityRole="button" accessibilityState={{ disabled: disabled || loading, selected, busy: loading }}
      disabled={disabled || loading} onPress={onPress}
      style={[styles.button, flex && styles.flex, filled && styles.selected, variant === 'danger' && styles.danger, (disabled || loading) && styles.dim]}>
      {loading && <ActivityIndicator size="small" color={filled ? AppColors.surface : AppColors.primary} />}
      <Text style={[styles.label, filled && styles.selectedLabel, variant === 'danger' && styles.dangerLabel]}>{label}</Text>
    </PressScale>
  );
}
const styles = StyleSheet.create({
  button: { minHeight: AppControl.height, borderRadius: AppControl.radius, paddingHorizontal: 20, backgroundColor: AppColors.soft,
    flexDirection: 'row', gap: 8, justifyContent: 'center', alignItems: 'center' },
  flex: { flex: 1 },
  selected: { backgroundColor: AppColors.primary },
  danger: { backgroundColor: AppColors.dangerSoft },
  label: { ...AppTypography.label, fontWeight: '700', color: AppColors.text, textAlign: 'center' },
  selectedLabel: { color: AppColors.surface },
  dangerLabel: { color: AppColors.danger },
  dim: { opacity: 0.45 },
});
