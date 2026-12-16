import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { HomeAnnouncement } from '@/features/announcements/home-announcement';
import { useSession } from '@/features/session/session-provider';
import { withAuthRevision } from '@/services/basic-auth';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ResourceState } from '@/components/resource-state';
import { ScreenHeader } from '@/components/screen-header';
import { Icon } from '@/components/ui/icon';
import { AnonAvatar, StatusSign, displayName } from '@/components/ui/stance';
import { CompactDebateRow } from '@/components/side-panel';
import { CategoryChip } from '@/components/ui/category-chip';
import { PressScale } from '@/components/ui/press-scale';
import { getPublicDebates } from '@/services/public-api';
import { getNotifications } from '@/services/remaining-api';
import { QuickDebateList } from '@/features/discussions/quick-debates';
import { AppColors, AppLayout, AppRadius, AppSpacing, AppSurfaces, AppTypography, PanelSurface, StanceColors, WideLayout } from '@/constants/theme';
import { useTablet, useWide } from '@/hooks/use-wide';
import { PcHome } from '@/features/home/pc-home';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { getHomeFeed, getQuickDebates } from '@/services/discussions';
import { dataSource, gateway } from '@/services/gateway';
import { getPublicPosts } from '@/services/public-debate-api';
import type { Stance, TrendPoint } from '@/types/core';
import type { Discussion } from '@/types/discussion';
import { timeLeft } from '@/features/core/rules';
import { HomeStories } from '@/features/stories/story-parts';

type Quote = { stance: Stance; content: string; authorName: string; anonymousNo?: number };

function openDiscussion(discussion: Discussion) {
  router.navigate({ pathname: '/discussions/[id]', params: { id: String(discussion.id) } });
}

// 대표 토론의 찬성·반대 쪽에서 공감을 가장 많이 받은 의견을 하나씩 가져온다. 실패해도 홈은 그대로 보인다.
async function loadQuotes(id: string): Promise<Quote[]> {
  const sides: Stance[] = ['PRO', 'CON'];
  if (dataSource === 'api') {
    const pages = await Promise.all(sides.map((stance) => getPublicPosts(id, { sort: 'upvotes', stance }).catch(() => null)));
    return pages.flatMap((page, i) => {
      const top = page?.items[0];
      return top ? [{ stance: sides[i], content: top.content, authorName: `익명 ${top.anonymousNo}`, anonymousNo: top.anonymousNo }] : [];
    });
  }
  const opinions = await gateway.listOpinions(id).catch(() => []);
  return sides.flatMap((stance) => {
    const top = opinions.filter((o) => o.stance === stance).sort((a, b) => b.upvotes - a.upvotes)[0];
    return top ? [{ stance, content: top.content, authorName: top.authorName, anonymousNo: top.anonymousNo }] : [];
  });
}

const CAROUSEL_MAX = 5;
const CAROUSEL_GAP = 12;
const EDGE = AppSpacing.xl;

// 휴대폰 홈 첫 화면: 손님 많은 끝장토론을 옆으로 넘겨 본다.
// 다음 카드가 오른쪽에 걸쳐 보여 넘길 수 있다는 걸 알리고, 아래 점으로 위치를 보여 준다. 자동으로 넘어가지 않는다.
// 마지막 카드까지 4번 안에 닿도록 5개까지만 둔다(NN/g: 3~4번 안에 마지막 항목).
function FeaturedCarousel({ items }: { items: Discussion[] }) {
  const ref = useRef<ScrollViewInstance>(null);
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  // 세로 태블릿은 카드 두 장이 한 번에 보인다.
  const tablet = useTablet();
  const card = Math.max(0, tablet ? (width - EDGE * 2 - CAROUSEL_GAP) / 2 : width - EDGE * 3);
  const step = card + CAROUSEL_GAP;
  const go = (i: number) => { ref.current?.scrollTo({ x: i * step, animated: true }); setIndex(i); };
  return <View style={styles.carousel} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
    {width > 0 && <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false}
      snapToInterval={step} snapToAlignment="start" decelerationRate="fast" disableIntervalMomentum
      scrollEventThrottle={32} accessibilityLabel="손님 많은 토론, 옆으로 넘겨 보기"
      onScroll={(e) => {
        const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
        const atEnd = contentOffset.x + layoutMeasurement.width >= contentSize.width - 4;
        setIndex(atEnd ? items.length - 1 : Math.min(items.length - 1, Math.max(0, Math.round(contentOffset.x / step))));
      }}
      style={Platform.OS === 'web' ? styles.snapWeb : undefined}
      contentContainerStyle={styles.carouselTrack}>
      {items.map((item, i) => <View key={item.id} style={[{ width: card }, Platform.OS === 'web' && styles.snapItem]}
        accessibilityLabel={`${items.length}개 중 ${i + 1}번째`}>
        <FeaturedDebate discussion={item} fill compact spark={i === 0} />
      </View>)}
    </ScrollView>}
    {items.length > 1 && <View style={styles.dots}>
      {items.map((item, i) => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`${i + 1}번째 토론 보기`}
        accessibilityState={{ selected: i === index }} hitSlop={8} onPress={() => go(i)}
        style={[styles.dot, i === index && styles.dotActive]} />)}
    </View>}
  </View>;
}

// 하루 단위로 묶은 참여 인원(최근 7일). 진행 중에는 찬반 비율을 보여 주지 않으므로 인원만 쓴다.
function dailyJoins(points: TrendPoint[], now: number) {
  const day = 24 * 60 * 60 * 1000;
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const start = today.getTime() - 6 * day;
  const bars = Array.from({ length: 7 }, () => 0);
  for (const point of points) {
    const at = Date.parse(point.at);
    if (at >= start) bars[Math.min(6, Math.floor((at - start) / day))] += point.joined;
  }
  return bars;
}

function Sparkbars({ bars }: { bars: number[] }) {
  const max = Math.max(1, ...bars);
  return <View style={styles.spark} accessibilityLabel={`최근 7일 참여 ${bars.join(', ')}명`}>
    {bars.map((value, i) => <View key={i} style={[styles.sparkBar, { height: 4 + Math.round((value / max) * 28) }, i === bars.length - 1 && styles.sparkToday]} />)}
  </View>;
}

// 휴대폰 카드: 흰 카드 위에 손님 수와 오늘 늘어난 인원, 최근 7일 참여 막대, 양쪽에서 공감 많은 한마디.
// 참여 막대(최근 7일)는 첫 카드에만 그린다. 카드마다 참여 추이를 따로 묻지 않기 위해서다. '오늘 +N'은 홈 응답 값을 쓴다.
function CompactFeatured({ discussion, quotes, spark }: { discussion: Discussion; quotes: Quote[]; spark: boolean }) {
  const [now] = useState(() => Date.now());
  const needTrend = spark || discussion.todayJoins === undefined;
  const loader = useCallback(async () => needTrend && gateway.getTrend ? gateway.getTrend(String(discussion.id)).catch(() => []) : [], [discussion.id, needTrend]);
  const { resource } = useFocusResource(loader);
  const all = resource.status === 'success' && resource.data.length ? dailyJoins(resource.data, now) : null;
  const bars = spark ? all : null;
  const today = discussion.todayJoins ?? (all ? all[all.length - 1] : 0);
  return <PressScale accessibilityRole="button" accessibilityLabel={`${discussion.title}, 손님 ${discussion.participants}명`} onPress={() => openDiscussion(discussion)}
    style={[styles.cfCard, styles.featuredFill]}>
    <View style={styles.cfMeta}>
      <CategoryChip name={discussion.category} />
      <Text style={styles.cfTime}>{timeLeft(discussion.endsAt)}</Text>
    </View>
    <Text numberOfLines={2} style={styles.cfTitle}>{discussion.title}</Text>
    <View style={styles.cfStatRow}>
      <View style={styles.cfStat}>
        <Text style={styles.cfNumber}>{discussion.participants}</Text>
        <Text style={styles.cfUnit}>명 참여</Text>
        {today > 0 && <Text style={styles.cfToday}>오늘 +{today}</Text>}
      </View>
      {bars && bars.some((value) => value > 0) && <Sparkbars bars={bars} />}
    </View>
    {(quotes.length > 0 || !!discussion.description) && <View style={styles.cfQuotes}>
      {quotes.map((quote) => <View key={quote.stance} style={styles.cfQuote}>
        <Text style={[styles.cfSide, { color: StanceColors[quote.stance].text }]}>{quote.stance === 'PRO' ? '찬성' : '반대'}</Text>
        <Text numberOfLines={1} style={styles.cfQuoteText}>{quote.content}</Text>
      </View>)}
      {quotes.length === 0 && !!discussion.description && <Text numberOfLines={2} style={styles.cfQuoteText}>{discussion.description}</Text>}
    </View>}
  </PressScale>;
}

// 최근에 끝난 끝장토론 한 개의 결과. 찬반 비율은 끝난 토론에서만 보여 준다(진행 중 비공개 규칙).
function RecentResult({ divider }: { divider?: ReactNode }) {
  const loader = useCallback(async () => {
    if (dataSource !== 'api' || !gateway.getResults) return null;
    const page = await getPublicDebates({ status: 'CLOSED', kind: 'ENDLESS' });
    const debate = page.data.debates[0];
    if (!debate) return null;
    const result = await gateway.getResults(String(debate.id)).catch(() => null);
    return result && result.total > 0 ? { debate, result } : null;
  }, []);
  const { resource } = useFocusResource(loader);
  if (resource.status !== 'success' || !resource.data) return null;
  const { debate, result } = resource.data;
  const pct = (value: number) => Math.round((value / result.total) * 100);
  const sides = (['PRO', 'CON', 'NEUTRAL'] as const).filter((side) => result.final[side] > 0);
  const lead = sides.reduce((a, b) => result.final[a] >= result.final[b] ? a : b, sides[0]);
  return <View style={styles.resultBlock}>
    {divider}
    <View style={styles.sectionHead}><Text accessibilityRole="header" style={styles.heading}>최근 끝난 토론</Text></View>
    <PressScale accessibilityRole="button" accessibilityLabel={`${debate.title} 결과`} onPress={() => router.navigate({ pathname: '/discussions/[id]/results', params: { id: String(debate.id) } })}
      style={styles.resultCard}>
      <Text numberOfLines={2} style={styles.resultTitle}>{debate.title}</Text>
      <View style={styles.resultBar}>
        {sides.map((side) => <View key={side} style={{ flex: result.final[side], backgroundColor: side === lead ? StanceColors[side].text : StanceColors[side].bar }} />)}
      </View>
      <View style={styles.resultLegend}>
        {sides.map((side) => <Text key={side} style={[styles.resultPct, { color: StanceColors[side].text }, side === lead && styles.resultLead]}>
          {side === 'PRO' ? '찬성' : side === 'CON' ? '반대' : '유보'} {pct(result.final[side])}%</Text>)}
        <Text style={styles.resultMeta}>{result.total}명</Text>
      </View>
    </PressScale>
  </View>;
}

function FeaturedDebate({ discussion, flat = false, fill = false, compact = false, spark = false }: { discussion: Discussion; flat?: boolean; fill?: boolean; compact?: boolean; spark?: boolean }) {
  // 서버가 홈 응답에 양쪽 대표 한마디를 같이 주면(topQuotes) 따로 묻지 않는다.
  const given: Quote[] | undefined = discussion.topQuotes?.map((quote) => ({ stance: quote.stance, content: quote.content, authorName: '' }));
  const [loaded, setLoaded] = useState<Quote[]>([]);
  useEffect(() => {
    if (given) return;
    let alive = true;
    void loadQuotes(String(discussion.id)).then((items) => { if (alive) setLoaded(items); });
    return () => { alive = false; };
  }, [discussion.id, given]);
  // 내용이 빈 대표 의견은 줄째 숨긴다(빈 '찬성' 줄 방지).
  const quotes = (given ?? loaded).filter((quote) => quote.content?.trim());
  if (compact) return <CompactFeatured discussion={discussion} quotes={quotes} spark={spark} />;
  return <Pressable accessibilityRole="button" accessibilityLabel={discussion.title} onPress={() => openDiscussion(discussion)}
    style={({ pressed }) => [styles.featured, flat && styles.featuredFlat, fill && styles.featuredFill, pressed && styles.pressed]}>
    <StatusSign closed={discussion.status === 'CLOSED'} category={discussion.category} extra={[`손님 ${discussion.participants}명`, timeLeft(discussion.endsAt)]} />
    <Text style={styles.featuredTitle}>{discussion.title}</Text>
    {quotes.length === 0 && !!discussion.description && <Text numberOfLines={3} style={styles.featuredBody}>{discussion.description}</Text>}
    {quotes.map((quote) => {
      const right = quote.stance === 'CON';
      return <View key={quote.stance} style={[styles.quoteRow, right && styles.quoteRowRight]}>
        <AnonAvatar authorName={quote.authorName} anonymousNo={quote.anonymousNo} size={28} />
        <View style={[styles.quoteCol, right && styles.quoteColRight]}>
          <Text style={[styles.quoteLabel, { color: StanceColors[quote.stance].text }]}>
            {quote.stance === 'PRO' ? '찬성' : '반대'}  {displayName(quote.authorName, quote.anonymousNo)}
          </Text>
          <View style={[styles.bubble, { backgroundColor: StanceColors[quote.stance].tint }, right ? styles.bubbleRight : styles.bubbleLeft]}>
            <Text numberOfLines={3} style={styles.quoteText}>{quote.content}</Text>
          </View>
        </View>
      </View>;
    })}
    {fill && <View style={styles.spacer} />}
    <View style={styles.more}><Text style={styles.moreText}>대화 보러 가기</Text><Icon name="right" size={16} strokeWidth={2} /></View>
  </Pressable>;
}

export default function HomeScreen() {
  const { revision } = useSession();
  const loader = useCallback(() => withAuthRevision(revision, async () => {
    // 간단토론 목록을 못 불러와도 끝장토론 홈은 보이게 한다.
    const [feed, quick] = await Promise.all([getHomeFeed(), getQuickDebates().catch(() => [] as Discussion[])]);
    const endless = (items: Discussion[]) => items.filter((item) => item.kind !== '간단토론');
    const popular = endless(feed.popular);
    const seen = new Set(popular.map((item) => String(item.id)));
    return { popular, recommended: endless(feed.recommended).filter((item) => !seen.has(String(item.id))), quick };
  }), [revision]);
  const { resource, reload: retry } = useFocusResource(loader);
  // 간단토론은 2개까지만 보이고 나머지는 펼쳐서 본다.
  const [showAllQuick, setShowAllQuick] = useState(false);
  // PC(가로 태블릿 포함): 회색 바탕 위에 패널 여러 개. 휴대폰은 한 열 화면.
  const wide = useWide();
  const tablet = useTablet();
  const search = <View style={styles.headerIcons}>
    <HomeBell />
    <Pressable accessibilityRole="button" accessibilityLabel="토론 검색" hitSlop={8}
      onPress={() => router.navigate({ pathname: '/explore', params: { focus: String(Date.now()) } })} style={styles.iconButton}><Icon name="search" /></Pressable>
  </View>;
  const states = <>
    {resource.status === 'loading' && <ResourceState kind="loading" />}
    {resource.status === 'error' && <ResourceState kind="error" message={resource.error.message} onRetry={retry} />}
  </>;
  const emptyState = <View style={styles.empty}>
    <Text style={styles.emptyTitle}>아직 문 연 끝장토론이 없어요</Text>
    <Pressable accessibilityRole="button" onPress={() => router.navigate('/discussions/create')} style={styles.emptyButton}>
      <Text style={styles.emptyButtonText}>토론 열기</Text>
    </Pressable>
  </View>;
  // 홈의 목록은 끝장토론이라 '전체보기'도 끝장토론만 거른 목록으로 연다.
  const allLink = <Pressable accessibilityRole="button" onPress={() => router.navigate({ pathname: '/discussions', params: { kind: 'ENDLESS' } })} hitSlop={6}>
    <Text style={styles.link}>전체보기</Text>
  </Pressable>;
  const data = resource.status === 'success' ? resource.data : null;
  const first = data?.popular[0];

  // PC(가로 태블릿 포함): 토스증권 구성. 위쪽 가로 메뉴는 AppShell이 그린다.
  // 웹은 위쪽 메뉴(TopNav)가 머리 역할을 한다. 앱(가로 태블릿)은 로고·알림·검색 머리를 그대로 둔다.
  if (wide) return <SafeAreaView style={styles.wideSafe} edges={Platform.OS === 'web' ? ['left', 'right'] : ['top', 'left', 'right']}>
    {Platform.OS !== 'web' && <ScreenHeader title="영업중" brand right={search} />}
    {data ? <PcHome popular={data.popular} /> : <View style={styles.panel}>{resource.status === 'error' && <HomeAnnouncement />}{states}</View>}
  </SafeAreaView>;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={[styles.frame, tablet && styles.frameTablet]}>
        <ScreenHeader title="영업중" brand right={search} />
        <ScrollView contentContainerStyle={styles.content}>
          <HomeAnnouncement />
          {states}
          {data && <>
            {/* 홈의 중심은 끝장토론: 손님 많은 토론을 옆으로 넘겨 보고, 바로 아래에 간단토론(있을 때)과 관심 주제 추천을 둔다. */}
            {!first && emptyState}
            {first && <>
              <View style={styles.sectionHeadTop}>
                <Text accessibilityRole="header" style={styles.heading}>손님 많은 토론</Text>{allLink}
              </View>
              <FeaturedCarousel items={data.popular.slice(0, CAROUSEL_MAX)} />
            </>}
            {tablet ? <View style={styles.twoCol}>
              {data.recommended.length > 0 && <View style={styles.col}>
                <View style={styles.sectionHead}><Text accessibilityRole="header" style={styles.heading}>관심 주제에서 고른 토론</Text></View>
                {data.recommended.slice(0, 4).map((item, i) => <CompactDebateRow key={item.id} discussion={item} first={i === 0} />)}
              </View>}
              {data.popular.length > CAROUSEL_MAX && <View style={styles.col}>
                <View style={styles.sectionHead}><Text accessibilityRole="header" style={styles.heading}>더 많은 끝장토론</Text>{allLink}</View>
                {data.popular.slice(CAROUSEL_MAX, CAROUSEL_MAX + 5).map((item, i) => <CompactDebateRow key={item.id} discussion={item} first={i === 0} />)}
              </View>}
            </View> : null}
            {tablet && <>
            {/* 간단토론은 관심 주제와 더 많은 끝장토론 사이에 작게 둔다. */}
            {data.quick.length > 0 && <View style={styles.divider} />}
            {data.quick.length > 0 && <View style={styles.quickStrip}>
              <View style={styles.blockHead}>
                <Text accessibilityRole="header" style={styles.headingSmall}>지금 열린 간단토론</Text>
              </View>
              <QuickDebateList items={showAllQuick ? data.quick : data.quick.slice(0, 2)} empty="compact" small />
              {data.quick.length > 2 && <Pressable accessibilityRole="button" onPress={() => setShowAllQuick((v) => !v)} style={styles.quickMore}>
                <Text style={styles.quickMoreText}>{showAllQuick ? '접기' : `간단토론 ${data.quick.length - 2}개 더 보기`}</Text>
              </Pressable>}
            </View>}
            </>}
            {!tablet && <>
            {data.recommended.length > 0 && <View style={styles.divider} />}
            {data.recommended.length > 0 && <View style={styles.sectionHead}>
              <Text accessibilityRole="header" style={styles.heading}>관심 주제에서 고른 토론</Text>
            </View>}
            {data.recommended.length > 0 && <View>
              {data.recommended.slice(0, 4).map((item, i) => <CompactDebateRow key={item.id} discussion={item} first={i === 0} />)}
            </View>}
            {/* 간단토론은 관심 주제와 더 많은 끝장토론 사이에 작게 둔다. */}
            {data.quick.length > 0 && <View style={styles.divider} />}
            {data.quick.length > 0 && <View style={styles.quickStrip}>
              <View style={styles.blockHead}>
                <Text accessibilityRole="header" style={styles.headingSmall}>지금 열린 간단토론</Text>
              </View>
              <QuickDebateList items={showAllQuick ? data.quick : data.quick.slice(0, 2)} empty="compact" small />
              {data.quick.length > 2 && <Pressable accessibilityRole="button" onPress={() => setShowAllQuick((v) => !v)} style={styles.quickMore}>
                <Text style={styles.quickMoreText}>{showAllQuick ? '접기' : `간단토론 ${data.quick.length - 2}개 더 보기`}</Text>
              </Pressable>}
            </View>}
            {data.popular.length > CAROUSEL_MAX && <>
              <View style={styles.divider} />
              <View style={styles.sectionHead}>
                <Text accessibilityRole="header" style={styles.heading}>더 많은 끝장토론</Text>{allLink}
              </View>
              <View>
                {data.popular.slice(CAROUSEL_MAX, CAROUSEL_MAX + 5).map((item, i) => <CompactDebateRow key={item.id} discussion={item} first={i === 0} />)}
              </View>
            </>}
            </>}
            <RecentResult divider={<View style={styles.divider} />} />
            <HomeStories divider={<View style={styles.divider} />} />
          </>}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}
// 안 읽은 알림이 있으면 종 위에 숫자를 단다. 로그인하지 않았거나 실패하면 종만 보인다.
function HomeBell() {
  const { profile, revision } = useSession();
  const loader = useCallback(async () => profile && dataSource === 'api' ? (await getNotifications({ unreadOnly: true })).unreadCount : 0, [profile, revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const { resource } = useFocusResource(loader);
  if (!profile) return null;
  const unread = resource.status === 'success' ? resource.data : 0;
  return <Pressable accessibilityRole="button" accessibilityLabel={unread ? `알림, 안 읽은 알림 ${unread}개` : '알림'} hitSlop={8}
    onPress={() => router.navigate('/account/notifications')} style={styles.iconButton}>
    <Icon name="bell" />
    {unread > 0 && <View style={styles.badge}><Text style={styles.badgeText}>{unread > 99 ? '99+' : unread}</Text></View>}
  </Pressable>;
}

const styles = StyleSheet.create({
  headerIcons: { flexDirection: 'row', alignItems: 'center' },
  badge: { position: 'absolute', top: 6, right: 4, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: AppColors.alert, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: AppColors.onPrimary, fontSize: 11, lineHeight: 14, fontWeight: '800' },
  listCard: { ...AppSurfaces.card, paddingVertical: 0, gap: 0 },
  cfCard: { ...AppSurfaces.card, padding: 18, gap: 10 },
  cfMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cfTime: { ...AppTypography.caption, fontWeight: '600', color: AppColors.textSecondary },
  cfTitle: { ...AppTypography.title, fontSize: 20, lineHeight: 28, color: AppColors.text },
  cfStatRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  cfStat: { flexDirection: 'row', alignItems: 'baseline', gap: 4, flexShrink: 1 },
  cfNumber: { fontSize: 36, lineHeight: 42, fontWeight: '900', letterSpacing: -1, color: AppColors.text, fontVariant: ['tabular-nums'] },
  cfUnit: { ...AppTypography.label, fontSize: 14, color: AppColors.textSecondary },
  cfToday: { ...AppTypography.caption, fontSize: 12, fontWeight: '800', color: AppColors.text, backgroundColor: AppColors.accentSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden', marginLeft: 4 },
  spark: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 32 },
  sparkBar: { width: 6, borderRadius: 3, backgroundColor: AppColors.border },
  sparkToday: { backgroundColor: AppColors.accent },
  cfQuotes: { paddingTop: 10, gap: 8, borderTopWidth: 1, borderTopColor: AppColors.border },
  cfQuote: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cfSide: { ...AppTypography.caption, fontSize: 12, fontWeight: '800', width: 28 },
  resultBlock: { gap: AppSpacing.sm },
  resultCard: { ...AppSurfaces.card, backgroundColor: AppColors.soft, borderWidth: 0, gap: 10 },
  resultTitle: { ...AppTypography.rowTitle, color: AppColors.text },
  resultBar: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', gap: 2 },
  resultLegend: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  resultPct: { ...AppTypography.caption, fontWeight: '600' },
  resultLead: { fontWeight: '900' },
  resultMeta: { ...AppTypography.caption, color: AppColors.textSecondary, marginLeft: 'auto' },
  cfQuoteText: { ...AppTypography.body, fontSize: 14, color: AppColors.text, flex: 1 },
  safeArea: { flex: 1, backgroundColor: AppColors.surface },
  frame: { flex: 1, backgroundColor: AppColors.background, width: '100%', maxWidth: AppLayout.maxWidth, alignSelf: 'center' },
  frameTablet: { maxWidth: 960 },
  twoCol: { flexDirection: 'row', gap: AppSpacing.xl, alignItems: 'flex-start' },
  col: { flex: 1, minWidth: 0 },
  content: { paddingHorizontal: AppSpacing.xl, paddingTop: AppSpacing.xs, paddingBottom: AppSpacing.xl * 2, gap: AppSpacing.md },
  iconButton: { minWidth: AppLayout.touchTarget, minHeight: AppLayout.touchTarget, alignItems: 'center', justifyContent: 'center' },
  featured: { ...AppSurfaces.card, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 20, gap: 14 },
  featuredFlat: { borderWidth: 0, borderRadius: 20, paddingHorizontal: 28, paddingVertical: 26 },
  featuredFill: { flex: 1 },
  spacer: { flex: 1 },
  carousel: { marginHorizontal: -EDGE, gap: AppSpacing.sm },
  carouselTrack: { paddingHorizontal: EDGE, gap: CAROUSEL_GAP },
  // 웹: 브라우저의 스크롤 스냅으로 카드 단위로 멈추게 한다(앱은 snapToInterval).
  snapWeb: { scrollSnapType: 'x mandatory', scrollPaddingLeft: EDGE } as object,
  snapItem: { scrollSnapAlign: 'start' } as object,
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: AppColors.border },
  dotActive: { width: 18, backgroundColor: AppColors.text },
  sectionHeadTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wideSafe: { flex: 1, backgroundColor: AppColors.canvas },
  canvas: { paddingHorizontal: 32, paddingBottom: 40, alignItems: 'center' },
  wideInner: { width: '100%', maxWidth: WideLayout.maxWidth, gap: 8 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: WideLayout.gap },
  wideMain: { flex: 1, minWidth: 0, gap: WideLayout.gap },
  aside: { width: WideLayout.panelWidth, gap: WideLayout.gap },
  panel: { ...PanelSurface, gap: 0 },
  wideTitle: { ...AppTypography.title, fontSize: 24, color: AppColors.text, paddingTop: 4 },
  quickStrip: { gap: AppSpacing.xs },
  blockHead: { flexDirection: 'row', alignItems: 'baseline', gap: AppSpacing.sm },
  quickMore: { alignSelf: 'flex-start', paddingVertical: 6, minHeight: AppLayout.touchTarget, justifyContent: 'center' },
  quickMoreText: { ...AppTypography.caption, fontSize: 14, fontWeight: '600', color: AppColors.text },

  featuredTitle: { ...AppTypography.title, fontSize: 22, lineHeight: 30, color: AppColors.text },
  featuredBody: { ...AppTypography.body, color: AppColors.textSecondary },
  quoteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: AppSpacing.sm },
  quoteRowRight: { flexDirection: 'row-reverse' },
  quoteCol: { flex: 1, gap: 5, alignItems: 'flex-start' },
  quoteColRight: { alignItems: 'flex-end' },
  quoteLabel: { ...AppTypography.caption, fontWeight: '700' },
  bubble: { borderRadius: AppRadius.bubble, paddingHorizontal: 14, paddingVertical: 11, maxWidth: '92%' },
  bubbleLeft: { borderTopLeftRadius: 4 },
  bubbleRight: { borderTopRightRadius: 4 },
  quoteText: { ...AppTypography.body, fontWeight: '500', color: AppColors.text },
  more: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start' },
  moreText: { ...AppTypography.label, fontSize: 14, color: AppColors.text },
  // 홈 섹션 사이 구분선: 탐색 목록의 항목 구분선과 같은 색·굵기.
  headingSmall: { ...AppTypography.label, fontWeight: '700', color: AppColors.textSecondary },
  divider: { height: 1, backgroundColor: AppColors.border, marginTop: AppSpacing.md },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: AppSpacing.sm },
  heading: { ...AppTypography.heading, fontSize: 19, color: AppColors.text },
  link: { ...AppTypography.caption, fontSize: 14, fontWeight: '500', color: AppColors.textSecondary },
  empty: { paddingVertical: AppSpacing.xl * 2, alignItems: 'center', gap: AppSpacing.sm },
  emptyTitle: { ...AppTypography.heading, color: AppColors.text },
  emptyBody: { ...AppTypography.body, color: AppColors.textSecondary },
  emptyButton: { marginTop: AppSpacing.sm, paddingHorizontal: AppSpacing.xl, minHeight: 52, borderRadius: 14,
    backgroundColor: AppColors.primary, alignItems: 'center', justifyContent: 'center' },
  emptyButtonText: { ...AppTypography.label, color: AppColors.surface },
  pressed: { opacity: 0.6 },
});
