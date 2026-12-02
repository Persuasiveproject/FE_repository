import { router, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppColors } from '@/constants/theme';
import { Page } from '@/components/page';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { Body, Caption, Heading, Panel } from '@/components/ui/content-blocks';
import { STANCES, STANCE_LABEL } from '@/features/core/rules';
import { TransitionChart } from './transition-chart';
import { STANCE_COLOR } from '@/features/opinions/opinion-card';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { gateway } from '@/services/gateway';

export default function ResultsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const loader = useCallback(async () => ({ debate: await gateway.getDebate(id), results: await gateway.getResults(id) }), [id]);
  const { resource, reload } = useFocusResource(loader);
  return <Page title="최종 통계" footer={<AppButton label="토론 내용 다시보기" onPress={() => router.replace({ pathname: '/discussions/[id]', params: { id } })} />}>
    <ResourceContent resource={resource} reload={reload}>{({ debate, results }) => <>
      <Panel><Caption>토론 종료</Caption><Heading>{debate.title}</Heading></Panel>
      <Panel><Body>누적 참여자 {results.total}명</Body><Body>의견 {results.opinionCount}개 · 답글 {results.replyCount}개</Body></Panel>
      <Panel><Heading>토론 전후, 입장은 어떻게 달라졌을까요?</Heading>
        {results.transitions.length > 0 ? <TransitionChart transitions={results.transitions} total={results.total} /> : null}
        {results.changed !== null && <Body>입장 변경 {results.changed}명 · 입장 유지 {results.kept}명</Body>}
      </Panel>
      <Panel><Heading>최종 선택</Heading>
        {STANCES.map((stance) => {
          const count = results.final[stance]; const percent = results.total ? count / results.total * 100 : 0;
          return <View key={stance} style={styles.distribution}>
            <Body>{STANCE_LABEL[stance]} {count}명 · {percent.toFixed(1)}%</Body>
            <View style={styles.track}><View style={{ height: 12, borderRadius: 6, width: `${Math.min(100, percent)}%`, backgroundColor: STANCE_COLOR[stance] }} /></View>
          </View>;
        })}
      </Panel>
      {results.demographics && <Panel><Heading>누가 참여했을까요?</Heading>
        {([['성별', results.demographics.gender], ['나이', results.demographics.age], ['지역', results.demographics.region]] as const).map(([title, rows]) => rows && <View key={title} style={styles.group}>
          <Body>{title}</Body>
          {rows.filter((row) => row.count > 0).map((row) => <View key={row.label} style={styles.demoRow}>
            <Caption>{GENDER_LABEL[row.label] ?? row.label}</Caption>
            <View style={[styles.track, styles.demoTrack]}><View style={{ height: 8, borderRadius: 4, width: `${Math.min(100, row.percentage)}%`, backgroundColor: '#16181C' }} /></View>
            <Caption>{row.percentage.toFixed(1)}%</Caption>
          </View>)}
        </View>)}
      </Panel>}
      <Caption>집계 시각: {new Date(results.computedAt).toLocaleString('ko-KR')}</Caption>
    </>}</ResourceContent>
  </Page>;
}
const GENDER_LABEL: Record<string, string> = { M: '남성', F: '여성', OTHER: '기타' };
const styles = StyleSheet.create({ distribution: { gap: 8 }, track: { backgroundColor: AppColors.soft, borderRadius: 6, overflow: 'hidden' },
  group: { gap: 6 }, demoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 }, demoTrack: { flex: 1 } });
