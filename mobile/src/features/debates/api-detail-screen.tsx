import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Page } from '@/components/page';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { ErrorNotice, Notice } from '@/components/ui/content-blocks';
import { AppSpacing } from '@/constants/theme';
import { useSession } from '@/features/session/session-provider';
import { remainingTime } from '@/features/core/rules';
import { withAuthRevision } from '@/services/basic-auth';
import { PublicOpinionFeed } from '@/features/opinions/public-opinion-feed';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { getPublicDetail } from '@/services/public-debate-api';
import { useServerClock } from '@/hooks/use-server-clock';
import { kindLabel } from '@/services/api-values';
import type { PublicDetailDto } from '@/types/api';
import { DetailAside } from './detail-aside';
import { IssueChips } from './issue-map';
import { CompactTopicHead, InfoChips } from './detail-compact';
import { StanceDialog } from './stance-dialog';
import { useWide } from '@/hooks/use-wide';

// 휴대폰 첫 화면에 의견이 보이도록: 머리 한 덩어리, 내 입장은 칩, 부가 정보는 한 줄 칩(누르면 펼침), 행동 버튼은 아래 고정.
export default function ApiDetailScreen() {
  const { revision } = useSession();
  return <ApiDetailContent key={revision} revision={revision} />;
}
function ApiDetailContent({ revision }: { revision: number }) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const loader = useCallback(() => withAuthRevision(revision, () => getPublicDetail(id)), [id, revision]);
  const { resource, reload } = useFocusResource(loader);
  if (resource.status === 'success') return <ApiDetailBody key={`${resource.data.id}/${revision}`} debate={resource.data} onChanged={reload} />;
  return <Page title="토론"><ResourceContent resource={resource} reload={reload}>{() => null}</ResourceContent></Page>;
}

function ApiDetailBody({ debate, onChanged }: { debate: PublicDetailDto; onChanged: () => void }) {
  // 예전 주소에서 넘어온 경우: stance=1이면 입장 변경 팝업, open=의견번호면 그 의견의 답글(reply=1이면 답글 칸까지) 펼침.
  const params = useLocalSearchParams<{ stance?: string; open?: string; reply?: string }>();
  const [changing, setChanging] = useState(params.stance === '1' && !!debate.myParticipation);
  const { profile, revision } = useSession();
  const id = debate.id;
  const { clock, error, reload, writable } = useServerClock(id);
  const closed = debate.status === 'CLOSED' || clock?.isReadOnly === true;
  const canWrite = writable && !closed;
  const wide = useWide();
  const kind = `${debate.spaceId ? '그룹 · ' : ''}${kindLabel(debate.kind)}`;
  const remaining = closed ? '토론 종료' : clock === null ? '서버 시간 확인 중' : clock.remainingSeconds === null ? '마감 시간 미정'
    : remainingTime(new Date(clock.serverNow + clock.remainingSeconds * 1000).toISOString(), clock.serverNow);
  const membership = debate.myParticipation;
  const aside = <DetailAside id={id} remaining={remaining} participants={debate.participantCount} />;
  const footer = closed ? <AppButton label="최종 통계 보기" variant="primary" onPress={() => router.navigate({ pathname: '/discussions/[id]/results', params: { id } })} />
    : !profile ? <AppButton label="로그인하고 참여하기" variant="primary" onPress={() => router.navigate('/auth/login')} />
    : !membership ? <AppButton label="입장 선택하고 참여하기" variant="primary" disabled={!canWrite} onPress={() => router.navigate({ pathname: '/discussions/[id]/join', params: { id } })} />
    : <View style={styles.actions}>
        <View style={styles.grow}><AppButton label="의견 남기기" variant="primary" disabled={!canWrite} onPress={() => router.navigate({ pathname: '/discussions/[id]/opinion', params: { id } })} /></View>
        <View style={styles.grow}><AppButton label="입장 변경" disabled={!canWrite} onPress={() => setChanging(true)} /></View>
      </View>;
  // PC: 제목 줄 없이 머리 → 버튼 → 쟁점 칩 → 의견 순. 오른쪽은 참여 흐름·AI 요약·쟁점이 따라 내려온다.
  return <Page title="토론" aside={aside} footer={footer} full bare={wide}>
    <CompactTopicHead debateId={id} title={debate.title} description={debate.content} closed={closed} category={debate.category.name}
      kind={kind} remaining={remaining} participants={debate.participantCount} membership={membership} />
    {!!error && <><ErrorNotice message={`서버 시간 확인 실패: ${error}`} /><AppButton label="서버 시간 다시 확인" onPress={reload} /></>}
    {closed && <Notice>종료된 토론이에요.</Notice>}
    {wide && debate.kind !== 'QUICK' && <IssueChips debateId={id} myStance={membership?.currentStance} />}
    {!wide && <InfoChips debateId={id} endless={debate.kind !== 'QUICK'} membership={membership} onChangeStance={canWrite ? () => setChanging(true) : undefined} />}
    <PublicOpinionFeed key={`${id}/${revision}`} debateId={id} membership={membership} closed={!canWrite} hideSummaryEntry onStanceChanged={onChanged} focus={params.open ? { id: params.open, reply: params.reply === '1' } : undefined} />
    <StanceDialog visible={changing} debateId={id} membership={membership} onClose={() => setChanging(false)} onChanged={() => { setChanging(false); onChanged(); }} />
  </Page>;
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: AppSpacing.sm },
  grow: { flex: 1 },
});
