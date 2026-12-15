import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CategoryChip } from '@/components/ui/category-chip';
import { PressScale } from '@/components/ui/press-scale';
import { AppColors, AppSpacing, AppTypography } from '@/constants/theme';
import { timeLeft } from '@/features/core/rules';
import type { Discussion } from '@/types/discussion';

// 두 열 격자에 놓는 토론 카드(세로 태블릿·PC). 주제·종류·남은 시간 → 제목 두 줄 → 손님·의견·오늘 +N.
export function DebateTile({ discussion }: { discussion: Discussion }) {
  const closed = discussion.status === 'CLOSED';
  return <PressScale accessibilityRole="button" accessibilityLabel={discussion.title}
    onPress={() => router.navigate({ pathname: '/discussions/[id]', params: { id: String(discussion.id) } })} style={styles.tile}>
    <View style={styles.meta}>
      <CategoryChip name={discussion.category} />
      <Text numberOfLines={1} style={styles.metaText}>{discussion.kind}{closed ? ' · 종료' : discussion.endsAt ? ` · ${timeLeft(discussion.endsAt)}` : ''}</Text>
    </View>
    <Text numberOfLines={2} style={styles.title}>{discussion.title}</Text>
    <View style={styles.stats}>
      <Text style={styles.stat}>손님 <Text style={styles.statNum}>{discussion.participants}</Text></Text>
      {discussion.opinionCount !== undefined && <Text style={styles.stat}>의견 <Text style={styles.statNum}>{discussion.opinionCount}</Text></Text>}
      {!!discussion.todayJoins && <Text style={styles.today}>오늘 +{discussion.todayJoins}</Text>}
    </View>
  </PressScale>;
}

// 항목을 두 열로 놓는다. 마지막 줄이 하나면 오른쪽은 빈칸.
export function TwoColumns<T>({ items, render, keyOf }: { items: T[]; render: (item: T) => ReactNode; keyOf: (item: T) => string }) {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2));
  return <View style={styles.grid}>
    {rows.map((row) => <View key={keyOf(row[0])} style={styles.row}>
      {row.map((item) => <View key={keyOf(item)} style={styles.cell}>{render(item)}</View>)}
      {row.length === 1 && <View style={styles.cell} />}
    </View>)}
  </View>;
}

const styles = StyleSheet.create({
  tile: { flex: 1, gap: 8, padding: AppSpacing.lg, borderRadius: 18, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface, minHeight: 148 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { ...AppTypography.caption, color: AppColors.textSecondary, flexShrink: 1 },
  title: { ...AppTypography.rowTitle, color: AppColors.text, flex: 1 },
  stats: { flexDirection: 'row', alignItems: 'center', gap: AppSpacing.md },
  stat: { ...AppTypography.caption, color: AppColors.textSecondary },
  statNum: { fontWeight: '800', color: AppColors.text },
  today: { ...AppTypography.caption, fontSize: 12, fontWeight: '800', color: AppColors.text, backgroundColor: AppColors.accentSoft, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden', marginLeft: 'auto' },
  grid: { gap: AppSpacing.md },
  row: { flexDirection: 'row', gap: AppSpacing.md },
  cell: { flex: 1, minWidth: 0 },
});
