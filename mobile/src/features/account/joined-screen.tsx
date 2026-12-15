import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Page } from '@/components/page';
import { RequireSession } from '@/components/require-session';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { PressScale } from '@/components/ui/press-scale';
import { TwoColumns } from '@/components/debate-tile';
import { useTablet } from '@/hooks/use-wide';
import { Icon } from '@/components/ui/icon';
import { AppColors, AppControl, AppSpacing, AppTypography, StanceColors } from '@/constants/theme';
import { STANCE_LABEL, timeLeft } from '@/features/core/rules';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { dataSource, gateway } from '@/services/gateway';
import { useSession } from '@/features/session/session-provider';
import type { JoinedDebateCard, MyPost } from '@/types/core';

export default function JoinedScreen() {
  const { revision } = useSession();
  return <Page title="참여 중" back={false} tab full><RequireSession><Joined key={revision} /></RequireSession></Page>;
}

// 내가 쓴 글에서 토론별로 받은 공감·답글을 모아 한 줄 소식을 만든다(서버가 준 숫자만 쓴다).
function newsFor(posts: MyPost[], debateId: string) {
  const mine = posts.filter((post) => post.debateId === debateId && !post.hidden);
  if (!mine.length) return '아직 의견을 남기지 않았어요';
  const upvotes = mine.reduce((sum, post) => sum + post.upvotes, 0);
  const replies = mine.reduce((sum, post) => sum + post.replyCount, 0);
  if (upvotes > 0) return `내 의견이 공감 ${upvotes}개를 받았어요`;
  if (replies > 0) return `내 의견에 답글 ${replies}개가 달렸어요`;
  return `의견 ${mine.length}개를 남겼어요`;
}

function Joined() {
  const loader = useCallback(async () => {
    const [open, posts] = await Promise.all([gateway.listJoined('OPEN'), gateway.listMyPosts ? gateway.listMyPosts().catch(() => []) : Promise.resolve([])]);
    return { open, posts };
  }, []);
  const { resource, reload } = useFocusResource(loader);
  const [now] = useState(() => Date.now());
  const tablet = useTablet();
  return <ResourceContent resource={resource} reload={reload}>{({ open, posts }) => <>
    {open.length === 0 ? <View style={styles.empty}>
      <Text style={styles.emptyTitle}>진행 중인 토론이 없어요</Text>
      <AppButton label="토론 둘러보기" variant="primary" onPress={() => router.navigate('/discussions')} />
    </View> : <View style={[styles.list, !tablet && styles.narrow]}>
      {/* 세로 태블릿: 진행 중 토론을 두 열로 */}
      {tablet ? <TwoColumns items={open} keyOf={(item) => String(item.id)} render={(item) => <OpenRow item={item} news={newsFor(posts, String(item.id))} now={now} />} />
        : open.map((item) => <OpenRow key={item.id} item={item} news={newsFor(posts, String(item.id))} now={now} />)}
      <PressScale accessibilityRole="button" onPress={() => router.navigate('/discussions')} style={styles.browse}>
        <Text style={styles.browseText}>다른 토론 둘러보기</Text>
        <Icon name="right" size={16} color={AppColors.text} strokeWidth={2} />
      </PressScale>
    </View>}
    {dataSource === 'api' && <AppButton label="내 그룹 토론 보기" onPress={() => router.navigate('/account/groups')} />}
    <PastDebates />
  </>}</ResourceContent>;
}

// 블록 대신 줄: 작은 회색 정보 → 큰 제목 → 지난 기간 막대 → 소식 한 줄. 줄 사이는 여백으로만 띄운다.
function OpenRow({ item, news, now }: { item: JoinedDebateCard; news: string; now: number }) {
  const stance = item.membership?.currentStance;
  const start = item.startedAt ? Date.parse(item.startedAt) : NaN; const end = item.endsAt ? Date.parse(item.endsAt) : NaN;
  const elapsed = Number.isFinite(start) && Number.isFinite(end) && end > start ? Math.min(1, Math.max(0.02, (now - start) / (end - start))) : null;
  return <PressScale accessibilityRole="button" accessibilityLabel={`${item.title}, ${news}`} onPress={() => router.navigate({ pathname: '/discussions/[id]', params: { id: String(item.id) } })}
    style={styles.row}>
    <View style={styles.metaRow}>
      <Text style={styles.meta}>{item.spaceId ? '그룹 · ' : ''}{item.category} · {item.kind} · {timeLeft(item.endsAt ?? null)}</Text>
      {stance && <Text style={[styles.stance, { color: StanceColors[stance].text }]}>{STANCE_LABEL[stance]}</Text>}
    </View>
    <Text numberOfLines={2} style={styles.title}>{item.title}</Text>
    {elapsed !== null && <View style={styles.time}><View style={[styles.timeFill, { width: `${elapsed * 100}%` }]} /></View>}
    <View style={styles.newsRow}><View style={styles.dot} /><Text numberOfLines={1} style={styles.news}>{news}</Text></View>
  </PressScale>;
}

// 끝난 토론은 연회색 바탕의 다른 구역으로. 최근 3개만 보이고 '더 보기'로 펼친다.
function PastDebates() {
  const [all, setAll] = useState(false);
  const loader = useCallback(() => gateway.listJoined('CLOSED'), []);
  const { resource } = useFocusResource(loader);
  const items = resource.status === 'success' ? resource.data : null;
  if (!items?.length) return null;
  const shown = all ? items : items.slice(0, 3);
  return <View style={styles.past}>
    <Text accessibilityRole="header" style={styles.pastTitle}>끝난 토론 <Text style={styles.pastCount}>{items.length}</Text></Text>
    {shown.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`${item.title} 결과 보기`}
      onPress={() => router.navigate({ pathname: '/discussions/[id]/results', params: { id: String(item.id) } })}
      style={({ pressed }) => [styles.pastRow, pressed && styles.pressed]}>
      <Text numberOfLines={1} style={styles.pastText}>{item.title}</Text>
      <Text style={styles.pastMeta}>결과 보기</Text>
      <Icon name="right" size={14} color={AppColors.textSecondary} strokeWidth={2} />
    </Pressable>)}
    {items.length > 3 && <Pressable accessibilityRole="button" onPress={() => setAll((value) => !value)} style={styles.pastMore}>
      <Text style={styles.pastMoreText}>{all ? '접기' : `${items.length - 3}개 더 보기`}</Text>
    </Pressable>}
  </View>;
}

const styles = StyleSheet.create({
  list: { gap: AppSpacing.xl },
  narrow: {},
  row: { gap: 8 },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  meta: { ...AppTypography.caption, color: AppColors.textSecondary, flex: 1 },
  stance: { ...AppTypography.caption, fontWeight: '800' },
  title: { ...AppTypography.heading, fontSize: 19, lineHeight: 27, color: AppColors.text },
  time: { height: 4, borderRadius: 2, backgroundColor: AppColors.soft, overflow: 'hidden' },
  timeFill: { height: 4, borderRadius: 2, backgroundColor: AppColors.text },
  newsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: AppColors.open },
  news: { ...AppTypography.label, fontSize: 14, color: AppColors.text, flex: 1 },
  browse: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: AppControl.height, borderRadius: AppControl.radius, backgroundColor: AppColors.soft },
  browseText: { ...AppTypography.label, fontSize: 15, fontWeight: '700', color: AppColors.text },
  pressed: { opacity: 0.7 },
  empty: { alignItems: 'center', gap: AppSpacing.md, paddingVertical: 64 },
  emptyTitle: { ...AppTypography.heading, color: AppColors.text },
  past: { marginHorizontal: -AppSpacing.xl, marginBottom: -AppSpacing.xl, marginTop: AppSpacing.lg, paddingHorizontal: AppSpacing.xl, paddingTop: AppSpacing.lg, paddingBottom: AppSpacing.xl * 2,
    backgroundColor: AppColors.soft, gap: 2, flexGrow: 1 },
  pastTitle: { ...AppTypography.label, fontWeight: '800', color: AppColors.text, paddingBottom: AppSpacing.sm },
  pastCount: { color: AppColors.textSecondary },
  pastRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48 },
  pastText: { ...AppTypography.body, fontSize: 14, color: AppColors.text, flex: 1 },
  pastMeta: { ...AppTypography.caption, color: AppColors.textSecondary },
  pastMore: { minHeight: 44, justifyContent: 'center' },
  pastMoreText: { ...AppTypography.caption, fontWeight: '700', color: AppColors.text },
});
