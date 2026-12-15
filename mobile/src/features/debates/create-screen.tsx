import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, withTiming } from 'react-native-reanimated';
import { ChipGrid } from '@/components/ui/chip-grid';
import { Dialog } from '@/components/ui/dialog';
import { haptic } from '@/components/ui/haptics';
import { PressScale } from '@/components/ui/press-scale';
import { Sheet } from '@/components/ui/sheet';
import { DiscussionCard } from '@/components/discussion-card';
import { Page } from '@/components/page';
import { RequireSession } from '@/components/require-session';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { ErrorNotice, Notice } from '@/components/ui/content-blocks';
import { FormField } from '@/components/ui/form-field';
import { Icon } from '@/components/ui/icon';
import { AppColors, AppControl, AppSpacing, AppTypography } from '@/constants/theme';
import { CONTENT_LIMITS, CREATE_CATEGORIES, LIMITS, validateDebate } from '@/features/core/rules';
import { useSession } from '@/features/session/session-provider';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { useMutation } from '@/hooks/use-mutation';
import { useTablet, useWide } from '@/hooks/use-wide';
import { withAuthRevision } from '@/services/basic-auth';
import { dataSource, gateway } from '@/services/gateway';
import { getPublicCategories } from '@/services/public-api';
import type { CreateDebateInput, SavedDraft } from '@/types/core';
import { SimilarDebates } from './similar-debates';

// 토론 만들기: 먼저 종류(간단·끝장)를 고르고, 종류마다 다른 순서로 쓴다.
// 간단토론: 종류 → 주제·질문·짧은 설명·시간(한 화면) → 미리보기
// 끝장토론: 종류 → 주제·질문 → 설명(넓은 칸) → 미리보기
type Stage = 'kind' | 'topic' | 'write' | 'preview';
const FLOW: Record<CreateDebateInput['kind'], Stage[]> = { QUICK: ['kind', 'topic', 'preview'], ENDLESS: ['kind', 'topic', 'write', 'preview'] };
// 종류 고르기 카드에 쓰는 내용. 숫자는 CONTENT_LIMITS·FLOW와 같다.
const FLOW_STEPS = [
  ['주제와 질문', '어떤 주제에서 무엇을 물을지 정해요'],
  ['설명', '배경과 쟁점을 1,000자까지 적어요'],
  ['3일 동안 열림', '손님이 찬성·반대·유보를 고르고 의견을 남겨요'],
  ['AI 요약', '양쪽 이야기와 쟁점을 정리해 보여 줘요'],
  ['결과 통계', '문을 닫으면 입장 변화와 최종 선택을 보여 줘요'],
] as const;

function KindPreview() {
  return <View style={styles.kindPreview}>
    <Text style={styles.previewTitle}>끝장토론은 이렇게 흘러가요</Text>
    {FLOW_STEPS.map(([name, text], index) => <View key={name} style={styles.step}>
      <View style={styles.stepRail}>
        <View style={styles.stepDot} />
        {index < FLOW_STEPS.length - 1 && <View style={styles.stepLine} />}
      </View>
      <View style={styles.stepText}>
        <Text style={styles.kindStepName}>{name}</Text>
        <Text style={styles.kindFactValue}>{text}</Text>
      </View>
    </View>)}
  </View>;
}

const KIND_INFO = {
  QUICK: { lead: '가볍게 묻고 바로 결론을 보는 한 판', example: '오늘 점심은 학식이 나을까',
    facts: [['진행', '5~15분 중 고르기'], ['설명', '250자까지, 꼭 적기'], ['단계', '종류 → 주제와 질문 → 미리보기']] },
  ENDLESS: { lead: '근거를 모으며 며칠 동안 이어 가는 토론', example: '시험 대신 팀 과제로 평가할까',
    facts: [['진행', '3일'], ['설명', '1,000자까지'], ['단계', '종류 → 주제와 질문 → 설명 → 미리보기']] },
} as const;
const STAGE_NAME: Record<Stage, string> = { kind: '종류', topic: '주제와 질문', write: '설명', preview: '미리보기' };

export default function CreateScreen() {
  const { revision, profile, ready } = useSession();
  const { draftId, category } = useLocalSearchParams<{ draftId?: string; category?: string }>();
  // 로그인 전에는 안내만 보여 준다(폼과 아래 버튼 영역은 로그인 후에).
  if (!ready || !profile) return <Page title="토론 만들기" demo={false}><RequireSession>{null}</RequireSession></Page>;
  return dataSource === 'api'
    ? <ServerCreateForm key={`${revision}/${draftId ?? 'new'}`} draftId={draftId} initialCategory={category} />
    : <CreateForm initialCategory={category} />;
}

function ServerCreateForm({ draftId, initialCategory }: { draftId?: string; initialCategory?: string }) {
  const { revision } = useSession();
  const loader = useCallback(() => withAuthRevision(revision, async () => {
    const [categories, draft] = await Promise.all([getPublicCategories(), draftId ? gateway.getDraft!(draftId) : Promise.resolve(undefined)]);
    return { categories, draft };
  }), [revision, draftId]);
  const { resource, reload } = useFocusResource(loader);
  if (resource.status !== 'success') return <Page title="토론 만들기" demo={false}><ResourceContent resource={resource} reload={reload}>{() => null}</ResourceContent></Page>;
  const { categories, draft } = resource.data;
  if (!categories.length) return <Page title="토론 만들기" demo={false}><Notice>지금은 토론을 열 수 있는 주제가 없어요.</Notice></Page>;
  return <CreateForm categories={categories.map((item) => item.name)} initialDraft={draft} initialCategory={initialCategory} />;
}

function CreateForm({ categories = [...CREATE_CATEGORIES], initialDraft, initialCategory }: { categories?: string[]; initialDraft?: SavedDraft; initialCategory?: string }) {
  // 태블릿·PC: 왼쪽에 종류 카드, 오른쪽에 끝장토론이 어떻게 진행되는지 미리 보여 준다.
  const tablet = useTablet();
  const wide = useWide();
  const roomy = tablet || wide;
  const [input, setInput] = useState<CreateDebateInput>(initialDraft?.input ?? {
    // 탐색에서 '이 주제로 토론 열기'로 들어오면 그 카테고리를 미리 고른다(목록에 있는 이름만).
    category: initialCategory && categories.includes(initialCategory) ? initialCategory : '', kind: 'QUICK', durationMinutes: 10, title: '', content: '' });
  // 초안을 이어 쓰면 종류는 이미 정해져 있어 다음 단계부터 연다.
  const [stage, setStage] = useState<Stage>(initialDraft ? 'topic' : 'kind');
  const [draftId, setDraftId] = useState(initialDraft?.id);
  const [savedSignature, setSavedSignature] = useState(initialDraft ? JSON.stringify(initialDraft.input) : '');
  const [requestId] = useState(() => `create-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const [draftMenu, setDraftMenu] = useState(false);
  const { profile, refresh } = useSession();
  const mutation = useMutation();
  function patch<K extends keyof CreateDebateInput>(key: K, value: CreateDebateInput[K]) { if (!mutation.pending) setInput((current) => ({ ...current, [key]: value })); }

  const flow = FLOW[input.kind];
  const index = flow.indexOf(stage);
  const go = (next: Stage) => { setStage(next); };
  const limit = CONTENT_LIMITS[input.kind];
  const error = validateDebate(input, categories);
  const coins = profile?.coins;
  const short = dataSource === 'mock' && (coins ?? 0) < LIMITS.cost;
  const signature = JSON.stringify(input);
  const saved = !!draftId && savedSignature === signature;
  const duration = input.kind === 'QUICK' ? `${input.durationMinutes}분` : '3일';
  const kindName = input.kind === 'QUICK' ? '간단토론' : '끝장토론';

  // 쓴 내용이 있는데 저장하지 않은 채 화면을 벗어나면(뒤로·홈·초안 목록) 먼저 묻는다.
  const dirty = (!!input.title.trim() || !!input.content.trim()) && savedSignature !== signature;
  const [leaving, setLeaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const pendingLeave = useRef<null | (() => void)>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(timer); }, []);
  usePreventRemove(dirty && !leaving && dataSource === 'api', ({ repeat }) => { pendingLeave.current = repeat; setConfirming(true); });
  // 가로막았던 이동은 막기를 푼 다음 렌더에서 이어 간다.
  useEffect(() => { if (leaving && pendingLeave.current) { const run = pendingLeave.current; pendingLeave.current = null; run(); } }, [leaving]);
  const leave = (run: () => void) => { if (dirty && dataSource === 'api') { pendingLeave.current = run; setConfirming(true); } else run(); };
  const confirmLeave = () => { setConfirming(false); setLeaving(true); };

  function publish() {
    void mutation.run(async () => {
      const debate = dataSource === 'api' && draftId ? await gateway.publishDraft!(draftId, input) : await gateway.createDebate(input, requestId);
      await refresh();
      return debate;
    }, (debate) => {
      haptic.success();
      setLeaving(true);
      // 만든 사람도 참여자로 들어가야 '참여 중' 목록에 보이고 바로 의견을 쓸 수 있다. 상세를 거쳐 입장 선택으로 보낸다.
      setTimeout(() => {
        router.replace({ pathname: '/discussions/[id]', params: { id: debate.id } });
        if (!debate.membership) router.navigate({ pathname: '/discussions/[id]/join', params: { id: debate.id } });
      }, 0);
    });
  }
  const draftHint = !input.content.trim() && input.title.trim() && input.category ? '설명까지 작성하면 초안을 저장할 수 있어요.' : error;
  function saveDraft(after?: () => void) {
    if (error || saved) return;
    const snapshot = { ...input };
    void mutation.run(() => gateway.saveDraft!(snapshot, requestId, draftId), (draft) => { haptic.success(); setDraftId(draft.id); setSavedSignature(JSON.stringify(snapshot)); after?.(); });
  }
  const openDrafts = () => leave(() => router.navigate('/discussions/drafts'));

  const topicReady = !!input.category && !!input.title.trim() && (input.kind === 'ENDLESS' || (!!input.content.trim() && input.content.length <= limit));
  const next = stage === 'topic' ? {
      label: !input.category ? '주제를 골라 주세요' : !input.title.trim() ? '질문을 적어 주세요'
        : input.kind === 'QUICK' && !input.content.trim() ? '설명을 적어 주세요' : input.kind === 'QUICK' && input.content.length > limit ? `설명을 ${limit}자 안으로` : '다음',
      disabled: !topicReady, onPress: () => go(flow[index + 1]) }
    : stage === 'write' ? { label: !input.content.trim() ? '설명을 적어 주세요' : input.content.length > limit ? `설명을 ${limit.toLocaleString()}자 안으로` : '미리보기', disabled: !!error, onPress: () => go('preview') }
    : { label: `${LIMITS.cost}코인으로 열기`, disabled: !!error || short, onPress: publish };
  // 아래 버튼 줄은 모든 단계에서 같은 자리(화면 맨 아래)·같은 크기다. 종류 고르기 단계에는 카드를 누르면 바로 넘어가 버튼이 없다.
  const footer = stage === 'kind' ? undefined : <>
    {stage === 'preview' && coins != null && <Text style={styles.coinLine}>코인 {coins} → {Math.max(0, coins - LIMITS.cost)}</Text>}
    {short && <Text accessibilityRole="alert" style={styles.warn}>코인이 부족해요.</Text>}
    <ErrorNotice message={mutation.error} />
    <View style={styles.footer}>
      <AppButton flex label="이전" disabled={mutation.pending} onPress={() => go(flow[index - 1])} />
      <AppButton flex label={next.label} variant="primary" disabled={next.disabled || mutation.pending} loading={stage === 'preview' && mutation.pending} onPress={next.onPress} />
    </View>
  </>;
  const headerRight = dataSource === 'api' ? <Pressable accessibilityRole="button" accessibilityLabel="초안" hitSlop={8} onPress={() => setDraftMenu(true)} style={styles.headerIcon}>
    <Icon name="bookmark" size={22} color={AppColors.text} filled={saved} />
  </Pressable> : undefined;

  return <Page title="토론 만들기" demo={false} footer={footer} headerRight={headerRight}>
    <Progress flow={flow} stage={stage} />

    {stage === 'kind' && <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>어떤 토론을 열까요?</Text>
      <View style={roomy ? styles.kindRow : undefined}>
      <View style={[styles.kinds, roomy && styles.flexOne]}>
        {/* 끝장토론을 위에 크게, 간단토론은 아래에 작게(2026-12-03 PM 요청). */}
        <PressScale accessibilityRole="button" accessibilityLabel="끝장토론" onPress={() => { haptic.select(); patch('kind', 'ENDLESS'); go('topic'); }}
          style={[styles.kind, styles.kindMain, input.kind === 'ENDLESS' && !!initialDraft && styles.kindOn]}>
          <View style={styles.kindHead}>
            <Text style={styles.kindName}>끝장토론</Text>
            <Text style={styles.kindBig}>3일</Text>
          </View>
          <Text style={styles.kindLead}>{KIND_INFO.ENDLESS.lead}</Text>
          <View style={styles.kindFacts}>
            {KIND_INFO.ENDLESS.facts.map(([label, value]) => <View key={label} style={styles.kindFactRow}>
              <Text style={styles.kindFactLabel}>{label}</Text><Text style={styles.kindFactValue}>{value}</Text>
            </View>)}
          </View>
          <Text numberOfLines={1} style={styles.kindExample}>예: {KIND_INFO.ENDLESS.example}</Text>
        </PressScale>
        <PressScale accessibilityRole="button" accessibilityLabel="간단토론" onPress={() => { haptic.select(); patch('kind', 'QUICK'); go('topic'); }}
          style={[styles.kind, styles.kindSmall, input.kind === 'QUICK' && !!initialDraft && styles.kindOn]}>
          <View style={styles.flexOne}>
            <Text style={styles.kindNameSmall}>간단토론</Text>
            <Text numberOfLines={1} style={styles.kindFactValue}>{KIND_INFO.QUICK.lead}</Text>
          </View>
          <Text style={styles.kindBigSmall}>5~15분</Text>
        </PressScale>
      </View>
      {roomy && <KindPreview />}
      </View>
    </View>}

    {stage !== 'kind' && <Summary text={stage === 'topic' ? `${kindName} · ${input.kind === 'QUICK' ? '5~15분' : '3일'}` : `${input.category} · ${kindName} · ${duration}`}
      onChange={() => go(stage === 'topic' ? 'kind' : 'topic')} />}

    {stage === 'topic' && <>
      <Field title="주제">
        <ChipGrid items={categories} selected={input.category ? [input.category] : []} onToggle={(value) => { haptic.select(); patch('category', value); }} />
      </Field>
      <FormField label="질문" value={input.title} onChangeText={(value) => patch('title', value)} maxLength={LIMITS.title} counter
        placeholder="예: 시험 대신 팀 과제로 평가할까" />
      <SimilarDebates title={input.title} />
      {input.kind === 'QUICK' && <>
        <FormField label="설명" value={input.content} onChangeText={(value) => patch('content', value)} maxLength={limit} counter multiline
          placeholder="어떤 상황인지 한두 문장으로 적어 주세요." style={{ minHeight: 96 }} />
        <Field title="시간">
          <View style={styles.timeCard}>
            <View style={styles.timeHead}>
              <Text style={styles.timeEnd}>{endTime(now, input.durationMinutes)}에 문 닫아요</Text>
              <Text style={styles.timeValue}>{input.durationMinutes}분</Text>
            </View>
            <DurationSlider value={input.durationMinutes} color={AppColors.primary} disabled={mutation.pending} onChange={(value) => { if (value !== input.durationMinutes) haptic.select(); patch('durationMinutes', value); }} />
          </View>
        </Field>
      </>}
    </>}

    {stage === 'write' && <FormField label="설명" value={input.content} onChangeText={(value) => patch('content', value)} maxLength={limit} counter multiline autoFocus
      placeholder="왜 이 질문을 꺼냈는지, 어떤 점에서 생각이 갈리는지 적어 주세요." style={{ minHeight: 320 }} />}

    {stage === 'preview' && <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>이렇게 보여요</Text>
      <View style={styles.preview}>
        <DiscussionCard discussion={{ id: 'preview', category: input.category, title: input.title.trim(), description: input.content.trim(), participants: 0, opinionCount: 0,
          kind: kindName, status: 'OPEN', endsAt: new Date(now + (input.kind === 'QUICK' ? input.durationMinutes * 60000 : 3 * 86400000)).toISOString() }} onPress={() => undefined} />
      </View>
    </View>}

    <Sheet visible={draftMenu} title="초안" onClose={() => setDraftMenu(false)}>
      {!!draftHint && <Text style={styles.dialogBody}>{draftHint}</Text>}
      <ErrorNotice message={mutation.error} />
      <AppButton label={saved ? '초안 저장됨' : draftId ? '초안 변경 저장' : '초안으로 저장'} variant="primary" disabled={!!error || saved} loading={mutation.pending}
        onPress={() => saveDraft(() => setDraftMenu(false))} />
      <AppButton label="저장한 초안 보기" disabled={mutation.pending} onPress={() => { setDraftMenu(false); openDrafts(); }} />
    </Sheet>
    <Dialog visible={confirming} title="쓰던 내용을 초안으로 저장할까요?" onClose={() => { pendingLeave.current = null; setConfirming(false); }}>
      <Text style={styles.dialogBody}>저장하지 않으면 쓰던 질문과 설명이 사라져요.</Text>
      {!!draftHint && <Text style={styles.dialogBody}>{draftHint}</Text>}
      <ErrorNotice message={mutation.error} />
      <AppButton label="저장하고 나가기" variant="primary" disabled={!!error} loading={mutation.pending} onPress={() => saveDraft(confirmLeave)} />
      <AppButton label="저장하지 않고 나가기" disabled={mutation.pending} onPress={confirmLeave} />
      <AppButton label="계속 쓰기" disabled={mutation.pending} onPress={() => { pendingLeave.current = null; setConfirming(false); }} />
    </Dialog>
  </Page>;
}

// 고른 내용 한 줄 + '바꾸기'. 다른 칸과 같은 연회색 칸.
function Summary({ text, onChange }: { text: string; onChange: () => void }) {
  return <View style={styles.summary}>
    <Text numberOfLines={1} style={styles.summaryText}>{text}</Text>
    <Pressable accessibilityRole="button" hitSlop={8} onPress={onChange}><Text style={styles.summaryLink}>바꾸기</Text></Pressable>
  </View>;
}

function Field({ title, children }: { title: string; children: ReactNode }) {
  return <View style={styles.field}><Text style={styles.fieldTitle}>{title}</Text>{children}</View>;
}

function endTime(now: number, minutes: number) {
  return new Date(now + minutes * 60000).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
}

// 5~15분을 끌거나 눌러서 고른다. 칸마다 눈금이 있고 고른 곳까지 색이 찬다.
const MIN_MINUTES = 5; const MAX_MINUTES = 15;
function DurationSlider({ value, color, onChange, disabled }: { value: number; color: string; onChange: (value: number) => void; disabled?: boolean }) {
  const [width, setWidth] = useState(0);
  const pick = (x: number) => {
    if (!width || disabled) return;
    const ratio = Math.min(1, Math.max(0, x / width));
    onChange(Math.round(MIN_MINUTES + ratio * (MAX_MINUTES - MIN_MINUTES)));
  };
  const ratio = (value - MIN_MINUTES) / (MAX_MINUTES - MIN_MINUTES);
  const [focused, setFocused] = useState(false);
  const face = <>
    <View pointerEvents="none" style={styles.track}><View style={[styles.fill, { width: `${ratio * 100}%`, backgroundColor: color }]} /></View>
    <View pointerEvents="none" style={[styles.thumb, { left: ratio * Math.max(0, width - 28), borderColor: color }]} />
    <View pointerEvents="none" style={styles.ticks}>{[5, 10, 15].map((minutes) => <Text key={minutes} style={[styles.tick, value === minutes && { color, fontWeight: '700' }]}>{minutes}분</Text>)}</View>
  </>;
  if (Platform.OS === 'web') return <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    style={[styles.slider, focused && { outlineWidth: 2, outlineStyle: 'solid', outlineColor: color, outlineOffset: 4 }]}>
    {face}
    <input type="range" aria-label="진행 시간" min={MIN_MINUTES} max={MAX_MINUTES} step={1}
      disabled={disabled} value={value} aria-valuetext={`${value}분`}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      onChange={(event) => onChange(Number(event.currentTarget.value))}
      style={{ position: 'absolute', inset: 0, margin: 0, opacity: 0, width: '100%', height: '100%', cursor: 'pointer' }} />
  </View>;
  return <View accessible accessibilityRole="adjustable" accessibilityLabel="진행 시간" accessibilityValue={{ min: MIN_MINUTES, max: MAX_MINUTES, now: value, text: `${value}분` }}
    accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
    onAccessibilityAction={(event) => onChange(Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, value + (event.nativeEvent.actionName === 'increment' ? 1 : -1))))}
    onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true}
    onResponderGrant={(event) => pick(event.nativeEvent.locationX)} onResponderMove={(event) => pick(event.nativeEvent.locationX)}
    style={styles.slider}>
    {face}
  </View>;
}

// 단계 표시: 종류마다 칸 수가 다르다. 칸이 차오르며 넘어간다.
function Progress({ flow, stage }: { flow: Stage[]; stage: Stage }) {
  const at = flow.indexOf(stage);
  return <View accessibilityLabel={`${flow.length}단계 중 ${at + 1}단계, ${STAGE_NAME[stage]}`} style={styles.progress}>
    <View style={styles.bars}>{flow.map((name, index) => <ProgressBar key={name} on={index <= at} />)}</View>
    <Text style={styles.stepName}>{STAGE_NAME[stage]}</Text>
  </View>;
}
function ProgressBar({ on }: { on: boolean }) {
  const reduce = useReducedMotion();
  const fill = useAnimatedStyle(() => ({ width: reduce ? (on ? '100%' : '0%') : withTiming(on ? '100%' : '0%', { duration: 180 }) }), [on, reduce]);
  return <View style={styles.bar}><Animated.View style={[styles.barFill, fill]} /></View>;
}

const styles = StyleSheet.create({
  progress: { gap: AppSpacing.sm },
  bars: { flexDirection: 'row', gap: 6 },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: AppColors.border, overflow: 'hidden' },
  barFill: { height: 4, borderRadius: 2, backgroundColor: AppColors.text },
  headerIcon: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  kinds: { gap: AppSpacing.md },
  kind: { padding: AppSpacing.xl, borderRadius: 18, backgroundColor: AppColors.soft, gap: AppSpacing.md },
  // 끝장토론 카드는 진한 바탕으로 강조하고, 간단토론은 한 줄 카드로 줄인다.
  kindMain: { backgroundColor: AppColors.soft, borderWidth: 2, borderColor: AppColors.text },
  kindSmall: { flexDirection: 'row', alignItems: 'center', gap: AppSpacing.md, paddingVertical: AppSpacing.lg },
  kindNameSmall: { ...AppTypography.label, fontWeight: '700', color: AppColors.text },
  kindBigSmall: { fontSize: 18, lineHeight: 24, fontWeight: '800', color: AppColors.textSecondary },
  flexOne: { flex: 1, gap: 2 },
  kindRow: { flexDirection: 'row', gap: AppSpacing.lg, alignItems: 'flex-start' },
  kindPreview: { flex: 1, padding: AppSpacing.xl, borderRadius: 18, borderWidth: 1, borderColor: AppColors.border, gap: AppSpacing.sm },
  previewTitle: { ...AppTypography.label, fontWeight: '700', color: AppColors.text, paddingBottom: AppSpacing.sm },
  step: { flexDirection: 'row', gap: AppSpacing.md },
  stepRail: { width: 12, alignItems: 'center' },
  stepDot: { width: 10, height: 10, borderRadius: 5, marginTop: 5, backgroundColor: AppColors.text },
  stepLine: { flex: 1, width: 2, marginTop: 4, backgroundColor: AppColors.border },
  stepText: { flex: 1, gap: 2, paddingBottom: AppSpacing.md },
  kindStepName: { ...AppTypography.label, color: AppColors.text },
  kindHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  kindLead: { ...AppTypography.body, color: AppColors.text },
  kindFactRow: { flexDirection: 'row', gap: AppSpacing.md, paddingVertical: 2 },
  kindFactLabel: { ...AppTypography.caption, width: 36, color: AppColors.textFaint },
  kindFactValue: { ...AppTypography.caption, flex: 1, color: AppColors.textSecondary },
  kindExample: { ...AppTypography.caption, color: AppColors.textSecondary, paddingTop: AppSpacing.sm, borderTopWidth: 1, borderTopColor: AppColors.border },
  kindOn: { borderWidth: 2, borderColor: AppColors.text },
  kindName: { ...AppTypography.heading, color: AppColors.text },
  kindBig: { fontSize: 26, lineHeight: 32, fontWeight: '900', color: AppColors.text, letterSpacing: -0.6 },
  kindFacts: { gap: 2 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: AppSpacing.sm, minHeight: AppControl.height, paddingHorizontal: AppSpacing.lg, borderRadius: AppControl.radius, backgroundColor: AppColors.soft },
  summaryText: { ...AppTypography.label, fontSize: 14, color: AppColors.text, flex: 1 },
  summaryLink: { ...AppTypography.label, fontSize: 14, fontWeight: '800', color: AppColors.text, textDecorationLine: 'underline' },
  field: { gap: AppSpacing.sm },
  fieldTitle: { ...AppTypography.label, fontSize: 14, fontWeight: '700', color: AppColors.text },
  timeCard: { gap: 4, paddingHorizontal: AppSpacing.lg, paddingTop: AppSpacing.md, paddingBottom: AppSpacing.sm, borderRadius: AppControl.radius, backgroundColor: AppColors.soft },
  timeHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  timeEnd: { ...AppTypography.caption, color: AppColors.textSecondary },
  timeValue: { fontSize: 26, lineHeight: 32, fontWeight: '900', color: AppColors.text, fontVariant: ['tabular-nums'] },
  preview: { paddingHorizontal: AppSpacing.lg, borderRadius: 18, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface },
  stepName: { ...AppTypography.caption, color: AppColors.textSecondary, fontWeight: '600' },
  section: { gap: AppSpacing.md },
  sectionTitle: { ...AppTypography.title, fontSize: 22, lineHeight: 30, color: AppColors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: AppSpacing.sm },
  topic: { minHeight: 40, paddingHorizontal: 14, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  topicText: { ...AppTypography.label, fontSize: 14, fontWeight: '700' },
  quickCard: { gap: AppSpacing.md, padding: AppSpacing.lg, borderRadius: 20, backgroundColor: AppColors.soft },
  quickHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  quickTitle: { ...AppTypography.heading, color: AppColors.text },
  quickValue: { fontSize: 32, lineHeight: 38, fontWeight: '900', color: AppColors.text, fontVariant: ['tabular-nums'] },
  quickEnd: { ...AppTypography.caption, color: AppColors.textSecondary },
  slider: { height: 56, justifyContent: 'center' },
  track: { height: 8, borderRadius: 4, backgroundColor: AppColors.border, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  thumb: { position: 'absolute', top: 14, width: 28, height: 28, borderRadius: 14, borderWidth: 3, backgroundColor: AppColors.surface },
  ticks: { position: 'absolute', left: 0, right: 0, bottom: -4, flexDirection: 'row', justifyContent: 'space-between' },
  tick: { ...AppTypography.caption, fontSize: 12, color: AppColors.textSecondary },
  coinLine: { ...AppTypography.label, color: AppColors.text, textAlign: 'center', fontVariant: ['tabular-nums'] },
  warn: { ...AppTypography.caption, color: AppColors.danger, fontWeight: '600', textAlign: 'center' },
  footer: { flexDirection: 'row', gap: AppSpacing.sm },
  dim: { opacity: 0.45 },
  dialogBody: { ...AppTypography.body, fontSize: 14, color: AppColors.textSecondary, paddingBottom: AppSpacing.sm },
});
