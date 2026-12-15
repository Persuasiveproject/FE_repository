import { checkedState } from '@/components/ui/choice-state';
import { StyleSheet, Text, View } from 'react-native';
import { PressScale } from '@/components/ui/press-scale';
import { AppColors, AppControl, AppTypography } from '@/constants/theme';

// 주제 고르기: 3열 격자, 모든 칸이 같은 크기. 고른 칸만 기본색으로 채운다.
export function ChipGrid({ items, selected, onToggle, isDisabled, columns = 3 }: {
  items: string[]; selected: string[]; onToggle: (item: string) => void; isDisabled?: (item: string) => boolean; columns?: number;
}) {
  const rows: string[][] = [];
  for (let i = 0; i < items.length; i += columns) rows.push(items.slice(i, i + columns));
  return <View style={styles.grid}>
    {rows.map((row, r) => <View key={r} style={styles.row}>
      {row.map((item) => { const on = selected.includes(item); const off = !on && !!isDisabled?.(item);
        return <PressScale key={item} accessibilityRole="checkbox" {...checkedState(on, off)} disabled={off}
          onPress={() => onToggle(item)} style={[styles.cell, on && styles.cellOn, off && styles.off]}>
          <Text numberOfLines={1} style={[styles.text, on && styles.textOn]}>{item}</Text>
        </PressScale>; })}
      {Array.from({ length: columns - row.length }, (_, i) => <View key={`pad${i}`} style={styles.pad} />)}
    </View>)}
  </View>;
}

const styles = StyleSheet.create({
  grid: { gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  cell: { flex: 1, minHeight: AppControl.chipHeight, borderRadius: AppControl.radius, backgroundColor: AppColors.soft, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  cellOn: { backgroundColor: AppColors.primary },
  pad: { flex: 1 },
  off: { opacity: 0.4 },
  text: { ...AppTypography.label, fontSize: 14, color: AppColors.textSecondary },
  textOn: { color: AppColors.onPrimary, fontWeight: '800' },
});
