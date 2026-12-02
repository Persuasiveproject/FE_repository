import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Sheet } from '@/components/ui/sheet';
import { Icon, type IconName } from '@/components/ui/icon';
import { PressScale } from '@/components/ui/press-scale';
import { StatusSign } from '@/components/ui/stance';
import { AppColors, AppSpacing, AppTypography, StanceColors } from '@/constants/theme';
import { STANCE_LABEL } from '@/features/core/rules';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { dataSource, gateway } from '@/services/gateway';
import { getPublicPosts } from '@/services/public-debate-api';
import type { Membership, Stance, Summary } from '@/types/core';
import { useIssues } from './issue-map';
import { SidesView } from './sides-view';
import { StanceHistorySheet } from './stance-history-sheet';
import { TrendChart } from './trend-card';

// 토론 머리: 간판 한 줄(주제·방식·남은 시간·손님 수) + 제목 + 설명 두 줄(더보기).
export function CompactTopicHead({ title, description, closed, category, kind, remaining, participants }: {
  debateId: string; title: string; description: string; closed: boolean; category: string; kind: string; remaining: string; participants: number; membership: Membership | null;
}) {
  const [open, setOpen] = useState(false);
  const clamped = description.length > 60 || description.split('\n').length > 2;
  return <View style={styles.head}>
    <StatusSign closed={closed} category={category} extra={[kind, remaining, `손님 ${participants}명`]} />
    <Text accessibilityRole="header" style={styles.title}>{title}</Text>
    {!!description && <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} disabled={!clamped && !open} onPress={() => setOpen((value) => !value)}>
      <Text numberOfLines={open || !clamped ? undefined : 2} style={styles.description}>{description}</Text>
      {(clamped || open) && <Text style={styles.more}>{open ? '접기' : '더보기'}</Text>}
    </Pressable>}
  </View>;
}

function firstLines(summary: Summary | null) {
  const pick = (prefix: string) => {
    const section = summary?.sections.find((item) => item.title.startsWith(prefix));
    if (!section) return null;
    return section.items?.[0]?.text ?? section.text.split('\n').map((line) => line.replace(/^\s*-\s*/, '').trim()).find(Boolean) ?? null;
  };
  return { PRO: pick('찬성'), CON: pick('반대') };
}

// 양쪽 이야기 블록 + 쟁점·참여 흐름 칩 + 내 입장 칩. 블록과 쟁점 칩은 같은 '양쪽 이야기' 시트를 연다.
export function InfoChips({ debateId, endless, membership, onChangeStance }: { debateId: string; endless: boolean; myStance?: Stance | null; membership?: Membership | null; onChangeStance?: () => void }) {
  const [sheet, setSheet] = useState<'sides' | 'trend' | null>(null);
  const issues = useIssues(debateId);
  const summaryLoader = useCallback(() => gateway.getSummary(debateId), [debateId]);
  const { resource: summaryResource } = useFocusResource(summaryLoader);
  const summary = summaryResource.status === 'success' ? summaryResource.data : null;
  const trendLoader = useCallback(async () => gateway.getTrend ? gateway.getTrend(debateId) : [], [debateId]);
  const { resource: trend } = useFocusResource(trendLoader);
  const issueList = endless && issues && issues !== 'error' ? issues.issues : [];
  const trendPoints = trend.status === 'success' ? trend.data : [];
  return <>
    <TwoSides debateId={debateId} summary={summary} loading={summaryResource.status === 'loading'} onOpen={() => setSheet('sides')} />
    <View style={styles.chipRow}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipBelt} contentContainerStyle={styles.chips}>
        {issueList.length > 0 && <Chip icon="chat" label={`쟁점 ${issueList.length}`} onPress={() => setSheet('sides')} />}
        {trendPoints.length >= 2 && <Chip icon="trend" label="참여 흐름" onPress={() => setSheet('trend')} />}
      </ScrollView>
      {membership && <MyStanceChip debateId={debateId} membership={membership} onChange={onChangeStance} />}
    </View>
    <Sheet expandable visible={sheet === 'sides'} title="양쪽 이야기" onClose={() => setSheet(null)}>
      <SidesView debateId={debateId} summary={summary} issues={issueList} myStance={membership?.currentStance ?? null} />
    </Sheet>
    <Sheet visible={sheet === 'trend'} title="참여 흐름" onClose={() => setSheet(null)}>{trendPoints.length >= 2 && <TrendChart points={trendPoints} />}</Sheet>
  </>;
}

// 내 입장 칩. 누르면 아래에서 '내 입장 흐름'이 올라온다.
function MyStanceChip({ debateId, membership, onChange }: { debateId: string; membership: Membership; onChange?: () => void }) {
  const [open, setOpen] = useState(false);
  const tone = StanceColors[membership.currentStance];
  const label = membership.initialStance === membership.currentStance ? `내 입장 ${STANCE_LABEL[membership.currentStance]}` : `${STANCE_LABEL[membership.initialStance]} → ${STANCE_LABEL[membership.currentStance]}`;
  return <>
    <PressScale accessibilityRole="button" accessibilityLabel={`${label}, 내 입장 흐름 보기`} hitSlop={6}
      onPress={() => setOpen(true)} style={[styles.stanceChip, { backgroundColor: tone.tint }]}>
      <Text style={[styles.stanceText, { color: tone.text }]}>{label}</Text>
    </PressScale>
    <StanceHistorySheet visible={open} debateId={debateId} membership={membership} onClose={() => setOpen(false)} onChange={onChange} />
  </>;
}

// 첫 화면에서 양쪽 흐름이 보이도록 찬성 | 반대 두 칸을 나란히. AI 요약이 있으면 요약 첫 줄, 없으면 양쪽에서 공감을 가장 많이 받은 한마디.
function TwoSides({ debateId, summary, loading, onOpen }: { debateId: string; summary: Summary | null; loading: boolean; onOpen: () => void }) {
  const ai = firstLines(summary);
  const hasAi = !!(ai.PRO || ai.CON);
  const topLoader = useCallback(async () => {
    if (hasAi || dataSource !== 'api') return { PRO: null, CON: null };
    const sides = ['PRO', 'CON'] as const;
    const pages = await Promise.all(sides.map((stance) => getPublicPosts(debateId, { sort: 'upvotes', stance }).catch(() => null)));
    return { PRO: pages[0]?.items[0]?.content ?? null, CON: pages[1]?.items[0]?.content ?? null };
  }, [debateId, hasAi]);
  const { resource } = useFocusResource(topLoader);
  const lines = hasAi ? ai : resource.status === 'success' ? resource.data : { PRO: null, CON: null };
  if (!lines.PRO && !lines.CON && !loading && !hasAi && resource.status !== 'loading') return null;
  return <PressScale accessibilityRole="button" accessibilityLabel="양쪽 이야기 전체 보기" onPress={onOpen} style={styles.sides}>
    <View style={styles.sidesHead}>
      {hasAi && <Icon name="spark" size={16} color={AppColors.text} strokeWidth={2} />}
      <Text style={styles.sidesTitle}>{hasAi ? 'AI가 정리한 양쪽 이야기' : '양쪽에서 공감 많은 한마디'}</Text>
      <Icon name="right" size={16} color={AppColors.textSecondary} strokeWidth={2} />
    </View>
    <View style={styles.sidesRow}>
      {(['PRO', 'CON'] as const).map((side) => <View key={side} style={[styles.side, { borderLeftColor: StanceColors[side].bar }]}>
        <Text style={[styles.sideLabel, { color: StanceColors[side].text }]}>{STANCE_LABEL[side]}</Text>
        <Text numberOfLines={3} style={[styles.sideText, !lines[side] && styles.sideEmpty]}>{lines[side] ?? '아직 이야기가 없어요'}</Text>
      </View>)}
    </View>
  </PressScale>;
}

function Chip({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return <PressScale accessibilityRole="button" onPress={onPress} style={styles.chip}>
    <Icon name={icon} size={16} strokeWidth={1.8} /><Text style={styles.chipText}>{label}</Text>
  </PressScale>;
}

const styles = StyleSheet.create({
  head: { gap: AppSpacing.sm },
  title: { ...AppTypography.title, fontSize: 22, lineHeight: 30, color: AppColors.text },
  description: { ...AppTypography.body, color: AppColors.textSecondary },
  more: { ...AppTypography.caption, color: AppColors.text, fontWeight: '700', paddingTop: 2 },
  stanceChip: { paddingHorizontal: 12, minHeight: 36, borderRadius: 18, justifyContent: 'center' },
  stanceText: { ...AppTypography.caption, fontWeight: '800' },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: AppSpacing.sm },
  chipBelt: { flexGrow: 1, flexShrink: 1 },
  chips: { gap: AppSpacing.sm, paddingVertical: 2, alignItems: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: AppColors.soft },
  chipText: { ...AppTypography.caption, fontWeight: '700', color: AppColors.text },
  sides: { gap: 12, padding: AppSpacing.lg, borderRadius: 18, backgroundColor: AppColors.soft },
  sidesHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sidesTitle: { ...AppTypography.label, fontSize: 14, fontWeight: '800', color: AppColors.text, flex: 1 },
  sidesRow: { flexDirection: 'row', gap: 12 },
  side: { flex: 1, gap: 4, paddingLeft: 10, borderLeftWidth: 3 },
  sideLabel: { ...AppTypography.caption, fontSize: 12, fontWeight: '800' },
  sideText: { ...AppTypography.body, fontSize: 14, lineHeight: 21, color: AppColors.text },
  sideEmpty: { color: AppColors.textFaint },
});

export { Sheet };
