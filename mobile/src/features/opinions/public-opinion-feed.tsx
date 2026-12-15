import { router } from 'expo-router';
import { useTablet, useWide } from '@/hooks/use-wide';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Segmented } from '@/components/ui/segmented';
import { haptic } from '@/components/ui/haptics';
import { displayName } from '@/components/ui/stance';
import { gateway } from '@/services/gateway';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { ErrorNotice, Notice } from '@/components/ui/content-blocks';
import { Icon } from '@/components/ui/icon';

import { AppColors, AppSpacing, AppTypography, StanceColors } from '@/constants/theme';
import { STANCES, STANCE_LABEL } from '@/features/core/rules';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { useMutation } from '@/hooks/use-mutation';
import { appendPostPage, getPostsForFocus, getPublicPosts, getPublicThread } from '@/services/public-debate-api';
import type { PublicPostDto, PublicPostPage, PublicPostQuery } from '@/types/api';
import type { CoachResult, Membership, Stance } from '@/types/core';
import { REASON_TEXT } from './coach-panel';
import { ApiOpinionCard } from './api-opinion-card';
import type { PersuadeState } from './opinion-card';

type Props = { debateId: string; parentId?: string; compact?: boolean; membership?: Membership | null; closed?: boolean; hideSummaryEntry?: boolean; onStanceChanged?: () => void; focus?: { id: string; reply: boolean } };

export function PublicOpinionFeed({ debateId, parentId, compact = false, membership, closed, hideSummaryEntry = false, onStanceChanged, focus }: Props) {
  const wide = useWide(); // PC에서는 AI 요약이 오른쪽 패널에 있어 목록 안의 입구를 숨긴다.
  const [stance, setStance] = useState<Stance | 'ALL'>('ALL');
  const [sort, setSort] = useState<'latest' | 'upvotes' | 'persuasion'>('latest');
  const useUpvotesForSmallDebate = useCallback(() => setSort('upvotes'), []);
  return <View style={compact ? styles.replies : styles.feed}>
    {parentId === undefined && !wide && !hideSummaryEntry && <AiSummaryEntry debateId={debateId} />}
    {!compact && <FeedFilterBar stance={stance} onStance={setStance}
      sorts={parentId === undefined ? SORTS : undefined} sort={sort} onSort={setSort} />}
    <PostPages key={JSON.stringify([debateId, parentId, stance, sort, focus?.id, focus?.reply])} debateId={debateId} parentId={parentId}
      stance={stance} sort={sort} membership={membership} closed={closed} onSmallPersuasionResult={useUpvotesForSmallDebate} onStanceChanged={onStanceChanged} focus={focus} />
  </View>;
}

const SORTS = [{ value: 'latest' as const, label: '최신순' }, { value: 'upvotes' as const, label: '공감순' }, { value: 'persuasion' as const, label: '영업순' }];

// B안 토론 화면의 AI 요약 진입 줄과 입장·정렬 글자 탭. 데모 화면(detail-screen)도 같은 모양을 쓴다.
export function AiSummaryEntry({ debateId }: { debateId: string }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="AI 요약"
    onPress={() => router.navigate({ pathname: '/discussions/[id]/summary', params: { id: debateId } })}
    style={({ pressed }) => [styles.aiEntry, pressed && styles.pressed]}>
    <Icon name="spark" size={20} strokeWidth={1.6} />
    <Text style={styles.aiText}>AI가 양쪽 핵심 근거를 정리했어요</Text>
    <Icon name="right" size={18} color={AppColors.textFaint} />
  </Pressable>;
}

type FilterProps<S extends string> = {
  stance: Stance | 'ALL'; onStance: (value: Stance | 'ALL') => void;
  sorts?: { value: S; label: string }[]; sort?: S; onSort?: (value: S) => void;
};
export function FeedFilterBar<S extends string>({ stance, onStance, sorts, sort, onSort }: FilterProps<S>) {
  return <View style={styles.feedHead}>
    <Segmented value={stance} onChange={onStance}
      options={(['ALL', ...STANCES] as const).map((value) => ({ value, label: value === 'ALL' ? '전체' : STANCE_LABEL[value] }))} />
    {!!sorts && sort !== undefined && onSort && <View style={styles.sortRow}>
      {sorts.map((option) => {
        const active = option.value === sort;
        return <Pressable key={option.value} accessibilityRole="button" accessibilityLabel={`정렬 · ${option.label}`}
          aria-pressed={active} accessibilityState={{ selected: active }} onPress={() => onSort(option.value)} hitSlop={6}
          style={({ pressed }) => pressed && styles.pressed}>
          <Text style={[styles.sortText, active && styles.sortActive]}>{option.label}</Text>
        </Pressable>;
      })}
    </View>}
  </View>;
}

type PageProps = Props & { stance: Stance | 'ALL'; sort: 'latest' | 'upvotes' | 'persuasion'; onSmallPersuasionResult?: () => void };
function PostPages({ debateId, parentId, stance, sort, membership, closed, onSmallPersuasionResult, onStanceChanged, focus }: PageProps) {
  const sequence = useRef(0);
  const focusId = stance === 'ALL' && sort === 'latest' ? focus?.id : undefined;
  const loader = useCallback(async () => {
    const number = ++sequence.current;
    const page = parentId === undefined
      ? await getPostsForFocus(debateId, { sort, stance: stance === 'ALL' ? undefined : stance }, focusId)
      : await getPublicThread(debateId, parentId);
    return { page, number };
  }, [debateId, parentId, stance, sort, focusId]);
  const { resource, reload } = useFocusResource(loader);
  return <ResourceContent resource={resource} reload={reload}>{({ page, number }) =>
    <LoadedPosts key={number} debateId={debateId} parentId={parentId} stance={stance} sort={sort} firstPage={page} membership={membership} closed={closed} onSmallPersuasionResult={onSmallPersuasionResult} onStanceChanged={onStanceChanged} focus={focus} />
  }</ResourceContent>;
}

function LoadedPosts({ debateId, parentId, stance, sort, firstPage, membership, closed, onSmallPersuasionResult, onStanceChanged, focus }: PageProps & { firstPage: PublicPostPage }) {
  const [items, setItems] = useState(firstPage.items);
  const [cursor, setCursor] = useState(firstPage.nextCursor);
  const [expanded, setExpanded] = useState<string[]>(focus ? [focus.id] : []);
  const [replyKeys, setReplyKeys] = useState<Record<string, number>>({});
  // 유튜브처럼 답글 입력칸은 그 의견 바로 아래에 한 번에 하나만 펼친다. 답글에 답하면 '@이름 '을 넣고 같은 줄(원래 의견 아래)에 붙인다.
  const [composer, setComposer] = useState<{ rootId: string; mention: string } | null>(focus?.reply && membership && !closed ? { rootId: focus.id, mention: '' } : null);
  const requested = useRef<string[]>([]);
  const mutation = useMutation();
  const persuasion = usePersuasion(debateId, membership, onStanceChanged);
  useEffect(() => {
    // 서버의 영업순 목록을 모두 불러온 결과가 20개 미만이면 공감순으로 대체합니다.
    if (parentId === undefined && sort === 'persuasion' && cursor === null && items.length < 20) onSmallPersuasionResult?.();
  }, [cursor, items.length, onSmallPersuasionResult, parentId, sort]);
  const canReply = !!membership && !closed;
  const tablet = useTablet();
  const filtered = parentId === undefined || stance === 'ALL' ? items : items.filter((item) => item.stanceAtWrite === stance);
  const linked = focus && stance === 'ALL' && sort === 'latest' ? filtered.find((item) => item.postId === focus.id) : undefined;
  const visible = linked ? [linked, ...filtered.filter((item) => item !== linked)] : filtered;
  const toggle = (postId: string) => setExpanded((current) => current.includes(postId) ? current.filter((value) => value !== postId) : [...current, postId]);
  const openComposer = (rootId: string, mention: string) => setComposer({ rootId, mention });
  const split = tablet && parentId === undefined && stance === 'ALL';
  const renderItem = (item: PublicPostDto) => <View key={item.postId} style={styles.item}>
      <ApiOpinionCard post={item} membership={membership} closed={closed} persuade={persuasion.stateFor(item)}
        onReply={canReply ? () => openComposer(item.postId, '') : undefined}
        repliesExpanded={expanded.includes(item.postId)} onOpen={() => toggle(item.postId)} />
      {composer?.rootId === item.postId && <InlineReply debateId={debateId} parentId={item.postId} mention={composer.mention}
        onCancel={() => setComposer(null)}
        onPosted={() => {
          setComposer(null);
          setItems((current) => current.map((row) => row.postId === item.postId ? { ...row, replyCount: row.replyCount + 1 } : row));
          setExpanded((current) => current.includes(item.postId) ? current : [...current, item.postId]);
          setReplyKeys((keys) => ({ ...keys, [item.postId]: (keys[item.postId] ?? 0) + 1 }));
        }} />}
      {expanded.includes(item.postId) && <ReplyList key={replyKeys[item.postId] ?? 0} debateId={debateId} rootId={item.postId} membership={membership} closed={closed}
        persuasion={persuasion} onReplyTo={canReply ? (reply) => openComposer(item.postId, `@${displayName(`익명 ${reply.anonymousNo}`)} `) : undefined} />}
  </View>;
  return <>
    {focus && !linked && stance === 'ALL' && sort === 'latest' && <Notice>{cursor ? '연결된 의견을 보려면 이전 의견을 더 불러와 주세요.' : '연결된 의견을 찾을 수 없어요.'}</Notice>}
    {visible.length === 0 && (cursor !== null ? <Notice>해당 의견이 없어요.</Notice> : <View style={styles.emptyFeed}>
      <Text style={styles.emptyFeedText}>아직 의견이 없어요</Text>
      {!closed && membership && <AppButton label="첫 의견 남기기" variant="primary" onPress={() => router.navigate({ pathname: '/discussions/[id]/opinion', params: { id: debateId } })} />}
    </View>)}
    {split ? <>
      {/* 세로 태블릿 '전체': 찬성은 왼쪽 열, 반대는 오른쪽 열로 맞대결처럼. 유보는 두 열 아래. */}
      <View style={styles.columns}>
        {(['PRO', 'CON'] as const).map((side) => <View key={side} style={styles.column}>
          <Text style={[styles.columnHead, { color: StanceColors[side].text }]}>{STANCE_LABEL[side]} {visible.filter((item) => item.stanceAtWrite === side).length}</Text>
          {visible.filter((item) => item.stanceAtWrite === side).map(renderItem)}
        </View>)}
      </View>
      {visible.some((item) => item.stanceAtWrite === 'NEUTRAL') && <View style={styles.neutralBlock}>
        <Text style={[styles.columnHead, { color: StanceColors.NEUTRAL.text }]}>유보</Text>
        {visible.filter((item) => item.stanceAtWrite === 'NEUTRAL').map(renderItem)}
      </View>}
    </> : visible.map(renderItem)}
    <ErrorNotice message={mutation.error} />
    {cursor !== null && <AppButton label={mutation.error ? '다음 목록 다시 시도' : '의견 더 보기'} loading={mutation.pending}
      onPress={() => {
        const next = cursor;
        void mutation.run(async () => {
          const query: PublicPostQuery = { sort, stance: stance === 'ALL' ? undefined : stance, cursor: next };
          const page = parentId ? await getPublicThread(debateId, parentId, next) : await getPublicPosts(debateId, query);
          return { page, combined: appendPostPage(items, page, [...requested.current, next]) };
        }, ({ page, combined }) => { requested.current.push(next); setItems(combined); setCursor(page.nextCursor); });
      }} />}
  </>;
}

// 영업: 의견 아래 말풍선으로 한 번 더 확인하고, 그 의견이 쓰인 입장으로 내 입장을 바꾼다(설득 기록은 서버가 남긴다).
// 말풍선은 한 번에 하나만 열린다.
type Persuasion = ReturnType<typeof usePersuasion>;
function usePersuasion(debateId: string, membership: Membership | null | undefined, onChanged?: () => void) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [bumped, setBumped] = useState<string[]>([]);
  const mutation = useMutation();
  const stateFor = (post: PublicPostDto): PersuadeState | undefined => {
    if (!membership) return undefined;
    const open = openId === post.postId;
    return {
      open, from: membership.currentStance, to: post.stanceAtWrite, count: post.persuasionCount + (bumped.includes(post.postId) ? 1 : 0),
      pending: open && mutation.pending, error: open ? mutation.error : null,
      onOpen: () => { haptic.select(); mutation.reset(); setOpenId(post.postId); },
      onCancel: () => { mutation.reset(); setOpenId(null); },
      onConfirm: () => void mutation.run(() => gateway.changeStance({ debateId, stance: post.stanceAtWrite, opinionId: post.postId, version: membership.version }), () => {
        haptic.success(); setBumped((ids) => [...ids, post.postId]); setOpenId(null); onChanged?.();
      }),
    };
  };
  return { stateFor };
}

function ReplyList({ debateId, rootId, membership, closed, persuasion, onReplyTo }: {
  debateId: string; rootId: string; membership?: Membership | null; closed?: boolean; persuasion: Persuasion; onReplyTo?: (reply: PublicPostDto) => void;
}) {
  const loader = useCallback(() => getPublicThread(debateId, rootId), [debateId, rootId]);
  const { resource, reload } = useFocusResource(loader);
  const [more, setMore] = useState<{ items: PublicPostDto[]; cursor: string | null } | null>(null);
  const mutation = useMutation();
  return <View style={styles.replies}>
    <ResourceContent resource={resource} reload={reload}>{(page) => {
      const items = more?.items ?? page.items; const cursor = more ? more.cursor : page.nextCursor;
      return <>
        {items.map((reply) => <ApiOpinionCard key={reply.postId} post={reply} membership={membership} closed={closed} reply
          persuade={persuasion.stateFor(reply)} onReply={onReplyTo ? () => onReplyTo(reply) : undefined} />)}
        <ErrorNotice message={mutation.error} />
        {cursor !== null && <Pressable accessibilityRole="button" disabled={mutation.pending} style={styles.moreReplies}
          onPress={() => void mutation.run(() => getPublicThread(debateId, rootId, cursor), (next) => setMore({ items: appendPostPage(items, next, []), cursor: next.nextCursor }))}>
          <Text style={styles.moreRepliesText}>{mutation.pending ? '불러오는 중' : '답글 더보기'}</Text>
        </Pressable>}
      </>;
    }}</ResourceContent>
  </View>;
}

// 의견 바로 아래에 펼쳐지는 한 줄 답글 입력칸. 쓰기 시작하면 몇 줄까지 자라난다.
function InlineReply({ debateId, parentId, mention, onCancel, onPosted }: { debateId: string; parentId: string; mention: string; onCancel: () => void; onPosted: () => void }) {
  const [text, setText] = useState(mention);
  const [requestId] = useState(() => `reply-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const mutation = useMutation();
  // 답글도 올리기 전에 공격 표현을 확인한다. 걸리면 고치기 전에는 올리지 않는다.
  const [coach, setCoach] = useState<CoachResult | null>(null);
  const [checking, setChecking] = useState(false);
  const body = text.trim();
  const empty = !body || body === mention.trim();
  async function send() {
    if (gateway.coachOpinion) {
      setChecking(true);
      const result = await gateway.coachOpinion({ debateId, parentId, content: body })
        .catch((): CoachResult => ({ verdict: 'UNAVAILABLE', reasons: [], suggestion: null }));
      setChecking(false);
      if (result.verdict === 'SUGGEST') { setCoach(result); return; }
    }
    void mutation.run(() => gateway.postOpinion({ debateId, parentId, content: body }, requestId), () => { haptic.success(); onPosted(); });
  }
  const busy = mutation.pending || checking;
  return <View style={styles.inlineReply}>
    <TextInput autoFocus multiline value={text} onChangeText={(value) => { setText(value); setCoach(null); }} maxLength={1000} placeholder="답글 추가"
      placeholderTextColor={AppColors.textFaint} style={styles.inlineInput} accessibilityLabel="답글" />
    {coach && <View style={styles.inlineCoach} accessibilityLiveRegion="polite">
      {coach.reasons.map((reason) => <Text key={reason} style={styles.inlineCoachText}>{REASON_TEXT[reason]} 고친 뒤 올릴 수 있어요.</Text>)}
      {!!coach.suggestion && <Pressable accessibilityRole="button" onPress={() => { setText(coach.suggestion!); setCoach(null); }}>
        <Text style={styles.inlineCoachSuggest}>이렇게 바꾸기: {coach.suggestion}</Text>
      </Pressable>}
    </View>}
    <ErrorNotice message={mutation.error} />
    <View style={styles.inlineActions}>
      <Pressable accessibilityRole="button" onPress={onCancel} disabled={busy} style={styles.inlineButton}><Text style={styles.inlineCancel}>취소</Text></Pressable>
      <Pressable accessibilityRole="button" disabled={empty || busy || !!coach}
        onPress={() => void send()}
        style={[styles.inlineButton, styles.inlineSend, (empty || busy || !!coach) && styles.inlineOff]}>
        <Text style={styles.inlineSendText}>{checking ? '확인 중' : mutation.pending ? '올리는 중' : '답글'}</Text>
      </Pressable>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  columns: { flexDirection: 'row', gap: AppSpacing.lg, alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0, gap: AppSpacing.lg },
  columnHead: { ...AppTypography.label, fontWeight: '800' },
  neutralBlock: { gap: AppSpacing.lg, paddingTop: AppSpacing.md, borderTopWidth: 1, borderTopColor: AppColors.border },
  moreReplies: { alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center', paddingHorizontal: 8 },
  moreRepliesText: { ...AppTypography.caption, fontWeight: '800', color: AppColors.text },
  inlineReply: { marginLeft: 40, gap: 6 },
  inlineInput: { ...AppTypography.body, color: AppColors.text, minHeight: 44, maxHeight: 140, paddingVertical: 10, paddingHorizontal: 2,
    borderBottomWidth: 1.5, borderBottomColor: AppColors.text, outlineWidth: 0, outlineStyle: 'none' } as object,
  inlineActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  inlineButton: { minHeight: 36, paddingHorizontal: 14, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  inlineCancel: { ...AppTypography.label, fontSize: 14, color: AppColors.textSecondary },
  inlineSend: { backgroundColor: AppColors.primary },
  inlineOff: { backgroundColor: AppColors.soft },
  inlineCoach: { gap: 4, padding: AppSpacing.md, borderRadius: 12, backgroundColor: AppColors.soft },
  inlineCoachText: { ...AppTypography.caption, color: AppColors.text },
  inlineCoachSuggest: { ...AppTypography.caption, color: AppColors.text, textDecorationLine: 'underline' },
  inlineSendText: { ...AppTypography.label, fontSize: 14, fontWeight: '800', color: AppColors.onPrimary },
  emptyFeed: { alignItems: 'center', gap: AppSpacing.md, paddingVertical: AppSpacing.xl },
  emptyFeedText: { ...AppTypography.body, color: AppColors.textSecondary },
  feed: { gap: AppSpacing.lg },
  aiEntry: { flexDirection: 'row', alignItems: 'center', gap: AppSpacing.sm + 2, paddingHorizontal: 14, paddingVertical: 12,
    borderRadius: 14, backgroundColor: AppColors.soft },
  aiText: { ...AppTypography.label, fontSize: 14, fontWeight: '500', color: AppColors.text, flex: 1 },
  feedHead: { gap: AppSpacing.md, paddingTop: AppSpacing.xs },
  sortRow: { flexDirection: 'row', gap: AppSpacing.md },
  sortText: { ...AppTypography.caption, fontWeight: '500', color: AppColors.textFaint },
  sortActive: { color: AppColors.text, fontWeight: '700' },
  pressed: { opacity: 0.6 },
  item: { gap: AppSpacing.md },
  replies: { gap: AppSpacing.md, paddingLeft: 40 },
});
