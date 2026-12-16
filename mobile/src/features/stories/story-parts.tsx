import { router } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { PressScale } from '@/components/ui/press-scale';
import { AppColors, AppSpacing, AppTypography } from '@/constants/theme';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { dataSource } from '@/services/gateway';
import { getStories, getStory, type StoryCard } from '@/services/stories';

export const storyDate = (iso: string) => new Date(iso).toLocaleDateString('ko-KR');

export function openStory(debateId: string) {
  router.navigate({ pathname: '/stories/[id]', params: { id: debateId } });
}

export function StoryRow({ story, first = false }: { story: StoryCard; first?: boolean }) {
  return <PressScale accessibilityRole="link" onPress={() => openStory(story.debateId)} style={[styles.row, !first && styles.rowLine]}>
    <Text style={styles.meta}>{story.category} · {storyDate(story.publishedAt)}</Text>
    <Text numberOfLines={2} style={styles.title}>{story.title}</Text>
    <Text numberOfLines={2} style={styles.preview}>{story.preview}</Text>
  </PressScale>;
}

// 홈: 최근 발행한 이야기 3개. 없거나 불러오지 못하면 칸째 숨긴다.
export function HomeStories({ divider, limit = 3, style }: { divider?: React.ReactNode; limit?: number; style?: StyleProp<ViewStyle> }) {
  const loader = useCallback(async () => dataSource === 'api' ? (await getStories(1)).stories : [], []);
  const { resource } = useFocusResource(loader);
  if (resource.status !== 'success' || !resource.data.length) return null;
  return <View style={style}>
    {divider}
    <View style={styles.head}>
      <Text accessibilityRole="header" style={styles.heading}>토론 이야기</Text>
      <PressScale accessibilityRole="link" onPress={() => router.navigate('/stories')} hitSlop={6}><Text style={styles.all}>전체보기</Text></PressScale>
    </View>
    {resource.data.slice(0, limit).map((story, i) => <StoryRow key={story.debateId} story={story} first={i === 0} />)}
  </View>;
}

// 결과 화면: 이 토론의 이야기가 발행돼 있으면 바로가기를 보인다.
export function StoryLink({ debateId }: { debateId: string }) {
  const loader = useCallback(async () => dataSource === 'api' ? getStory(debateId).catch(() => null) : null, [debateId]);
  const { resource } = useFocusResource(loader);
  if (resource.status !== 'success' || !resource.data) return null;
  const story = resource.data;
  return <PressScale accessibilityRole="link" onPress={() => openStory(debateId)} style={styles.link}>
    <Text style={styles.meta}>토론 이야기</Text>
    <Text numberOfLines={2} style={styles.title}>{story.title}</Text>
  </PressScale>;
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: AppSpacing.sm },
  heading: { ...AppTypography.heading, color: AppColors.text },
  all: { ...AppTypography.caption, color: AppColors.textSecondary },
  row: { paddingVertical: AppSpacing.md, gap: 4 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: AppColors.border },
  meta: { ...AppTypography.caption, color: AppColors.textSecondary },
  title: { ...AppTypography.rowTitle, color: AppColors.text },
  preview: { ...AppTypography.body, color: AppColors.textSecondary },
  link: { padding: AppSpacing.lg, borderRadius: 18, backgroundColor: AppColors.soft, gap: 4 },
});
