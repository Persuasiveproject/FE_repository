import { router, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Page } from '@/components/page';
import { RequireSession } from '@/components/require-session';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { Body, Caption, Heading, Notice, Panel } from '@/components/ui/content-blocks';
import { AppColors, AppTypography } from '@/constants/theme';
import { useSession } from '@/features/session/session-provider';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { kindLabel } from '@/services/api-values';
import { dataSource } from '@/services/gateway';
import { canManageSpace, getSpaceReport, isGroupId, listSpaceDebates, listSpaces } from '@/services/spaces-api';

const pathname = '/account/group-participation' as const;

async function loadManagedSpaces() { return (await listSpaces()).filter(canManageSpace); }
function SpaceList() {
  const { resource, reload } = useFocusResource(loadManagedSpaces);
  return <ResourceContent resource={resource} reload={reload}>{(spaces) => <>
    <Heading>운영 중인 그룹</Heading>
    {spaces.length === 0 && <Body>운영 권한이 있는 그룹이 없습니다.</Body>}
    {spaces.map((space) => <AppButton key={space.id} label={space.name}
      onPress={() => router.push({ pathname, params: { spaceId: space.id } })} />)}
  </>}</ResourceContent>;
}
function DebateList({ spaceId }: { spaceId: string }) {
  const load = useCallback(() => listSpaceDebates(spaceId), [spaceId]);
  const { resource, reload } = useFocusResource(load);
  return <ResourceContent resource={resource} reload={reload}>{(debates) => <>
    <Heading>토론 선택</Heading>
    {debates.length === 0 && <Body>아직 게시한 토론이 없습니다.</Body>}
    {debates.map((debate) => <Panel key={debate.id}>
      <Caption>{kindLabel(debate.kind)} · {debate.status === 'OPEN' ? '진행 중' : '종료'}</Caption>
      <AppButton label={debate.title} onPress={() => router.push({ pathname, params: { spaceId, debateId: debate.id } })} />
    </Panel>)}
  </>}</ResourceContent>;
}
function Dashboard({ spaceId, debateId }: { spaceId: string; debateId: string }) {
  const load = useCallback(() => getSpaceReport(spaceId, debateId), [spaceId, debateId]);
  const { resource, reload } = useFocusResource(load);
  return <ResourceContent resource={resource} reload={reload}>{({ title, members, participants, remaining, percent }) => <>
    <Heading>{title}</Heading>
    <Panel>
      <Caption>현재 그룹 멤버 {members}명 기준</Caption>
      <Text style={styles.percent}>참여율 {percent}%</Text>
      <View style={styles.track} accessibilityRole="progressbar" accessibilityLabel="참여율"
        accessibilityValue={{ min: 0, max: 100, now: percent }} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
        <View style={[styles.fill, { width: `${percent}%` }]} />
      </View>
      <View style={styles.counts}>
        <Text style={styles.count}>참여 {participants}명</Text>
        <Text style={styles.count}>미참여 {remaining}명</Text>
      </View>
    </Panel>
    <AppButton label="새로고침" onPress={reload} />
  </>}</ResourceContent>;
}

export default function GroupParticipationScreen() {
  const { spaceId, debateId } = useLocalSearchParams<{ spaceId?: string; debateId?: string }>();
  const { revision } = useSession();
  const invalid = (spaceId !== undefined && !isGroupId(spaceId)) || (debateId !== undefined && !isGroupId(debateId));
  return <Page title="그룹 토론 참여 현황" demo={false}>
    {dataSource !== 'api' || invalid ? <Notice>올바른 그룹 토론 주소인지 확인해 주세요.</Notice> :
      <RequireSession key={revision}>
        {!spaceId ? <SpaceList /> : !debateId ? <DebateList key={spaceId} spaceId={spaceId} /> :
          <Dashboard key={spaceId + '/' + debateId} spaceId={spaceId} debateId={debateId} />}
      </RequireSession>}
  </Page>;
}
const styles = StyleSheet.create({
  percent: { ...AppTypography.heading, color: AppColors.text },
  track: { height: 10, borderRadius: 5, backgroundColor: AppColors.soft, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: AppColors.open },
  counts: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  count: { ...AppTypography.label, color: AppColors.text },
});
