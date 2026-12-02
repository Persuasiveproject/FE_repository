import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Page } from '@/components/page';
import { RequireSession } from '@/components/require-session';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { Icon } from '@/components/ui/icon';
import { displayName } from '@/components/ui/stance';
import { AppColors, AppSpacing, AppSurfaces, AppTypography } from '@/constants/theme';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { gateway } from '@/services/gateway';
import { getPublicDetail } from '@/services/public-debate-api';
import type { MyPost } from '@/types/core';

type DebateInfo = { title: string; category: string; open: boolean };
type Loaded = { posts: MyPost[]; debates: Record<string, DebateInfo> };

// 서버 글 목록에는 토론 제목이 없다. 목록에 나온 토론만 한 번씩 읽어 제목·주제·진행 상태를 붙인다.
async function withDebates(posts: MyPost[]): Promise<Loaded> {
  const ids = [...new Set(posts.map((post) => post.debateId))].slice(0, 20);
  const pairs = await Promise.all(ids.map(async (id) => {
    try { const debate = await getPublicDetail(id); return [id, { title: debate.title, category: debate.category.name, open: debate.status === 'OPEN' }] as const; }
    catch { return null; }
  }));
  return { posts, debates: Object.fromEntries(pairs.filter((pair) => pair !== null)) };
}

export default function MyPostsScreen({ saved = false }: { saved?: boolean }) {
  const loader = useCallback(async () => withDebates(await (saved ? gateway.listBookmarks!() : gateway.listMyPosts!())), [saved]);
  const { resource, reload } = useFocusResource(loader);
  const empty = resource.status === 'success' && resource.data.posts.length === 0;
  const footer = saved && empty ? <AppButton label="토론 둘러보기" variant="primary" onPress={() => router.navigate('/discussions')} /> : undefined;
  return <Page title={saved ? '저장한 의견' : '내가 쓴 글'} footer={footer}><RequireSession>
    <ResourceContent resource={resource} reload={reload}>{(data) => <PostList data={data} saved={saved} />}</ResourceContent>
  </RequireSession></Page>;
}

function PostList({ data, saved }: { data: Loaded; saved: boolean }) {
  const [removed, setRemoved] = useState<string[]>([]);
  const posts = data.posts.filter((post) => !removed.includes(post.id));
  if (!posts.length) return <View style={styles.empty}>
    <Icon name={saved ? 'bookmark' : 'chat'} size={40} color={AppColors.text} strokeWidth={1.6} />
    <Text style={styles.emptyText}>{saved ? '아직 저장한 의견이 없어요' : '아직 쓴 글이 없어요'}</Text>
  </View>;
  return <>
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={styles.title}>{saved ? '다시 읽고 싶은 생각' : '내가 남긴 생각'}</Text>
      <Text style={styles.count}>{posts.length}개</Text>
    </View>
    {posts.map((post) => <PostCard key={post.id} post={post} debate={data.debates[post.debateId]} saved={saved}
      onUnsave={() => setRemoved((current) => [...current, post.id])} />)}
  </>;
}

function PostCard({ post, debate, saved, onUnsave }: { post: MyPost; debate?: DebateInfo; saved: boolean; onUnsave: () => void }) {
  const [pending, setPending] = useState(false);
  const open = () => post.parentId
    ? router.navigate({ pathname: '/discussions/[id]/threads/[opinionId]', params: { id: post.debateId, opinionId: post.parentId } })
    : router.navigate({ pathname: '/discussions/[id]', params: { id: post.debateId } });
  const unsave = () => {
    if (!gateway.setBookmark) return;
    setPending(true);
    void gateway.setBookmark(post.id, false).then(onUnsave, () => undefined).finally(() => setPending(false));
  };
  const author = post.anonymousNo ? displayName('', post.anonymousNo) : null;
  return <Pressable accessibilityRole="button" accessibilityLabel={`${debate?.title ?? '토론'}의 의견 열기`} onPress={open}
    style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
    {debate && <Text style={styles.meta}>{debate.category} · {debate.open ? '진행 중' : '종료'}</Text>}
    {debate && <Text numberOfLines={2} style={styles.debate}>{debate.title}</Text>}
    <Text numberOfLines={3} style={[styles.body, post.hidden && styles.hidden]}>{post.hidden ? '지금은 볼 수 없는 의견이에요.' : post.content}</Text>
    <View style={styles.footer}>
      <Text style={styles.meta}>{[author, `답글 ${post.replyCount}`].filter(Boolean).join(' · ')}</Text>
      {saved && <Pressable accessibilityRole="button" accessibilityLabel="저장 해제" accessibilityState={{ busy: pending }} disabled={pending} hitSlop={10}
        onPress={unsave} style={({ pressed }) => (pressed || pending) && styles.pressed}>
        <Icon name="bookmark" size={22} color={AppColors.text} filled />
      </Pressable>}
    </View>
  </Pressable>;
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center', gap: AppSpacing.sm },
  title: { ...AppTypography.title, color: AppColors.text },
  count: { ...AppTypography.caption, fontSize: 12, color: AppColors.textSecondary, backgroundColor: AppColors.soft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  card: { ...AppSurfaces.card },
  pressed: { opacity: 0.6 },
  meta: { ...AppTypography.caption, fontSize: 12, color: AppColors.textSecondary },
  debate: { ...AppTypography.label, fontWeight: '700', color: AppColors.text },
  body: { ...AppTypography.body, fontSize: 14, lineHeight: 21, color: AppColors.text },
  hidden: { color: AppColors.textSecondary },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  empty: { flex: 1, minHeight: 420, alignItems: 'center', justifyContent: 'center', gap: AppSpacing.lg },
  emptyText: { ...AppTypography.title, color: AppColors.text },
});
