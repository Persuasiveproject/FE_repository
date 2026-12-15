import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Page } from '@/components/page';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { Caption, Notice } from '@/components/ui/content-blocks';
import { Icon } from '@/components/ui/icon';
import { AppColors, AppRadius, AppSpacing, AppTypography, StanceColors } from '@/constants/theme';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { gateway } from '@/services/gateway';
import { useSession } from '@/features/session/session-provider';
import { withAuthRevision } from '@/services/basic-auth';
import type { Stance } from '@/types/core';

// 섹션 제목('찬성 핵심 근거' 등)으로 입장을 판별해 B안의 말풍선 색과 제목을 붙인다.
function sideOf(title: string): Stance {
  if (title.startsWith('찬성')) return 'PRO';
  if (title.startsWith('반대')) return 'CON';
  return 'NEUTRAL';
}
const HEADING: Record<Stance, string> = { PRO: '찬성 쪽은 이렇게 말해요', CON: '반대 쪽은 이렇게 말해요', NEUTRAL: '유보 쪽은 이렇게 말해요' };

// 서버는 항목을 '- 문장' 줄로 저장한다. 줄마다 하나의 말풍선으로 나눈다.
function itemsOf(text: string) {
  const lines = text.split('\n').map((line) => line.replace(/^\s*-\s*/, '').trim()).filter(Boolean);
  return lines.length ? lines : [text];
}

export default function SummaryScreen() {
  const { revision } = useSession();
  return <SummaryContent key={revision} revision={revision} />;
}
function SummaryContent({ revision }: { revision: number }) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const loader = useCallback(() => withAuthRevision(revision, () => gateway.getSummary(id)), [id, revision]);
  const { resource, reload } = useFocusResource(loader);
  return <Page title="AI 요약">
    <ResourceContent resource={resource} reload={reload}>{(summary) => <SummaryBody debateId={id} summary={summary} reload={reload} />}</ResourceContent>
  </Page>;
}

// 찬성 아래 반대가 이어 붙으면 반대를 보려고 찬성을 다 내려야 한다. 입장 탭으로 한쪽씩 보고, 근거는 말풍선 안 작은 링크로 넣어 세로 길이를 줄인다.
function SummaryBody({ debateId, summary, reload }: { debateId: string; summary: Awaited<ReturnType<typeof gateway.getSummary>>; reload: () => void }) {
  const sections = summary.sections.map((section) => ({ side: sideOf(section.title),
    items: section.items ?? itemsOf(section.text).map((text, index, all) => ({ text, opinionIds: index === all.length - 1 ? section.opinionIds : [] as string[] })) }));
  const [side, setSide] = useState<Stance>(sections[0]?.side ?? 'PRO');
  const current = sections.find((section) => section.side === side) ?? sections[0];
  const tone = StanceColors[current?.side ?? 'PRO'];
  return <>
    <View style={styles.lead}>
      <Icon name="spark" size={18} strokeWidth={1.7} />
      <Text style={styles.leadText}>AI가 정리한 양쪽 이야기</Text>
    </View>
    {summary.generatedAt && <Caption>{new Date(summary.generatedAt).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}에 정리</Caption>}
    {sections.length === 0 && <Notice>아직 요약이 없어요.</Notice>}
    {sections.length > 1 && <View accessibilityRole="tablist" style={styles.tabs}>
      {sections.map((section) => { const on = section.side === current?.side; const color = StanceColors[section.side];
        return <Pressable key={section.side} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setSide(section.side)}
          style={[styles.tab, on && { backgroundColor: color.tint, borderColor: color.text }]}>
          <Text style={[styles.tabText, { color: on ? color.text : AppColors.textSecondary }]}>{STANCE_SHORT[section.side]} {section.items.length}</Text>
        </Pressable>; })}
    </View>}
    {current && <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: tone.text }]}>{HEADING[current.side]}</Text>
      {current.items.map((item, index) => <View key={index} style={[styles.item, { backgroundColor: tone.tint }, current.side === 'CON' ? styles.itemRight : styles.itemLeft]}>
        <Text style={styles.itemText}>{item.text}</Text>
        {item.opinionIds.length > 0 && <View style={styles.sources}>
          {item.opinionIds.map((opinionId, at) => <Pressable key={opinionId} accessibilityRole="link" accessibilityLabel={`바탕이 된 의견 ${at + 1} 보기`} hitSlop={6}
            onPress={() => router.navigate({ pathname: '/discussions/[id]/threads/[opinionId]', params: { id: debateId, opinionId } })}
            style={({ pressed }) => [styles.source, pressed && styles.pressed]}>
            <Text style={[styles.sourceLink, { color: tone.text }]}>근거 {at + 1}</Text>
            <Icon name="right" size={12} color={tone.text} strokeWidth={2} />
          </Pressable>)}
        </View>}
      </View>)}
    </View>}
    <AppButton label="요약 다시 불러오기" onPress={reload} />
  </>;
}

const STANCE_SHORT: Record<Stance, string> = { PRO: '찬성', CON: '반대', NEUTRAL: '유보' };

const styles = StyleSheet.create({
  lead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  leadText: { ...AppTypography.label, fontSize: 14, fontWeight: '700', color: AppColors.text },
  section: { gap: AppSpacing.sm + 2 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: AppSpacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
  sectionTitle: { ...AppTypography.heading, fontSize: 17 },
  itemBlock: { gap: 6 },
  item: { borderRadius: AppRadius.bubble, paddingHorizontal: 16, paddingVertical: 14 },
  itemLeft: { borderTopLeftRadius: 4 },
  itemRight: { borderTopRightRadius: 4 },
  itemText: { ...AppTypography.body, fontWeight: '500', lineHeight: 24, color: AppColors.text },
  tabs: { flexDirection: 'row', gap: AppSpacing.sm },
  tab: { flex: 1, minHeight: 48, borderRadius: 14, borderWidth: 1.5, borderColor: AppColors.border, alignItems: 'center', justifyContent: 'center' },
  tabText: { ...AppTypography.label, fontWeight: '800' },
  sources: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: AppSpacing.sm, marginTop: 8 },
  source: { flexDirection: 'row', alignItems: 'center', gap: 1, minHeight: 28 },
  sourceLink: { ...AppTypography.caption, fontWeight: '700', color: AppColors.text },
  sourceText: { ...AppTypography.caption, fontWeight: '500', color: AppColors.textSecondary },
  note: { ...AppTypography.caption, color: AppColors.textFaint },
  pressed: { opacity: 0.6 },
});
