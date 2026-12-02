import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppColors, AppSpacing, AppTypography } from '@/constants/theme';
import { gateway } from '@/services/gateway';
import type { SimilarDebate } from '@/types/core';

// 질문을 다 적고 잠시 멈추면 비슷한 토론이 이미 있는지 알려 준다. 실패하면 조용히 숨긴다.
export function SimilarDebates({ title }: { title: string }) {
  const [found, setFound] = useState<{ query: string; items: SimilarDebate[] }>({ query: '', items: [] });
  const query = title.trim();
  useEffect(() => {
    if (!gateway.findSimilarDebates || query.length < 4) return;
    let live = true;
    const timer = setTimeout(() => {
      gateway.findSimilarDebates!(query).then((result) => { if (live) setFound({ query, items: result.slice(0, 3) }); })
        .catch(() => { if (live) setFound({ query, items: [] }); });
    }, 600);
    return () => { live = false; clearTimeout(timer); };
  }, [query]);
  const items = found.query === query && query.length >= 4 ? found.items : [];
  if (!items.length) return null;
  return <View accessibilityLiveRegion="polite" style={styles.box}>
    <Text style={styles.title}>비슷한 토론이 이미 있어요</Text>
    {items.map((item) => <Pressable key={item.id} accessibilityRole="link" accessibilityLabel={`${item.title}, 손님 ${item.participants}명, ${item.status === 'OPEN' ? '영업 중' : '문 닫음'}`}
      onPress={() => router.navigate({ pathname: '/discussions/[id]', params: { id: item.id } })} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <Text numberOfLines={1} style={styles.name}>{item.title}</Text>
      <Text style={styles.meta}>{item.status === 'OPEN' ? '영업 중' : '문 닫음'} · {item.participants}명</Text>
    </Pressable>)}
  </View>;
}

const styles = StyleSheet.create({
  box: { gap: AppSpacing.sm, padding: AppSpacing.md, borderRadius: 16, backgroundColor: AppColors.soft },
  title: { ...AppTypography.label, fontWeight: '700', color: AppColors.text },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: AppSpacing.md, minHeight: 40 },
  pressed: { opacity: 0.6 },
  name: { ...AppTypography.body, color: AppColors.text, flex: 1, textDecorationLine: 'underline' },
  meta: { ...AppTypography.caption, color: AppColors.textSecondary },
});
