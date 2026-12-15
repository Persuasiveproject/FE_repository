import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SidePanel } from '@/components/side-panel';
import { Segmented } from '@/components/ui/segmented';
import { AppColors, AppTypography, StanceColors } from '@/constants/theme';
import { gateway } from '@/services/gateway';
import type { Summary } from '@/types/core';
import { IssueMapPanel } from './issue-map';
import { TrendCard } from './trend-card';

type Props = { id: string; remaining: string; participants: number };

// PC 토론 상세 오른쪽: 남은 시간·손님을 머리에 단 참여 흐름, 한쪽씩 보는 AI 요약, 쟁점.
// 마감·손님은 본문 제목 아래에도 있어 따로 '토론 정보' 패널을 두지 않는다.
export function DetailAside({ id, remaining, participants }: Props) {
  return <>
    <View style={styles.status}>
      <Text style={styles.remaining}>{remaining}</Text>
      <Text style={styles.guests}>손님 {participants}명</Text>
    </View>
    <TrendCard debateId={id} />
    <SummaryTabs debateId={id} />
    <IssueMapPanel debateId={id} />
  </>;
}

function SummaryTabs({ debateId }: { debateId: string }) {
  const [summary, setSummary] = useState<Summary | null | 'error'>(null);
  const [side, setSide] = useState<'PRO' | 'CON'>('PRO');
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let alive = true;
    gateway.getSummary(debateId).then((value) => { if (alive) setSummary(value); }, () => { if (alive) setSummary('error'); });
    return () => { alive = false; };
  }, [debateId]);
  const go = () => router.navigate({ pathname: '/discussions/[id]/summary', params: { id: debateId } });
  const sections = summary && summary !== 'error' ? summary.sections : [];
  const section = sections.find((item) => (side === 'CON' ? /반대/ : /찬성/).test(item.title));
  const lines = (section?.items?.map((item) => item.text) ?? section?.text.split('\n') ?? []).map((line) => line.replace(/^[-•]\s*/, '').trim()).filter(Boolean);
  return <SidePanel title="AI가 정리한 양쪽 이야기" action={{ label: '근거 보기', onPress: go }}>
    {summary === null && <Text style={styles.empty}>불러오는 중이에요.</Text>}
    {summary === 'error' && <Text style={styles.empty}>요약을 불러오지 못했어요.</Text>}
    {summary && summary !== 'error' && sections.length === 0 && <Text style={styles.empty}>아직 요약이 없어요.</Text>}
    {sections.length > 0 && <>
      <Segmented value={side} onChange={(value) => { setSide(value); setOpen(false); }} options={[{ value: 'PRO', label: '찬성 쪽' }, { value: 'CON', label: '반대 쪽' }]} />
      {lines.length === 0 ? <Text style={styles.empty}>이쪽 정리가 아직 없어요.</Text>
        : <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((value) => !value)}>
          <Text numberOfLines={open ? undefined : 3} style={[styles.prose, { color: AppColors.text }]}>
            {lines.join(' ')}
          </Text>
          <Text style={[styles.more, { color: StanceColors[side].text }]}>{open ? '접기' : '더보기'}</Text>
        </Pressable>}
    </>}
  </SidePanel>;
}

const styles = StyleSheet.create({
  status: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 4 },
  remaining: { ...AppTypography.heading, color: AppColors.text },
  guests: { ...AppTypography.label, color: AppColors.textSecondary },
  empty: { ...AppTypography.caption, color: AppColors.textSecondary, paddingVertical: 4 },
  prose: { ...AppTypography.body, fontSize: 14, lineHeight: 22 },
  more: { ...AppTypography.caption, fontWeight: '700', paddingTop: 4 },
});
