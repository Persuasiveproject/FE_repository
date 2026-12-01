import { router, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Page } from '@/components/page';
import { RequireSession } from '@/components/require-session';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { Body, Caption, Heading, Panel } from '@/components/ui/content-blocks';
import { AppColors, AppTypography } from '@/constants/theme';
import { useSession } from '@/features/session/session-provider';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { apiRequest } from '@/services/api-client';

type Space = { spaceId: string; name: string; myRole: string };
type Debate = { id: string; title: string; status: 'OPEN' | 'CLOSED' };
type Report = {
  debate: { title: string };
  participation: { activeMemberCount: number; activeParticipantCount: number; nonParticipantCount: number; participationRate: number };
};
const pathname = '/account/group-participation' as const;

async function loadManagedSpaces() {
  const { data } = await apiRequest<{ data: { spaces: Space[] } }>('/v1/spaces', { auth: 'required' });
  return data.spaces.filter(space => space.myRole === 'OWNER' || space.myRole === 'MANAGER');
}

function SpaceList() {
  const { resource, reload } = useFocusResource(loadManagedSpaces);
  return <ResourceContent resource={resource} reload={reload}>{spaces => <>
    <Heading>운영 중인 그룹</Heading>
    {spaces.length === 0 && <Body>운영 권한이 있는 그룹이 없습니다.</Body>}
    {spaces.map(space => <AppButton key={space.spaceId} label={space.name}
      onPress={() => router.push({ pathname, params: { spaceId: space.spaceId } })} />)}
  </>}</ResourceContent>;
}

function DebateList({ spaceId }: { spaceId: string }) {
  const load = useCallback(async () => {
    const { data } = await apiRequest<{ data: { debates: Debate[] } }>(`/v1/spaces/${spaceId}/debates`, { auth: 'required' });
    return data.debates;
  }, [spaceId]);
  const { resource, reload } = useFocusResource(load);
  return <ResourceContent resource={resource} reload={reload}>{debates => <>
    <Heading>토론 선택</Heading>
    {debates.length === 0 && <Body>아직 게시한 토론이 없습니다.</Body>}
    {debates.map(debate => <AppButton key={debate.id} label={`${debate.title} · ${debate.status === 'OPEN' ? '진행 중' : '종료'}`}
      onPress={() => router.push({ pathname, params: { spaceId, debateId: debate.id } })} />)}
  </>}</ResourceContent>;
}

function Dashboard({ spaceId, debateId }: { spaceId: string; debateId: string }) {
  const load = useCallback(async () => {
    const { data } = await apiRequest<{ data: Report }>(`/v1/spaces/${spaceId}/debates/${debateId}/report`, { auth: 'required' });
    return data;
  }, [spaceId, debateId]);
  const { resource, reload } = useFocusResource(load);
  return <ResourceContent resource={resource} reload={reload}>{({ debate, participation }) => {
    const { activeMemberCount, activeParticipantCount, nonParticipantCount, participationRate } = participation;
    const percent = Math.round(participationRate * 100);
    return <>
      <Heading>{debate.title}</Heading>
      <Panel>
        <Caption>현재 그룹 멤버 {activeMemberCount}명 기준</Caption>
        <Text style={styles.percent}>참여율 {percent}%</Text>
        <View style={styles.track} accessibilityRole="progressbar" accessibilityLabel="참여율"
          accessibilityValue={{ min: 0, max: 100, now: percent }}>
          <View style={[styles.fill, { width: `${percent}%` }]} />
        </View>
        <View style={styles.counts}>
          <Text style={styles.count}>참여 {activeParticipantCount}명</Text>
          <Text style={styles.count}>미참여 {nonParticipantCount}명</Text>
        </View>
      </Panel>
      <AppButton label="새로고침" onPress={reload} />
    </>;
  }}</ResourceContent>;
}

export default function GroupParticipationScreen() {
  const { spaceId, debateId } = useLocalSearchParams<{ spaceId?: string; debateId?: string }>();
  const { revision } = useSession();
  const validId = /^[1-9][0-9]{0,18}$/;
  return <Page title="그룹 토론 참여 현황" demo={false}><RequireSession key={revision}>
    {!spaceId || !validId.test(spaceId) ? <SpaceList /> :
      !debateId || !validId.test(debateId) ? <DebateList key={spaceId} spaceId={spaceId} /> :
        <Dashboard key={spaceId + '/' + debateId} spaceId={spaceId} debateId={debateId} />}
  </RequireSession></Page>;
}

const styles = StyleSheet.create({
  percent: { ...AppTypography.heading, color: AppColors.text },
  track: { height: 10, borderRadius: 5, backgroundColor: AppColors.soft, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: AppColors.open },
  counts: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  count: { ...AppTypography.label, color: AppColors.text },
});
