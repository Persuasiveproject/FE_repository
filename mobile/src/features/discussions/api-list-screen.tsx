import type React from 'react';
import { router, useFocusEffect, useLocalSearchParams, usePathname } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DiscussionCard } from '@/components/discussion-card';
import { ResourceContent } from '@/components/resource-content';
import { ResourceState } from '@/components/resource-state';
import { TextTabs } from '@/components/ui/text-tabs';
import { ChipGrid } from '@/components/ui/chip-grid';
import { Icon } from '@/components/ui/icon';
import { PressScale } from '@/components/ui/press-scale';
import { Segmented } from '@/components/ui/segmented';
import { Sheet } from '@/components/ui/sheet';
import { ScreenHeader } from '@/components/screen-header';
import { AppButton } from '@/components/ui/app-button';
import { ErrorNotice } from '@/components/ui/content-blocks';
import { AppColors, AppControl, AppLayout, AppSpacing, AppTypography, PanelSurface, WideLayout } from '@/constants/theme';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { useMutation } from '@/hooks/use-mutation';
import { appendDebatePage, getPublicCategories, getPublicDebates, toDiscussion } from '@/services/public-api';
import type { CategoryDto, PublicDebatesQuery, PublicDebatesResponse } from '@/types/api';
import { CategoryFilter } from './category-filter';
import { PopularPanel } from '@/components/side-panel';
import { useTablet, useWide } from '@/hooks/use-wide';
import { DebateTile, TwoColumns } from '@/components/debate-tile';
import { HomeStories } from '@/features/stories/story-parts';

// 기존 데모 목록의 카드·필터 스타일을 사용하고 데이터 조회만 서버에 연결합니다.
type ListHeader = { title?: string; back?: boolean };

// 주제 고르기: 버튼 하나 → 아래에서 올라오는 창의 3열 격자. 고르면 버튼 글자가 바뀌고 ✕로 전체로 돌아간다.
function TopicPicker({ categories, value, onChange }: { categories: CategoryDto[]; value: string; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const current = categories.find((item) => item.id === value);
  return <>
    <View style={styles.topicRow}>
      <PressScale accessibilityRole="button" accessibilityLabel={`주제 고르기, 지금 ${current?.name ?? '전체'}`} onPress={() => setOpen(true)} style={[styles.topicButton, !!current && styles.topicOn]}>
        <Text style={[styles.topicLabel, !!current && styles.topicLabelOn]}>주제 · {current?.name ?? '전체'}</Text>
        <Icon name="down" size={16} color={current ? AppColors.onPrimary : AppColors.text} strokeWidth={2.2} />
      </PressScale>
      {!!current && <Pressable accessibilityRole="button" accessibilityLabel="주제 고르기 지우기" hitSlop={8} onPress={() => onChange('')} style={styles.topicClear}>
        <Icon name="close" size={18} color={AppColors.textSecondary} strokeWidth={2.2} />
      </Pressable>}
    </View>
    <Sheet visible={open} title="주제" onClose={() => setOpen(false)}>
      <ChipGrid items={['전체', ...categories.map((item) => item.name)]} selected={[current?.name ?? '전체']}
        onToggle={(name) => { onChange(name === '전체' ? '' : categories.find((item) => item.name === name)?.id ?? ''); setOpen(false); }} />
    </Sheet>
  </>;
}

export default function ApiListScreen({ title = '토론 목록', back = true }: ListHeader) {
  const path = usePathname();
  const params = useLocalSearchParams<{ kind?: string; query?: string; focus?: string }>();
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  // 홈의 검색 아이콘으로 들어오면 검색창에 바로 커서를 둔다.
  useEffect(() => {
    if (!params.focus) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 250);
    return () => clearTimeout(timer);
  }, [params.focus]);
  const routeKind = params.kind === 'ENDLESS' || params.kind === 'QUICK' ? params.kind : 'ALL';
  const routeQuery = (typeof params.query === 'string' ? params.query : '').trim().slice(0, 100);
  const [kind, setKind] = useState<Kind>(routeKind);
  const [query, setQuery] = useState(routeQuery);
  const [search, setSearch] = useState(routeQuery);
  // 같은 화면에서 상단 검색을 다시 하거나 검색어를 비워도 이전 결과를 먼저 조회하지 않는다.
  const [previous, setPrevious] = useState({ routeQuery, routeKind });
  if (previous.routeQuery !== routeQuery || previous.routeKind !== routeKind) {
    setPrevious({ routeQuery, routeKind });
    if (previous.routeQuery !== routeQuery) {
      if (query.trim() !== routeQuery) setQuery(routeQuery);
      setSearch(routeQuery);
    }
    if (previous.routeKind !== routeKind) setKind(routeKind);
  }
  const [categoryId, setCategoryId] = useState('');
  const [status, setStatus] = useState<'OPEN' | 'CLOSED'>('OPEN');
  const loader = useCallback(() => getPublicCategories(), []);
  const { resource, reload } = useFocusResource(loader);
  useFocusEffect(useCallback(() => {
    const timer = setTimeout(() => {
      const next = query.trim();
      setSearch(next);
      // 목록에서 검색어를 편집한 뒤에도 위쪽 검색창에서 이전 단어를 다시 검색할 수 있다.
      if (path === '/discussions' && next !== routeQuery) router.setParams({ query: next || undefined });
    }, 300);
    return () => clearTimeout(timer);
  }, [path, query, routeQuery]));
  const wide = useWide();
  const tablet = useTablet();
  return <SafeAreaView style={[styles.screen, wide && styles.screenWide]}>
    <View style={[styles.frame, wide && styles.frameWide, tablet && styles.frameTablet]}>
      <ScreenHeader title={title} back={back} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, wide && styles.contentWide]}>
        <View style={[styles.main, wide && styles.mainWide]}>
        <TextInput ref={inputRef} accessibilityLabel="토론 검색" placeholder="어떤 이야기가 궁금하세요?"
          placeholderTextColor={AppColors.textFaint} value={query} onChangeText={setQuery}
          maxLength={100} returnKeyType="search" style={styles.input} />
        <ResourceContent resource={resource} reload={reload}>{(categories) => wide ? <View style={styles.split}>
          <CategoryFilter value={categoryId} onChange={setCategoryId}
            options={[{ value: '', label: '전체' }, ...categories.map((item) => ({ value: item.id, label: item.name }))]} />
          <View style={styles.results}>
            <View style={styles.tabsRow}>
              <TextTabs value={status} onChange={setStatus} options={[{ value: 'OPEN', label: '문 연 토론' }, { value: 'CLOSED', label: '문 닫은 토론' }]} />
              <TextTabs value={kind} onChange={setKind} options={[{ value: 'ALL', label: '전체' }, { value: 'ENDLESS', label: '끝장' }, { value: 'QUICK', label: '간단' }]} />
            </View>
            {status === 'CLOSED' && !search && <HomeStories limit={3} style={styles.stories} />}
            <ApiResults key={JSON.stringify([search, categoryId, status, kind])} categories={categories} search={search} categoryId={categoryId} status={status} kind={kind}
              onCategory={setCategoryId} />
          </View>
        </View> : <View style={styles.results}>
          {/* 휴대폰: 주제 띠 한 줄 + 상태·방식 띠 한 줄, 목록은 화면 폭 전체 */}
          <View style={tablet ? styles.filterRow : styles.filterCol}>
          <View style={tablet ? styles.grow : undefined}><Segmented value={`${status}/${kind}`} onChange={(value) => { const [nextStatus, nextKind] = value.split('/'); setStatus(nextStatus as 'OPEN' | 'CLOSED'); setKind(nextKind as Kind); }}
            options={[{ value: 'OPEN/ALL', label: '문 연' }, { value: 'OPEN/ENDLESS', label: '끝장' }, { value: 'OPEN/QUICK', label: '간단' }, { value: 'CLOSED/ALL', label: '문 닫은' }]} /></View>
          <TopicPicker categories={categories} value={categoryId} onChange={setCategoryId} />
          </View>
          {status === 'CLOSED' && !search && <HomeStories limit={3} style={styles.stories} />}
          <ApiResults key={JSON.stringify([search, categoryId, status, kind])} categories={categories} search={search} categoryId={categoryId} status={status} kind={kind}
            onCategory={setCategoryId} />
        </View>}</ResourceContent>
        </View>
        {wide && <PopularPanel />}
      </ScrollView>
    </View>
  </SafeAreaView>;
}

type Kind = 'ALL' | 'ENDLESS' | 'QUICK';
function ApiResults({ categories, search, categoryId, status, kind, onCategory }: { categories: CategoryDto[]; search: string; categoryId: string; status: 'OPEN' | 'CLOSED'; kind: Kind; onCategory: (id: string) => void }) {
  const sequence = useRef(0);
  const loader = useCallback(async () => {
    const number = ++sequence.current;
    const page = await getPublicDebates({ query: search, categoryId: categoryId || undefined, status, kind: kind === 'ALL' ? undefined : kind });
    return { page, number };
  }, [search, categoryId, status, kind]);
  const { resource, reload } = useFocusResource(loader);
  return <ResourceContent resource={resource} reload={reload}>{({ page, number }) =>
    // 재조회나 필터 변경 때 이전 페이지의 항목·cursor·오류를 함께 초기화합니다.
    <LoadedResults key={number} firstPage={page} categories={categories} query={{ query: search, categoryId: categoryId || undefined, status, kind: kind === 'ALL' ? undefined : kind }} onCategory={onCategory} />
  }</ResourceContent>;
}

function LoadedResults({ firstPage, categories, query, onCategory }: { firstPage: PublicDebatesResponse; categories: CategoryDto[]; query: PublicDebatesQuery; onCategory: (id: string) => void }) {
  const [items, setItems] = useState(firstPage.data.debates);
  const [cursor, setCursor] = useState(firstPage.meta.nextCursor);
  const requested = useRef<string[]>([]);
  const mutation = useMutation();
  const tablet = useTablet();
  return <>
    {items.length === 0 && <EmptyResults categories={categories} query={query} />}
    {/* 세로 태블릿: 같은 높이에 두 배가 보이도록 카드 두 열 */}
    {tablet ? <TwoColumns items={items} keyOf={(item) => item.id} render={(item) => <DebateTile discussion={toDiscussion(item, categories)} />} />
      : items.map((item) => <DiscussionCard key={item.id} discussion={toDiscussion(item, categories)}
      onCategoryPress={item.categoryId !== query.categoryId ? () => onCategory(item.categoryId) : undefined}
      onPress={() => router.navigate({ pathname: '/discussions/[id]', params: { id: item.id } })} />)}
    <ErrorNotice message={mutation.error} />
    {cursor !== null && <AppButton label={mutation.error ? '다음 페이지 다시 시도' : '토론 더 보기'} loading={mutation.pending}
      onPress={() => {
        const next = cursor;
        void mutation.run(async () => {
          const page = await getPublicDebates({ ...query, cursor: next });
          const combined = appendDebatePage(items, page, [...requested.current, next]);
          return { page, combined };
        }, ({ page, combined }) => {
          requested.current.push(next); setItems(combined); setCursor(page.meta.nextCursor);
        });
      }} />}
  </>;
}

// 결과가 없을 때 이유를 말하고, 고른 주제로 바로 토론을 열 수 있게 잇는다.
function EmptyResults({ categories, query }: { categories: CategoryDto[]; query: PublicDebatesQuery }) {
  const category = categories.find((item) => item.id === query.categoryId)?.name;
  const closed = query.status === 'CLOSED';
  const message = query.query ? `'${query.query}'에 맞는 ${closed ? '문 닫은 ' : ''}토론이 없어요.`
    : category ? `${category} 주제는 아직 ${closed ? '문 닫은' : '문 연'} 토론이 없어요.`
    : `아직 ${closed ? '문 닫은' : '문 연'} 토론이 없어요.`;
  return <View style={styles.empty}>
    <ResourceState kind="empty" message={message} />
    {!closed && <AppButton variant="primary" label={category ? `${category} 주제로 토론 열기` : '토론 열기'}
      onPress={() => router.navigate({ pathname: '/discussions/create', params: category ? { category } : {} })} />}
  </View>;
}

const styles = StyleSheet.create({
  stories: { paddingVertical: 8, marginBottom: 8 },
  topicRow: { flexDirection: 'row', alignItems: 'center', gap: AppSpacing.sm },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: AppSpacing.sm },
  filterCol: { gap: AppSpacing.lg },
  grow: { flex: 1 },
  topicButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: AppControl.chipHeight, paddingHorizontal: 16, borderRadius: AppControl.radius, backgroundColor: AppColors.soft },
  topicOn: { backgroundColor: AppColors.primary },
  topicLabel: { ...AppTypography.label, fontSize: 14, fontWeight: '700', color: AppColors.text },
  topicLabelOn: { color: AppColors.onPrimary },
  topicClear: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  tabsRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: AppSpacing.sm },
  empty: { gap: AppSpacing.sm },
  screen: { flex: 1, backgroundColor: AppColors.surface },
  frame: { flex: 1, backgroundColor: AppColors.background, width: '100%', maxWidth: AppLayout.maxWidth, alignSelf: 'center', gap: AppSpacing.xs },
  frameTablet: { maxWidth: 960 },
  content: { padding: AppSpacing.xl, gap: AppSpacing.lg },
  input: { ...AppTypography.body, color: AppColors.text, minHeight: AppControl.height, borderRadius: AppControl.radius, paddingHorizontal: AppSpacing.xl, backgroundColor: AppColors.soft },
  // 왼쪽 카테고리 목록과 오른쪽 토론 목록으로 나눈다.
  // PC: 회색 바탕 위에 목록 패널과 오른쪽 '손님 많은 토론' 패널
  screenWide: { backgroundColor: AppColors.canvas },
  frameWide: { maxWidth: WideLayout.maxWidth + 64, backgroundColor: 'transparent', paddingHorizontal: 32 },
  contentWide: { flexDirection: 'row', alignItems: 'flex-start', gap: WideLayout.gap, paddingHorizontal: 0, paddingTop: 0, paddingBottom: 40 },
  mainWide: { ...PanelSurface, gap: AppSpacing.lg },
  main: { flex: 1, minWidth: 0, gap: AppSpacing.lg },
  split: { flexDirection: 'row', alignItems: 'flex-start', gap: AppSpacing.md },
  results: { flex: 1, minWidth: 0, gap: AppSpacing.lg },
  option: { flex: 1 },
});
