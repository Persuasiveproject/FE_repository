import { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Page } from '@/components/page';
import { RequireSession } from '@/components/require-session';
import { ResourceContent } from '@/components/resource-content';
import { Caption } from '@/components/ui/content-blocks';
import { AppColors, AppSpacing, AppSurfaces, AppTypography, StanceColors } from '@/constants/theme';
import { STANCE_LABEL } from '@/features/core/rules';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { gateway } from '@/services/gateway';
import type { MyPost } from '@/types/core';

export default function MyPostsScreen() {
  const loader = useCallback(() => gateway.listMyPosts!(), []);
  const { resource, reload } = useFocusResource(loader);
  return <Page title="내가 쓴 글"><RequireSession>
    <ResourceContent resource={resource} reload={reload}>{(posts) => <>
      {!posts.length && <Caption>아직 쓴 글이 없어요. 토론에 참여해 첫 의견을 남겨 보세요.</Caption>}
      {posts.map((post) => <PostRow key={post.id} post={post} />)}
    </>}</ResourceContent>
  </RequireSession></Page>;
}

function PostRow({ post }: { post: MyPost }) {
  const tone = StanceColors[post.stance];
  const open = () => post.parentId
    ? router.navigate({ pathname: '/discussions/[id]/threads/[opinionId]', params: { id: post.debateId, opinionId: post.parentId } })
    : router.navigate({ pathname: '/discussions/[id]', params: { id: post.debateId } });
  return <Pressable accessibilityRole="button" accessibilityLabel={`${STANCE_LABEL[post.stance]} 의견, ${post.hidden ? '가려진 글' : post.content}`} onPress={open}
    style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
    <View style={styles.header}>
      <Text style={[styles.stance, { color: tone.text }]}>{STANCE_LABEL[post.stance]}{post.parentId ? ' · 답글' : ''}</Text>
      <Text style={styles.meta}>{new Date(post.createdAt).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })}</Text>
    </View>
    <Text numberOfLines={3} style={[styles.body, post.hidden && styles.hidden]}>{post.hidden ? '운영 정책에 따라 가려진 글이에요.' : post.content}</Text>
    <Text style={styles.meta}>공감 {post.upvotes} · 답글 {post.replyCount}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  row: { ...AppSurfaces.card, gap: AppSpacing.sm },
  pressed: { opacity: 0.7 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  stance: { ...AppTypography.caption, fontWeight: '700' },
  meta: { ...AppTypography.caption, color: AppColors.textSecondary },
  body: { ...AppTypography.body, color: AppColors.text },
  hidden: { color: AppColors.textSecondary },
});
