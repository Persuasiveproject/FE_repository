import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { Page } from '@/components/page';
import { RequireSession } from '@/components/require-session';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { Body, Caption, ErrorNotice, Heading, Notice, Panel } from '@/components/ui/content-blocks';
import { Dialog } from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { AppColors, AppTypography } from '@/constants/theme';
import { useSession } from '@/features/session/session-provider';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { useMutation } from '@/hooks/use-mutation';
import { dataSource } from '@/services/gateway';
import { canManageSpace, getSpace, isGroupId, issueSpaceInvite, listSpaceInvites, revokeSpaceInvite, type Space, type SpaceInvite } from '@/services/spaces-api';

export default function GroupInvitesScreen() {
  const { spaceId } = useLocalSearchParams<{ spaceId?: string }>();
  const { revision } = useSession();
  return <Page title="그룹 초대 관리" demo={false}>
    {dataSource !== 'api' || !isGroupId(spaceId) ? <Notice>올바른 그룹 주소인지 확인해 주세요.</Notice> :
      <RequireSession key={revision}><Invites key={spaceId} spaceId={spaceId} /></RequireSession>}
  </Page>;
}
function Invites({ spaceId }: { spaceId: string }) {
  const load = useCallback(async () => {
    const space = await getSpace(spaceId);
    return { space, invites: canManageSpace(space) ? await listSpaceInvites(spaceId) : [] };
  }, [spaceId]);
  const { resource, reload } = useFocusResource(load);
  return <ResourceContent resource={resource} reload={reload}>{({ space, invites }) =>
    canManageSpace(space) ? <InviteContent space={space} invites={invites} reload={reload} /> : <Notice>그룹 운영진만 초대 코드를 관리할 수 있어요.</Notice>}
  </ResourceContent>;
}
function InviteContent({ space, invites, reload }: { space: Space; invites: SpaceInvite[]; reload: () => void }) {
  const [uses, setUses] = useState('1');
  const [newCode, setNewCode] = useState<SpaceInvite | null>(null);
  const [revoking, setRevoking] = useState<SpaceInvite | null>(null);
  const mutation = useMutation();
  const limit = Number(uses);
  const valid = /^\d+$/.test(uses) && limit >= 1 && limit <= 10000;
  const close = () => { if (!mutation.pending) { setRevoking(null); mutation.reset(); } };
  const active = invites.filter((invite) => invite.active);
  return <>
    <Heading>{space.name}</Heading>
    {!space.archived && <Panel>
      <Heading>초대 코드 발급</Heading>
      <FormField label="가입 가능 인원" value={uses} onChangeText={setUses} keyboardType="number-pad" maxLength={5} editable={!mutation.pending} />
      <Caption>최대 10,000명 · 발급 후 7일 동안 사용할 수 있어요.</Caption>
      <ErrorNotice message={!revoking ? mutation.error : ''} />
      <AppButton label="초대 코드 만들기" variant="primary" disabled={!valid || revoking !== null} loading={mutation.pending && !revoking}
        onPress={() => void mutation.run(() => issueSpaceInvite(space.id, limit), (invite) => { setNewCode(invite); reload(); })} />
      {newCode && <Text accessibilityLiveRegion="polite" selectable style={styles.code}>새 코드: {newCode.code}</Text>}
    </Panel>}
    <Heading>사용 가능한 코드</Heading>
    {active.length === 0 && <Notice>지금 사용할 수 있는 초대 코드가 없어요.</Notice>}
    {active.map((invite) => <Panel key={invite.id}>
      <Text selectable style={styles.code}>{invite.code}</Text>
      <Caption>사용 {invite.useCount}회{invite.maxUses === null ? '' : ` / ${invite.maxUses}회`}{invite.expiresAt ? ` · ${new Date(invite.expiresAt).toLocaleString('ko-KR')} 만료` : ''}</Caption>
      <AppButton label={`코드 ${invite.code} 폐기`} onPress={() => { mutation.reset(); setRevoking(invite); }} />
    </Panel>)}
    <Dialog visible={revoking !== null} title="이 초대 코드를 폐기할까요?" onClose={close}>
      <Body>아직 가입하지 않은 사람은 이 코드로 더 이상 가입할 수 없어요.</Body>
      <ErrorNotice message={mutation.error} />
      <AppButton label="취소" disabled={mutation.pending} onPress={close} />
      <AppButton label="코드 폐기 확인" variant="danger" loading={mutation.pending}
        onPress={() => { if (revoking) void mutation.run(() => revokeSpaceInvite(space.id, revoking.id), () => {
          if (newCode?.id === revoking.id) setNewCode(null);
          setRevoking(null); reload();
        }); }} />
    </Dialog>
  </>;
}
const styles = StyleSheet.create({ code: { ...AppTypography.heading, color: AppColors.text } });
