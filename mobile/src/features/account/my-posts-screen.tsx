import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
const VISIBLE_STEP = 20;

// 모든 토론을 한꺼번에 요청하지 않고, 실제로 표시할 카드의 제목만 네 건씩 가져온다.
function useDebateTitles(posts: MyPost[], limit: number) {
  const [debates, setDebates] = useState<Record<string, DebateInfo>>({});
  const fetched = useRef(new Set<string>());
  const ids = useMemo(() => [...new Set(posts.slice(0, limit).map((post) => post.debateId))], [posts, limit]);
  useEffect(() => {
    const controller = new AbortController();
    const queue = ids.filter((id) => !fetched.current.has(id));
    async function load() {
      while (!controller.signal.aborted && queue.length) {
        const id = queue.shift()!;
        try {
          const debate = await getPublicDetail(id, controller.signal);
          if (controller.signal.aborted) return;
          fetched.current.add(id);
          setDebates((prev) => ({ ...prev,
            [id]: { title: debate.title, category: debate.category.name, open: debate.status === 'OPEN' } }));
        } catch { /* 제목을 못 읽어도 내 글은 보여 준다. */ }
      }
    }
    for (let i = 0; i < 4; i++) void load();
    return () => controller.abort();
  }, [ids]);
  return debates;
}

export default function MyPostsScreen({ saved = false }: { saved?: boolean }) {
  const loader = useCallback(() => saved ? gateway.listBookmarks!() : gateway.listMyPosts!(), [saved]);
  const { resource, reload } = useFocusResource(loader);
  const empty = resource.status === 'success' && resource.data.length === 0;
  const footer = saved && empty ? <AppButton label="토론 둘러보기" variant="primary" onPress={() => router.navigate('/discussions')} /> : undefined;
  return <Page title={saved ? '저장한 의견' : '내가 쓴 글'} footer={footer}><RequireSession>
    <ResourceContent resource={resource} reload={reload}>{(data) => <PostList rows={data} saved={saved} />}</ResourceContent>
  </RequireSession></Page>;
}

function PostList({ rows, saved }: { rows: MyPost[]; saved: boolean }) {
  const [removed, setRemoved] = useState<string[]>([]);
  const [limit, setLimit] = useState(VISIBLE_STEP);
  const posts = useMemo(() => rows.filter((post) => !removed.includes(post.id)), [rows, removed]);
  const debates = useDebateTitles(posts, limit);
  if (!posts.length) return <View style={styles.empty}>
    <Icon name={saved ? 'bookmark' : 'chat'} size={40} color={AppColors.text} strokeWidth={1.6} />
    <Text style={styles.emptyText}>{saved ? '아직 저장한 의견이 없어요' : '아직 쓴 글이 없어요'}</Text>
  </View>;
  return <>
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={styles.title}>{saved ? '다시 읽고 싶은 생각' : '내가 남긴 생각'}</Text>
      <Text style={styles.count}>{posts.length}개</Text>
    </View>
    {posts.slice(0, limit).map((post) => <PostCard key={post.id} post={post} debate={debates[post.debateId]} saved={saved}
      onUnsave={() => setRemoved((current) => [...current, post.id])} />)}
    {posts.length > limit && <AppButton label="더 보기" onPress={() => setLimit((current) => current + VISIBLE_STEP)} />}
  </>;
}

function PostCard({ post, debate, saved, onUnsave }: { post: MyPost; debate?: DebateInfo; saved: boolean; onUnsave: () => void }) {
  const [pending, setPending] = useState(false);
  const open = () => post.parentId
    ? router.navigate({ pathname: '/discussions/[id]/threads/[opinionId]', params: { id: post.debateId, opinionId: post.parentId } })
    : router.navigate({ pathname: '/discussions/[id]', params: { id: post.debateId, open: post.id } });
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
