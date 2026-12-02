import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { categoryColor } from '@/components/ui/category-chip';
import { AppColors, AppTypography } from '@/constants/theme';
import { discussionCategories } from './filter-discussions';

type Option = { value: string; label: string };
type Props = { value: string; onChange: (category: string) => void; options?: Option[] };

// 탐색 화면 왼쪽의 세로 카테고리 목록. 누르면 오른쪽 목록이 그 카테고리 토론으로 바뀐다.
// 가로 스크롤에 숨기지 않아 카테고리가 늘어도 모두 보이고, 고른 항목은 배경과 굵기로 표시한다.
export function CategoryFilter({ value, onChange, options = discussionCategories.map((category) => ({ value: category, label: category })) }: Props) {
  return <View accessibilityLabel="주제" style={styles.rail}>
    {options.map((option) => {
      const selected = option.value === value;
      // '전체'를 뺀 주제는 홈·목록의 카테고리 칩과 같은 색을 쓴다.
      const color = option.label === '전체' ? null : categoryColor(option.label);
      return <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected }}
        accessibilityLabel={`${option.label}${selected ? ', 선택됨' : ''}`} onPress={() => onChange(option.value)}
        style={({ pressed }) => [styles.item, selected && styles.selected, selected && color && { backgroundColor: color.bg }, pressed && !selected && styles.pressed]}>
        <View style={styles.row}>
          {color && <View style={[styles.dot, { backgroundColor: color.fg }]} />}
          <Text style={[styles.label, selected && styles.selectedLabel, selected && color && { color: color.fg }]}>{option.label}</Text>
        </View>
      </Pressable>;
    })}
  </View>;
}

export const CATEGORY_RAIL_WIDTH = 96;

const styles = StyleSheet.create({
  rail: { width: CATEGORY_RAIL_WIDTH, gap: 2 },
  item: { minHeight: 44, justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 10, borderRadius: 12 },
  selected: { backgroundColor: AppColors.soft },
  pressed: { backgroundColor: AppColors.soft, opacity: 0.7 },
  label: { ...AppTypography.caption, fontSize: 14, lineHeight: 19, fontWeight: '500', color: AppColors.textSecondary },
  selectedLabel: { fontWeight: '700', color: AppColors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 2 },
});

// 휴대폰 탐색: 세로 목록 대신 가로로 넘기는 칩 띠(벨트). 목록이 화면 폭 전체를 쓰게 한다.
type BeltOption = { value: string; label: string; color?: { bg: string; fg: string } | null };
export function ChipBelt({ value, onChange, options, label }: { value: string; onChange: (value: string) => void; options: BeltOption[]; label: string }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={label} style={beltStyles.belt} contentContainerStyle={beltStyles.track}>
    {options.map((option) => {
      const selected = option.value === value;
      const color = option.color;
      return <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => onChange(option.value)}
        style={({ pressed }) => [beltStyles.chip, color ? { backgroundColor: selected ? color.fg : color.bg } : selected ? beltStyles.on : beltStyles.off, pressed && !selected && beltStyles.pressed]}>
        <Text style={[beltStyles.text, color ? { color: selected ? AppColors.onPrimary : color.fg } : selected ? beltStyles.textOn : beltStyles.textOff]}>{option.label}</Text>
      </Pressable>;
    })}
  </ScrollView>;
}

const beltStyles = StyleSheet.create({
  // 가로 ScrollView가 세로 공간을 다 차지하지 않게 높이를 내용에 맞춘다.
  belt: { flexGrow: 0, flexShrink: 0 },
  track: { gap: 8, alignItems: 'center', paddingRight: 8 },
  chip: { minHeight: 38, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center' },
  on: { backgroundColor: AppColors.primary },
  off: { backgroundColor: AppColors.soft },
  pressed: { opacity: 0.7 },
  text: { ...AppTypography.caption, fontSize: 14, fontWeight: '700' },
  textOn: { color: AppColors.onPrimary },
  textOff: { color: AppColors.textSecondary },
});
