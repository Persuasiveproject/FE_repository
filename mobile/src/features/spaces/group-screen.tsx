import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Page } from '@/components/page';
import { RequireSession } from '@/components/require-session';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { Body, Caption, ErrorNotice, Heading, Notice, Panel, Row } from '@/components/ui/content-blocks';
import { Dialog } from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { useSession } from '@/features/session/session-provider';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { useMutation } from '@/hooks/use-mutation';
import { kindLabel } from '@/services/api-values';
import { dataSource } from '@/services/gateway';
import { canManageSpace, closeGroupDebate, createSpace, getSpace, isGroupId, joinSpace, leaveSpace, listSpaceDebates, listSpaces, type Space, type SpaceDebate } from '@/services/spaces-api';

const groups = '/account/groups' as const;
const draft = '/account/group-debate-create' as const;
const dashboard = '/account/group-participation' as const;
const roleLabel = { OWNER: '개설자', MANAGER: '운영진', MEMBER: '멤버' } as const;
const openSpace = (spaceId: string) => router.push({ pathname: groups, params: { spaceId } });
const openDebate = (id: string) => router.push({ pathname: '/discussions/[id]', params: { id } });

export default function GroupScreen() {
  const { spaceId } = useLocalSearchParams<{ spaceId?: string }>();
  const { revision } = useSession();
  return <Page title="그룹 토론" demo={false}>
    {dataSource !== 'api' ? <Notice>서버에 연결한 계정에서 그룹 토론을 이용할 수 있어요.</Notice> :
      <RequireSession key={revision}>
        {spaceId === undefined ? <GroupIndex /> : isGroupId(spaceId) ? <GroupRoom key={spaceId} spaceId={spaceId} /> :
          <><Notice>올바른 그룹 주소인지 확인해 주세요.</Notice><AppButton label="내 그룹 목록" onPress={() => router.replace(groups)} /></>}
      </RequireSession>}
  </Page>;
}

function GroupIndex() {
  const { resource, reload } = useFocusResource(listSpaces);
  const [editing, setEditing] = useState<'join' | 'create' | null>(null);
  return <>
    <Heading>내 그룹</Heading>
    <Body>그룹 토론은 해당 그룹에 가입한 사람에게만 보여요.</Body>
    <Row>
      <AppButton label="초대 코드로 가입" selected={editing === 'join'} onPress={() => setEditing((value) => value === 'join' ? null : 'join')} />
      <AppButton label="그룹 만들기" selected={editing === 'create'} onPress={() => setEditing((value) => value === 'create' ? null : 'create')} />
    </Row>
    {editing && <GroupEntryForm key={editing} mode={editing} onComplete={(space) => { setEditing(null); reload(); openSpace(space.id); }} />}
    <ResourceContent resource={resource} reload={reload}>{(spaces) => spaces.length ? <>
      {spaces.map((space) => <Panel key={space.id}>
        <Caption>{roleLabel[space.role]} · 멤버 {space.activeMemberCount}명{space.archived ? ' · 보관됨' : ''}</Caption>
        <AppButton label={space.name} onPress={() => openSpace(space.id)} />
      </Panel>)}
    </> : <Notice>아직 가입한 그룹이 없어요. 초대 코드로 가입하거나 새 그룹을 만들어 보세요.</Notice>}</ResourceContent>
  </>;
}

function GroupEntryForm({ mode, onComplete }: { mode: 'join' | 'create'; onComplete: (space: Space) => void }) {
  const [text, setText] = useState('');
  const [extra, setExtra] = useState('');
  const mutation = useMutation();
  const join = mode === 'join';
  return <Panel>
    <Heading>{join ? '그룹에 가입하기' : '새 그룹 만들기'}</Heading>
    <FormField label={join ? '초대 코드' : '그룹 이름'} value={text} onChangeText={setText} maxLength={join ? 32 : 50}
      autoCapitalize={join ? 'none' : 'sentences'} autoCorrect={!join} editable={!mutation.pending} />
    <FormField label={join ? '그룹 표시 이름 (선택)' : '그룹 설명 (선택)'} value={extra} onChangeText={setExtra}
      maxLength={join ? 30 : 255} editable={!mutation.pending} />
    {join && <Caption>비워 두면 내 닉네임을 사용해요.</Caption>}
    <ErrorNotice message={mutation.error} />
    <AppButton label={join ? '가입하기' : '그룹 개설하기'} variant="primary" loading={mutation.pending} disabled={!text.trim()}
      onPress={() => void mutation.run(() => join ? joinSpace(text.trim(), extra.trim()) : createSpace(text.trim(), extra.trim()), onComplete)} />
  </Panel>;
}

function GroupRoom({ spaceId }: { spaceId: string }) {
  const load = useCallback(async () => {
    const space = await getSpace(spaceId);
    return { space, debates: await listSpaceDebates(spaceId, canManageSpace(space)) };
  }, [spaceId]);
  const { resource, reload } = useFocusResource(load);
  return <ResourceContent resource={resource} reload={reload}>{({ space, debates }) =>
    <RoomContent space={space} debates={debates} reload={reload} />}</ResourceContent>;
}

function RoomContent({ space, debates, reload }: { space: Space; debates: SpaceDebate[]; reload: () => void }) {
  const [confirm, setConfirm] = useState<{ type: 'leave' } | { type: 'close'; item: SpaceDebate } | null>(null);
  const mutation = useMutation();
  const manager = canManageSpace(space);
  const writable = manager && !space.archived;
  const shown = debates.filter((item) => item.status !== 'DRAFT');
  const drafts = debates.filter((item) => item.status === 'DRAFT');
  const closeConfirm = () => { if (!mutation.pending) { mutation.reset(); setConfirm(null); } };
  return <>
    <Panel>
      <Caption>그룹 멤버 전용 · 멤버 {space.activeMemberCount}명 · {roleLabel[space.role]}</Caption>
      <Heading>{space.name}</Heading>
      {space.description ? <Body>{space.description}</Body> : null}
      {space.archived && <Caption>이 그룹은 보관되어 새 토론이나 초대를 만들 수 없어요.</Caption>}
      {manager && <Row>
        {writable && <AppButton label="그룹 토론 만들기" variant="primary"
          onPress={() => router.push({ pathname: draft, params: { spaceId: space.id } })} />}
        <AppButton label="초대 관리" onPress={() => router.push({ pathname: '/account/group-invites', params: { spaceId: space.id } })} />
        <AppButton label="참여 현황판" onPress={() => router.push({ pathname: dashboard, params: { spaceId: space.id } })} />
      </Row>}
    </Panel>
    <Heading>그룹 토론 목록</Heading>
    {shown.length === 0 && <Notice>아직 게시된 그룹 토론이 없어요.</Notice>}
    {shown.map((item) => <Panel key={item.id}>
      <Caption>{kindLabel(item.kind)} · {item.status === 'OPEN' ? '진행 중' : '종료'}</Caption>
      <AppButton label={item.title} onPress={() => openDebate(item.id)} />
      {manager && <Row>
        <AppButton label={`${item.title} 참여 현황`} onPress={() => router.push({ pathname: dashboard, params: { spaceId: space.id, debateId: item.id } })} />
        {item.status === 'OPEN' && <AppButton label={`${item.title} 조기 종료`} onPress={() => setConfirm({ type: 'close', item })} />}
      </Row>}
    </Panel>)}
    {manager && drafts.length > 0 && <>
      <Heading>게시 대기 초안</Heading>
      {drafts.map((item) => <Panel key={item.id}>
        <Caption>{kindLabel(item.kind)} · 초안</Caption>
        {writable ? <AppButton label={`${item.title} 초안 수정`} onPress={() => router.push({ pathname: draft, params: { spaceId: space.id, draftId: item.id } })} /> :
          <Body>{item.title}</Body>}
      </Panel>)}
    </>}
    <AppButton label="그룹 목록 새로고침" onPress={reload} />
    {space.role !== 'OWNER' && <AppButton label="그룹 나가기" variant="danger" onPress={() => setConfirm({ type: 'leave' })} />}
    <Dialog visible={confirm !== null} title={confirm?.type === 'leave' ? '그룹에서 나갈까요?' : '토론을 조기 종료할까요?'} onClose={closeConfirm}>
      <Body>{confirm?.type === 'leave' ? '나가면 그룹 토론을 볼 수 없어요. 다시 가입하려면 새 초대가 필요할 수 있어요.' :
        '토론은 바로 종료되고 새 입장과 의견을 등록할 수 없어요.'}</Body>
      <ErrorNotice message={mutation.error} />
      <AppButton label="취소" disabled={mutation.pending} onPress={closeConfirm} />
      <AppButton label={confirm?.type === 'leave' ? '나가기 확인' : '조기 종료 확인'} variant="danger" loading={mutation.pending}
        onPress={() => { if (confirm) void mutation.run(
          () => confirm.type === 'leave' ? leaveSpace(space.id) : closeGroupDebate(space.id, confirm.item.id),
          () => { setConfirm(null); if (confirm.type === 'leave') router.replace(groups); else reload(); }); }} />
    </Dialog>
  </>;
}
