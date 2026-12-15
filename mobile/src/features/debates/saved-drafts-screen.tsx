import { router } from 'expo-router';
import { useCallback } from 'react';
import { Page } from '@/components/page';
import { RequireSession } from '@/components/require-session';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { Caption, Heading, Notice, Panel } from '@/components/ui/content-blocks';
import { useSession } from '@/features/session/session-provider';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { ApiError } from '@/services/api-client';
import { withAuthRevision } from '@/services/basic-auth';
import { dataSource, gateway } from '@/services/gateway';

export default function SavedDraftsScreen() {
  const { revision } = useSession();
  return <Page title="저장한 초안"><RequireSession>{dataSource === 'api' ? <Drafts key={revision} /> : <Notice>저장한 초안이 없어요.</Notice>}</RequireSession></Page>;
}
function Drafts() {
  const { revision } = useSession();
  const loader = useCallback(() => withAuthRevision(revision, async () => {
    try { return { drafts: await gateway.listSavedDrafts!(), local: false }; }
    catch (error) {
      // 목록 API를 아직 배포하지 않은 서버에 한해서만 기존 메모리 목록을 유지한다.
      if (!(error instanceof ApiError) || error.status !== 404) throw error;
      const drafts = gateway.getSavedDrafts!().map(({ id, createdAt, input }) => ({ id, createdAt, title: input.title, category: input.category }));
      return { drafts, local: true };
    }
  }), [revision]);
  const { resource, reload } = useFocusResource(loader);
  return <>
    <ResourceContent resource={resource} reload={reload}>{({ drafts, local }) => <>
      {local && <Notice>이 서버에서는 현재 앱에서 기억하는 초안만 볼 수 있어요.</Notice>}
      {!local && drafts.length === 0 && <Notice>저장한 초안이 없어요.</Notice>}
      {drafts.map((draft) => <Panel key={draft.id}>
        <Caption>초안 {draft.id} · {draft.category} · {new Date(draft.createdAt).toLocaleString('ko-KR')} 저장</Caption>
        <Heading>{draft.title}</Heading>
        <AppButton label="이어서 수정하기" onPress={() => router.navigate({ pathname: '/discussions/create', params: { draftId: draft.id } })} />
      </Panel>)}
    </>}</ResourceContent>
    <AppButton label="새 토론 만들기" onPress={() => router.navigate('/discussions/create')} />
  </>;
}
