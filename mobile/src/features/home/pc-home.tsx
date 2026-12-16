import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { CategoryChip } from '@/components/ui/category-chip';
import { Icon } from '@/components/ui/icon';
import { PressScale } from '@/components/ui/press-scale';
import { AppColors, AppTypography, StanceColors } from '@/constants/theme';
import { STANCE_LABEL, timeLeft } from '@/features/core/rules';
import { TrendChart } from '@/features/debates/trend-card';
import { HomeAnnouncement } from '@/features/announcements/home-announcement';
import { useSession } from '@/features/session/session-provider';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { dataSource, gateway } from '@/services/gateway';
import { getOpenDebateOverview, getPublicCategories, getPublicDebates, toDiscussion } from '@/services/public-api';
import { getNotifications } from '@/services/remaining-api';
import type { MyPost } from '@/types/core';
import type { Discussion } from '@/types/discussion';
import { HomeStories } from '@/features/stories/story-parts';

const open = (id: string | number) => router.navigate({ pathname: '/discussions/[id]', params: { id: String(id) } });

// PC 홈: 맨 위에 오늘 가장 붐비는 토론 하나를 크게(양쪽 대표 의견과 참여 흐름), 아래에 토론 목록,
// 오른쪽에 내 참여 중·알림·최근 끝난 토론. 숫자 표 대신 무엇을 두고 다투는지가 먼저 보이게 한다.
// 진행 중 찬반 비율은 비공개 규칙이라 쓰지 않고, 비율은 끝난 토론 결과에만 쓴다.
// 맨 위 칸에는 손님이 어느 정도 모인 토론만 올린다(시험용 토론이 오늘 한 명 늘어 맨 위로 오르지 않게).
const SPOTLIGHT_MIN = 10;

export function PcHome({ popular }: { popular: Discussion[] }) {
  const spot = popular.find((item) => item.participants >= SPOTLIGHT_MIN) ?? popular[0];
  const loader = useCallback(async () => {
    const [categories, page] = await Promise.all([getPublicCategories(), getOpenDebateOverview()]);
    return { open: page.items.map((item) => toDiscussion(item, categories)), limited: page.limited };
  }, []);
  const { resource, reload } = useFocusResource(loader);
  return <ScrollView contentContainerStyle={styles.page}>
    <View style={styles.inner}>
      <View style={styles.main}>
        {spot && <Spotlight discussion={spot} />}
        <ResourceContent resource={resource} reload={reload}>{({ open, limited }) => <>
          {limited && <AppButton label={`최근 진행 중인 토론 ${open.length}개 기준 · 전체 보기`} onPress={() => router.navigate('/discussions')} />}
          <View style={styles.pair}>
            <ClosingSoon items={open} />
            <TodayMovers items={open} />
          </View>
          <TopicBrowser items={open} />
        </>}</ResourceContent>
      </View>
      <View style={styles.rail}>
        <HomeAnnouncement rail />
        <MyRail />
        <RecentResultMini />
        <HomeStories limit={3} style={styles.mini} />
      </View>
    </View>
  </ScrollView>;
}

// 곧 문 닫는 토론 3개: 남은 시간을 큰 글씨로.
function ClosingSoon({ items }: { items: Discussion[] }) {
  const [now] = useState(() => Date.now());
  const rows = items.filter((item) => item.endsAt && Date.parse(item.endsAt) > now)
    .sort((a, b) => Date.parse(a.endsAt!) - Date.parse(b.endsAt!)).slice(0, 3);
  return <View style={[styles.card, styles.half]}>
    <Text accessibilityRole="header" style={styles.blockHeading}>곧 문 닫아요</Text>
    {rows.length === 0 && <Text style={styles.note}>마감이 가까운 토론이 없어요</Text>}
    {rows.map((row) => <Pressable key={row.id} accessibilityRole="button" accessibilityLabel={`${row.title}, ${timeLeft(row.endsAt)}`} onPress={() => open(row.id)}
      style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.closeRow, hovered && styles.trHover]}>
      <Text style={styles.closeTime}>{(timeLeft(row.endsAt) ?? '').replace(' 남음', '')}</Text>
      <View style={styles.flex}>
        <Text numberOfLines={1} style={styles.rowTitleText}>{row.title}</Text>
        <Text style={styles.metaText}>{row.category} · 손님 {row.participants}</Text>
      </View>
    </Pressable>)}
  </View>;
}

// 오늘 손님이 몰린 토론 5개: +n과 짧은 막대로 비교한다.
function TodayMovers({ items }: { items: Discussion[] }) {
  const rows = items.filter((item) => (item.todayJoins ?? 0) > 0).sort((a, b) => (b.todayJoins ?? 0) - (a.todayJoins ?? 0)).slice(0, 5);
  const max = rows[0]?.todayJoins ?? 1;
  return <View style={[styles.card, styles.half]}>
    <Text accessibilityRole="header" style={styles.blockHeading}>오늘 손님이 몰린 토론</Text>
    {rows.length === 0 && <Text style={styles.note}>오늘 새로 들어온 손님이 아직 없어요</Text>}
    {rows.map((row) => <Pressable key={row.id} accessibilityRole="button" accessibilityLabel={`${row.title}, 오늘 ${row.todayJoins}명`} onPress={() => open(row.id)}
      style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.moveRow, hovered && styles.trHover]}>
      <Text numberOfLines={1} style={[styles.rowTitleText, styles.flex]}>{row.title}</Text>
      <View style={styles.moveTrack}><View style={[styles.moveBar, { width: `${Math.max(8, ((row.todayJoins ?? 0) / max) * 100)}%` }]} /></View>
      <Text style={styles.moveNum}>+{row.todayJoins}</Text>
    </Pressable>)}
  </View>;
}

// 주제별로 보기: 주제 칩(열린 토론 수)을 고르면 그 주제 토론만 펼친다.
function TopicBrowser({ items }: { items: Discussion[] }) {
  const topics = useMemo(() => {
    const count = new Map<string, number>();
    for (const item of items) count.set(item.category, (count.get(item.category) ?? 0) + 1);
    return [...count.entries()].sort((a, b) => b[1] - a[1]);
  }, [items]);
  const [picked, setPicked] = useState<string | null>(null);
  const topic = picked && topics.some(([name]) => name === picked) ? picked : topics[0]?.[0] ?? null;
  const rows = items.filter((item) => item.category === topic).sort((a, b) => b.participants - a.participants);
  return <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.blockHeading}>주제별로 보기</Text>
    <View style={styles.topicChips}>{topics.map(([name, count]) => { const on = name === topic;
      return <Pressable key={name} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setPicked(name)}
        style={[styles.topicChip, on && styles.topicChipOn]}>
        <Text style={[styles.topicChipText, on && styles.topicChipTextOn]}>{name} <Text style={on ? styles.topicChipTextOn : styles.metaText}>{count}</Text></Text>
      </Pressable>; })}</View>
    <View style={styles.topicList}>
      {rows.map((row) => <Pressable key={row.id} accessibilityRole="button" accessibilityLabel={row.title} onPress={() => open(row.id)}
        style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.topicRow, hovered && styles.trHover]}>
        <View style={styles.flex}>
          <Text numberOfLines={1} style={styles.rowTitleText}>{row.title}</Text>
          {!!row.description && <Text numberOfLines={1} style={styles.metaText}>{row.description}</Text>}
        </View>
        <Text style={styles.metaText}>{row.kind === '간단토론' ? '간단' : '끝장'} · 손님 {row.participants} · 의견 {row.opinionCount ?? 0} · {timeLeft(row.endsAt) ?? '-'}</Text>
      </Pressable>)}
    </View>
  </View>;
}

function Spotlight({ discussion }: { discussion: Discussion }) {
  const id = String(discussion.id);
  const loader = useCallback(async () => gateway.getTrend ? gateway.getTrend(id).catch(() => []) : [], [id]);
  const { resource } = useFocusResource(loader);
  const trend = resource.status === 'success' ? resource.data : [];
  const quotes = (discussion.topQuotes ?? []).filter((quote) => quote.content.trim());
  return <PressScale accessibilityRole="button" accessibilityLabel={`${discussion.title} 들어가기`} onPress={() => open(id)} style={styles.spot}>
    <View style={styles.spotHead}>
      <Text style={styles.spotLabel}>지금 가장 붐비는 토론</Text>
      <CategoryChip name={discussion.category} />
      <Text style={styles.metaText}>{discussion.kind} · {timeLeft(discussion.endsAt) ?? ''}</Text>
    </View>
    <View style={styles.spotBody}>
      <View style={styles.spotMain}>
        <Text style={styles.spotTitle}>{discussion.title}</Text>
        <View style={styles.spotStats}>
          <Text style={styles.stat}>손님 <Text style={styles.statNum}>{discussion.participants}</Text></Text>
          <Text style={styles.stat}>의견 <Text style={styles.statNum}>{discussion.opinionCount ?? 0}</Text></Text>
          {!!discussion.todayJoins && <Text style={styles.stat}>오늘 <Text style={styles.statNum}>+{discussion.todayJoins}</Text></Text>}
        </View>
        {quotes.length > 0 ? <View style={styles.quotes}>
          {quotes.map((quote) => <View key={quote.stance} style={[styles.quote, { backgroundColor: StanceColors[quote.stance].tint }]}>
            <Text style={[styles.sideLabel, { color: StanceColors[quote.stance].text }]}>{STANCE_LABEL[quote.stance]} 쪽 공감 1위</Text>
            <Text numberOfLines={3} style={styles.sideText}>{quote.content}</Text>
          </View>)}
        </View> : !!discussion.description && <Text numberOfLines={3} style={styles.sideText}>{discussion.description}</Text>}
      </View>
      {trend.length >= 2 && <View style={styles.spotChart}><TrendChart points={trend} /></View>}
    </View>
  </PressScale>;
}

function RecentResultMini() {
  const loader = useCallback(async () => {
    if (dataSource !== 'api' || !gateway.getResults) return null;
    const debate = (await getPublicDebates({ status: 'CLOSED', kind: 'ENDLESS' })).data.debates[0];
    if (!debate) return null;
    const result = await gateway.getResults(String(debate.id)).catch(() => null);
    return result && result.total > 0 ? { debate, result } : null;
  }, []);
  const { resource } = useFocusResource(loader);
  if (resource.status !== 'success' || !resource.data) return null;
  const { debate, result } = resource.data;
  const sides = (['PRO', 'CON', 'NEUTRAL'] as const).filter((side) => result.final[side] > 0);
  return <PressScale accessibilityRole="button" accessibilityLabel={`${debate.title} 결과`} style={[styles.mini, styles.miniResult]}
    onPress={() => router.navigate({ pathname: '/discussions/[id]/results', params: { id: String(debate.id) } })}>
    <Text style={styles.miniLabel}>최근 끝난 토론</Text>
    <Text numberOfLines={2} style={styles.miniTitle}>{debate.title}</Text>
    <View style={styles.bar}>{sides.map((side) => <View key={side} style={{ flex: result.final[side], backgroundColor: StanceColors[side].bar }} />)}</View>
    <View style={styles.legend}>{sides.map((side) => <Text key={side} style={[styles.legendText, { color: StanceColors[side].text }]}>{STANCE_LABEL[side]} {Math.round(result.final[side] / result.total * 100)}%</Text>)}</View>
  </PressScale>;
}

function MyRail() {
  const { profile, revision } = useSession();
  const loader = useCallback(async () => {
    if (!profile) return null;
    const [joined, posts, notifications] = await Promise.all([
      gateway.listJoined('OPEN').catch(() => []),
      gateway.listMyPosts ? gateway.listMyPosts().catch(() => [] as MyPost[]) : Promise.resolve([] as MyPost[]),
      dataSource === 'api' ? getNotifications({}).catch(() => null) : Promise.resolve(null),
    ]);
    return { joined, posts, notifications: notifications?.items.slice(0, 4) ?? [] };
  }, [profile, revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const { resource } = useFocusResource(loader);
  if (!profile) return <View style={styles.railCard}>
    <Text style={styles.railTitle}>내 참여 중</Text>
    <Text style={styles.note}>로그인하면 참여 중인 토론과 소식이 여기 모여요</Text>
    <AppButton label="로그인" variant="primary" onPress={() => router.navigate('/auth/login')} />
  </View>;
  const data = resource.status === 'success' ? resource.data : null;
  const news = (debateId: string) => {
    const mine = data?.posts.filter((post) => post.debateId === debateId && !post.hidden) ?? [];
    const up = mine.reduce((sum, post) => sum + post.upvotes, 0);
    return !mine.length ? '아직 의견을 남기지 않았어요' : up ? `내 의견 공감 ${up}개` : `의견 ${mine.length}개`;
  };
  return <>
    <View style={styles.railCard}>
      <Text style={styles.railTitle}>내 참여 중 {data ? <Text style={styles.count}>{data.joined.length}</Text> : null}</Text>
      {data?.joined.length === 0 && <Text style={styles.note}>참여 중인 토론이 없어요</Text>}
      {data?.joined.slice(0, 8).map((item) => { const stance = item.membership?.currentStance;
        return <Pressable key={item.id} accessibilityRole="button" onPress={() => open(item.id)} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.railRow, hovered && styles.trHover]}>
          <View style={styles.railRowHead}>
            <Text numberOfLines={1} style={styles.railRowTitle}>{item.title}</Text>
            {stance && <Text style={[styles.railStance, { color: StanceColors[stance].text }]}>{STANCE_LABEL[stance]}</Text>}
          </View>
          <Text numberOfLines={1} style={styles.railNews}>{news(String(item.id))} · {timeLeft(item.endsAt ?? null) ?? '종료'}</Text>
        </Pressable>; })}
    </View>
    {!!data?.notifications.length && <View style={styles.railCard}>
      <Pressable accessibilityRole="button" onPress={() => router.navigate('/account/notifications')} style={styles.railHeadRow}>
        <Text style={styles.railTitle}>알림</Text><Icon name="right" size={16} color={AppColors.textSecondary} />
      </Pressable>
      {data.notifications.map((item) => <View key={item.id} style={styles.noti}>
        {!item.isRead && <View style={styles.dot} />}
        <Text numberOfLines={2} style={[styles.notiText, item.isRead && styles.notiRead]}>{item.title}</Text>
      </View>)}
    </View>}
  </>;
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', gap: 20, alignItems: 'stretch' },
  half: { flex: 1, minWidth: 0 },
  flex: { flex: 1, minWidth: 0 },
  card: { backgroundColor: AppColors.surface, borderRadius: 20, padding: 20, gap: 8 },
  blockHeading: { ...AppTypography.heading, fontSize: 17, color: AppColors.text, paddingBottom: 4 },
  rowTitleText: { ...AppTypography.label, fontSize: 15, color: AppColors.text },
  closeRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8, paddingHorizontal: 6, borderRadius: 10 },
  closeTime: { width: 72, fontSize: 22, lineHeight: 28, fontWeight: '900', color: AppColors.text, letterSpacing: -0.4 },
  moveRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 7, paddingHorizontal: 6, borderRadius: 10 },
  moveTrack: { width: 90, height: 6, borderRadius: 3, backgroundColor: AppColors.soft, overflow: 'hidden' },
  moveBar: { height: 6, borderRadius: 3, backgroundColor: AppColors.primary },
  moveNum: { width: 40, textAlign: 'right', ...AppTypography.label, fontWeight: '800', color: AppColors.text, fontVariant: ['tabular-nums'] },
  topicChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  topicChip: { paddingHorizontal: 14, minHeight: 36, borderRadius: 18, justifyContent: 'center', backgroundColor: AppColors.soft },
  topicChipOn: { backgroundColor: AppColors.primary },
  topicChipText: { ...AppTypography.caption, fontWeight: '700', color: AppColors.text },
  topicChipTextOn: { color: AppColors.onPrimary },
  topicList: { paddingTop: 6 },
  topicRow: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 12, paddingHorizontal: 6, borderRadius: 10, borderBottomWidth: 1, borderBottomColor: AppColors.border },
  page: { paddingVertical: 24, paddingHorizontal: 24 },
  inner: { width: '100%', maxWidth: 1400, alignSelf: 'center', flexDirection: 'row', gap: 20, alignItems: 'flex-start' },
  main: { flex: 1, minWidth: 0, gap: 20 },
  rail: { width: 320, gap: 20 },
  strip: { flexDirection: 'row', gap: 12 },
  mini: { flex: 1, minWidth: 0, gap: 8, padding: 16, borderRadius: 18, backgroundColor: AppColors.surface },
  miniResult: { backgroundColor: AppColors.surface },
  miniHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rank: { ...AppTypography.label, fontWeight: '900', color: AppColors.text },
  miniTitle: { ...AppTypography.label, fontSize: 15, fontWeight: '700', color: AppColors.text, minHeight: 44 },
  miniStat: { flexDirection: 'row', alignItems: 'baseline', gap: 3 },
  miniNum: { fontSize: 24, lineHeight: 30, fontWeight: '900', color: AppColors.text, fontVariant: ['tabular-nums'] },
  miniUnit: { ...AppTypography.caption, color: AppColors.textSecondary },
  miniLabel: { ...AppTypography.caption, fontWeight: '700', color: AppColors.textSecondary },
  today: { ...AppTypography.caption, fontSize: 12, fontWeight: '800', color: AppColors.text, backgroundColor: AppColors.accentSoft, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden', marginLeft: 'auto' },
  bar: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', gap: 2 },
  legend: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  legendText: { ...AppTypography.caption, fontSize: 12, fontWeight: '700' },
  spot: { backgroundColor: AppColors.surface, borderRadius: 20, padding: 24, gap: 14 },
  spotHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  spotLabel: { ...AppTypography.caption, fontWeight: '800', color: AppColors.text, marginRight: 4 },
  spotBody: { flexDirection: 'row', gap: 24, alignItems: 'flex-start' },
  spotMain: { flex: 1, minWidth: 0, gap: 12 },
  spotTitle: { ...AppTypography.display, color: AppColors.text },
  spotStats: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  // 대표 의견 칸이 잘리지 않게 그래프는 좁게 둔다.
  spotChart: { width: 240 },
  quotes: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  quote: { flex: 1, minWidth: 180, gap: 4, padding: 14, borderRadius: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  cell: { width: '50%', paddingHorizontal: 12, paddingVertical: 14, gap: 6, borderRadius: 12, borderBottomWidth: 1, borderBottomColor: AppColors.border },
  cellHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cellTitle: { ...AppTypography.rowTitle, fontSize: 16, color: AppColors.text },
  cellDesc: { ...AppTypography.caption, color: AppColors.textSecondary },
  board: { backgroundColor: AppColors.surface, borderRadius: 20, padding: 20, gap: 12 },
  boardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  boardTitle: { ...AppTypography.heading, fontSize: 20, color: AppColors.text },
  kind: { width: 260 },
  sorts: { flexDirection: 'row', gap: 6 },
  sort: { paddingHorizontal: 12, minHeight: 32, borderRadius: 16, justifyContent: 'center' },
  sortOn: { backgroundColor: AppColors.soft },
  sortText: { ...AppTypography.caption, fontSize: 14, color: AppColors.textSecondary },
  sortTextOn: { color: AppColors.text, fontWeight: '800' },
  boardBody: { flexDirection: 'row', gap: 20, alignItems: 'flex-start' },
  table: { flex: 1, minWidth: 0 },
  tr: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 8, borderRadius: 10, gap: 8 },
  th: { minHeight: 36, borderBottomWidth: 1, borderBottomColor: AppColors.border, borderRadius: 0 },
  thText: { ...AppTypography.caption, fontSize: 12, color: AppColors.textSecondary },
  trOn: { backgroundColor: AppColors.soft },
  trHover: { backgroundColor: AppColors.hover },
  cRank: { width: 32, textAlign: 'center' },
  cTitle: { flex: 1, minWidth: 0 },
  cNum: { width: 56, textAlign: 'right' },
  cLeft: { width: 84, textAlign: 'right' },
  rankNum: { ...AppTypography.label, fontWeight: '800', color: AppColors.text },
  titleCell: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fixed: { flexShrink: 0 },
  rowTitle: { ...AppTypography.label, fontSize: 15, color: AppColors.text, flexShrink: 1 },
  kindTag: { ...AppTypography.caption, fontSize: 12, color: AppColors.textFaint },
  num: { ...AppTypography.label, fontSize: 15, color: AppColors.text, fontVariant: ['tabular-nums'] },
  numSoft: { ...AppTypography.caption, fontSize: 14, color: AppColors.textSecondary, fontVariant: ['tabular-nums'] },
  up: { color: AppColors.text, fontWeight: '900' },
  preview: { width: 360, gap: 12, padding: 16, borderRadius: 16, backgroundColor: AppColors.soft },
  previewHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metaText: { ...AppTypography.caption, color: AppColors.textSecondary },
  previewTitle: { ...AppTypography.heading, color: AppColors.text },
  previewStats: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stat: { ...AppTypography.caption, color: AppColors.textSecondary },
  statNum: { fontWeight: '800', color: AppColors.text },
  block: { gap: 8, padding: 12, borderRadius: 12, backgroundColor: AppColors.surface },
  blockTitle: { ...AppTypography.caption, fontWeight: '800', color: AppColors.text },
  side: { gap: 2, paddingLeft: 10, borderLeftWidth: 3 },
  sideLabel: { ...AppTypography.caption, fontSize: 12, fontWeight: '800' },
  sideText: { ...AppTypography.body, fontSize: 14, lineHeight: 21, color: AppColors.text },
  note: { ...AppTypography.caption, color: AppColors.textSecondary, paddingVertical: 8 },
  railCard: { backgroundColor: AppColors.surface, borderRadius: 20, padding: 18, gap: 6 },
  railHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  railTitle: { ...AppTypography.heading, fontSize: 17, color: AppColors.text, paddingBottom: 4 },
  count: { color: AppColors.textSecondary },
  railRow: { gap: 2, paddingVertical: 8, paddingHorizontal: 6, borderRadius: 10 },
  railRowHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  railRowTitle: { ...AppTypography.label, fontSize: 14, color: AppColors.text, flex: 1 },
  railStance: { ...AppTypography.caption, fontWeight: '800' },
  railNews: { ...AppTypography.caption, fontSize: 12, color: AppColors.textSecondary },
  noti: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: AppColors.alert },
  notiText: { ...AppTypography.caption, fontSize: 14, color: AppColors.text, flex: 1 },
  notiRead: { color: AppColors.textSecondary },
});
