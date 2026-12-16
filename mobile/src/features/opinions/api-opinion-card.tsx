import { router } from 'expo-router';
import { AppButton } from '@/components/ui/app-button';
import { Caption, ErrorNotice } from '@/components/ui/content-blocks';
import { useOpinionReaction } from '@/hooks/use-opinion-reaction';
import { opinionReactionsEnabled } from '@/services/opinion-reaction-api';
import { toOpinionCard } from '@/services/public-debate-api';
import type { PublicPostDto } from '@/types/api';
import type { Membership } from '@/types/core';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { bookmarks } from '@/services/bookmarks';
import { gateway } from '@/services/gateway';
import { OpinionCard, type PersuadeState } from './opinion-card';

type Props = {
  post: PublicPostDto; membership?: Membership | null; closed?: boolean;
  onOpen?: () => void; onReply?: () => void; onPersuaded?: () => void; repliesExpanded?: boolean;
  persuade?: PersuadeState; reply?: boolean;
};
// 공통 카드의 디자인은 그대로 두고 실제 서버 반응·오류·재시도만 연결합니다.
export function ApiOpinionCard({ post, membership, closed = false, ...actions }: Props) {
  const reaction = useOpinionReaction(post, membership, closed);
  const [deleted, setDeleted] = useState(false);
  const saved = useSyncExternalStore(bookmarks.subscribe, () => bookmarks.has(post.postId), () => false);
  const [bookmarkPending, setBookmarkPending] = useState(false);
  useEffect(() => { if (reaction.access.signedIn && gateway.listBookmarks) loadBookmarksOnce(); }, [reaction.access.signedIn]);
  const bookmark = reaction.access.signedIn && gateway.setBookmark && post.status === 'VISIBLE' && !deleted ? {
    on: saved, pending: bookmarkPending,
    toggle: () => { setBookmarkPending(true); void gateway.setBookmark!(post.postId, !saved).catch(() => undefined).finally(() => setBookmarkPending(false)); },
  } : undefined;
  const remove = reaction.access.own && gateway.deletePost && post.status === 'VISIBLE' && !deleted
    ? async () => { await gateway.deletePost!(post.postId); setDeleted(true); } : undefined;
  const { state } = reaction;
  const counts = state.counts ?? post;
  const item = { ...toOpinionCard(post), upvotes: counts.upvoteCount, downvotes: counts.downvoteCount,
    myVote: state.reaction === 'UNKNOWN' ? undefined : state.reaction, ...(deleted ? { hidden: 'DELETED' as const } : {}) };
  return <>
    <OpinionCard item={item} {...actions} onDelete={remove} bookmark={bookmark}
      onManageLinks={remove && !closed && gateway.saveReference ? () => router.navigate({ pathname: '/discussions/[id]/links', params: { id: post.debateId, opinionId: post.postId } }) : undefined}
      onReport={reaction.access.signedIn ? () => router.navigate({ pathname: '/discussions/[id]/report', params: { id: post.debateId, opinionId: post.postId } }) : undefined} canVote={!item.hidden && !reaction.closed && !state.pending && !state.retry && !state.blocked} onVote={reaction.press} votePending={state.pending} countsUnavailable={state.countsUnavailable}
      // 서버는 내 입장과 같은 쪽 의견, 내 의견, 지워진 의견으로는 입장을 바꾸지 못하게 막는다. 그런 의견에는 영업 버튼을 숨긴다.
      canPersuade={!item.hidden && reaction.access.signedIn && reaction.access.participant && !reaction.closed && !reaction.access.own
        && !!membership && membership.currentStance !== post.stanceAtWrite} disabled={reaction.closed} />
    {opinionReactionsEnabled() && !item.hidden && <>
      {state.pending && <Caption>반응 처리 중…</Caption>}
      <ErrorNotice message={state.error} />
      {!!state.retry && <AppButton label={state.retry.phase === 'counts' ? '표수 다시 확인' : '반응 요청 다시 시도'}
        loading={state.pending} disabled={state.retry.phase === 'write' && (!!reaction.blockReason || state.blocked)} onPress={reaction.retry} />}
    </>}
  </>;
}

// 첫 카드가 그려질 때 내 북마크 목록을 한 번만 읽는다. 로그아웃하면 bookmarks가 비워지고 다시 읽는다.
let bookmarkLoad: Promise<unknown> | null = null;
bookmarks.subscribe(() => { if (!bookmarks.loaded()) bookmarkLoad = null; });
function loadBookmarksOnce() {
  if (bookmarks.loaded() || bookmarkLoad || !gateway.listBookmarks) return;
  const pending = gateway.listBookmarks().catch(() => undefined);
  bookmarkLoad = pending;
  // 실패 시 다음 카드에서 다시 시도한다. 이전 세션의 요청이 새 요청을 지우지 않게 한다.
  void pending.finally(() => { if (bookmarkLoad === pending) bookmarkLoad = null; });
}
