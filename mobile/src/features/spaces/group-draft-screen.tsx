import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Page } from '@/components/page';
import { RequireSession } from '@/components/require-session';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { Body, Caption, ErrorNotice, Heading, Notice, Panel, Row } from '@/components/ui/content-blocks';
import { Dialog } from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { AppSpacing } from '@/constants/theme';
import { useSession } from '@/features/session/session-provider';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { useMutation } from '@/hooks/use-mutation';
import { newOperationKey } from '@/services/basic-auth';
import { dataSource } from '@/services/gateway';
import { getPublicCategories } from '@/services/public-api';
import { canManageSpace, getGroupDraft, getSpace, isGroupId, publishGroupDraft, saveGroupDraft, type GroupDraft, type GroupDraftInput, type Space } from '@/services/spaces-api';
import type { CategoryDto } from '@/types/api';
import type { GroupIdentity, GroupResultVisibility, RoomDebateKind } from '@/types/core';

const target = '/account/group-debate-create' as const;
const kinds = [{ value: 'QUICK', label: '간단토론' }, { value: 'ENDLESS', label: '끝장토론' }, { value: 'CUSTOM', label: '맞춤토론' }] as const;
const identities = [{ value: 'ANONYMOUS', label: '익명' }, { value: 'REAL_NAME', label: '그룹 표시 이름' }] as const;
const results = [{ value: 'ALL_MEMBERS', label: '그룹 멤버' }, { value: 'MANAGERS_ONLY', label: '운영진만' }] as const;

export default function GroupDraftScreen() {
  const { spaceId, draftId } = useLocalSearchParams<{ spaceId?: string; draftId?: string }>();
  const { revision } = useSession();
  return <Page title={draftId ? '그룹 초안 수정' : '그룹 토론 만들기'} demo={false}>
    {dataSource !== 'api' || !isGroupId(spaceId) || (draftId !== undefined && !isGroupId(draftId)) ?
      <Notice>올바른 그룹 토론 주소인지 확인해 주세요.</Notice> :
      <RequireSession key={revision}><GroupDraftContent key={`${spaceId}/${draftId ?? ''}`} spaceId={spaceId} draftId={draftId} /></RequireSession>}
  </Page>;
}
function GroupDraftContent({ spaceId, draftId }: { spaceId: string; draftId?: string }) {
  const load = useCallback(async () => {
    const space = await getSpace(spaceId);
    if (!canManageSpace(space) || space.archived) return { space, categories: [], initial: null };
    const [categories, initial] = await Promise.all([getPublicCategories(), draftId ? getGroupDraft(spaceId, draftId) : Promise.resolve(null)]);
    return { space, categories, initial };
  }, [spaceId, draftId]);
  const { resource, reload } = useFocusResource(load);
  return <ResourceContent resource={resource} reload={reload}>{({ space, categories, initial }) =>
    !canManageSpace(space) ? <Notice>그룹 운영진만 토론을 만들 수 있어요.</Notice> :
      space.archived ? <Notice>보관된 그룹에는 새 토론을 게시할 수 없어요.</Notice> :
        <DraftForm space={space} categories={categories} initial={initial} />
  }</ResourceContent>;
}

function Choices<T extends string>({ title, items, value, onSelect, disabled }: {
  title: string; items: readonly { value: T; label: string }[]; value: T; onSelect: (value: T) => void; disabled: boolean;
}) {
  return <View style={styles.field}>
    <Caption>{title}</Caption>
    <View accessibilityRole="group" accessibilityLabel={title}><Row>
      {items.map((item) => <AppButton key={item.value} label={item.label} selected={value === item.value} disabled={disabled} onPress={() => onSelect(item.value)} />)}
    </Row></View>
  </View>;
}
function DraftForm({ space, categories, initial }: { space: Space; categories: CategoryDto[]; initial: GroupDraft | null }) {
  const [saved, setSaved] = useState(initial);
  const [kind, setKind] = useState<RoomDebateKind>(initial?.kind ?? 'QUICK');
  const [categoryId, setCategory] = useState(initial?.categoryId ?? '');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [content, setContent] = useState(initial?.content ?? '');
  const [duration, setDuration] = useState(String(initial?.durationMinutes ?? 10));
  const [identityMode, setIdentity] = useState<GroupIdentity>(initial?.identityMode ?? space.identityMode);
  const [resultVisibility, setResult] = useState<GroupResultVisibility>(initial?.resultVisibility ?? 'ALL_MEMBERS');
  const [confirm, setConfirm] = useState(false);
  const [publishStarted, setPublishStarted] = useState(false);
  const publishKey = useRef<string | undefined>(undefined);
  const saving = useMutation();
  const posting = useMutation();
  const busy = saving.pending || posting.pending;
  const locked = busy || publishStarted;
  const minutes = kind === 'ENDLESS' ? null : Number(duration);
  const limit = kind === 'QUICK' ? 15 : 10080;
  const maxContent = kind === 'QUICK' ? 250 : 1000;
  const durationValid = minutes === null || (/^\d+$/.test(duration) && minutes >= 5 && minutes <= limit);
  const valid = categories.some((item) => item.id === categoryId) && !!title.trim() && !!content.trim() && content.trim().length <= maxContent && durationValid;
  const input: GroupDraftInput = { kind, categoryId, title: title.trim(), content: content.trim(), durationMinutes: minutes, identityMode, resultVisibility };
  const dirty = !saved || (Object.keys(input) as (keyof GroupDraftInput)[]).some((key) => saved[key] !== input[key]);

  const persist = () => void saving.run(() => saveGroupDraft(space.id, input, saved?.id), (value) => {
    setSaved(value);
    if (!initial) router.replace({ pathname: target, params: { spaceId: space.id, draftId: value.id } });
  });
  const publish = () => {
    if (!saved || dirty) return;
    if (!publishKey.current) publishKey.current = newOperationKey('group-publish');
    const key = publishKey.current;
    setPublishStarted(true);
    void posting.run(() => publishGroupDraft(saved.id, key), () => {
      setConfirm(false);
      router.replace({ pathname: '/account/groups', params: { spaceId: space.id } });
    });
  };
  const close = () => { if (!posting.pending) setConfirm(false); };
  const editKind = (value: RoomDebateKind) => {
    if (kind !== value && value !== 'ENDLESS') setDuration(value === 'CUSTOM' ? '30' : '10');
    setKind(value);
  };

  return <>
    <Panel><Caption>그룹 전용 · {space.name}</Caption><Body>게시 비용은 0코인이에요. 그룹에 가입한 사람만 이 토론을 볼 수 있어요.</Body></Panel>
    {categories.length === 0 && <Notice>선택할 수 있는 토론 주제가 없어요.</Notice>}
    <Choices title="토론 방식" value={kind} items={kinds} onSelect={editKind} disabled={locked} />
    <Choices title="주제" value={categoryId} items={categories.map((category) => ({ value: category.id, label: category.name }))}
      onSelect={setCategory} disabled={locked} />
    <FormField label="질문" value={title} onChangeText={setTitle} maxLength={100} counter editable={!locked} />
    <FormField label="설명" value={content} onChangeText={setContent} maxLength={maxContent} multiline counter editable={!locked}
      error={content.trim().length > maxContent ? `설명을 ${maxContent.toLocaleString('ko-KR')}자 안으로 줄여 주세요.` : undefined} />
    {kind !== 'ENDLESS' ? <FormField label="진행 시간 (분)" value={duration} onChangeText={setDuration} keyboardType="number-pad"
      maxLength={5} placeholder={`5~${limit.toLocaleString('ko-KR')}`} editable={!locked}
      error={!durationValid ? `5~${limit.toLocaleString('ko-KR')}분을 숫자로 적어 주세요.` : undefined} /> :
      <Caption>끝장토론은 게시 후 3일 동안 열려요.</Caption>}
    <Choices title="의견에 표시할 이름" value={identityMode} items={identities} onSelect={setIdentity} disabled={locked} />
    <Choices title="최종 통계를 볼 수 있는 사람" value={resultVisibility} items={results} onSelect={setResult} disabled={locked} />
    <ErrorNotice message={saving.error} />
    {!!saving.error && !saved && <Caption>저장 결과가 불확실하면 그룹의 게시 대기 초안 목록을 먼저 확인하세요.</Caption>}
    {saved && !dirty && <Notice>초안을 저장했어요. 공개하기 전에는 운영진만 볼 수 있어요.</Notice>}
    {publishStarted && !confirm && posting.error && <ErrorNotice message={posting.error} />}
    <AppButton label="그룹 초안으로 저장" loading={saving.pending} disabled={locked || !valid || !dirty} onPress={persist} />
    <AppButton label={publishStarted ? '그룹 게시 다시 확인' : '그룹에 게시하기'} variant="primary"
      disabled={!saved || dirty || busy} onPress={() => { posting.reset(); setConfirm(true); }} />
    <Dialog visible={confirm} title="이 그룹에 토론을 게시할까요?" onClose={close}>
      <Heading>{saved?.title}</Heading>
      <Body>그룹 멤버가 토론을 보고 참여할 수 있게 됩니다.</Body>
      <ErrorNotice message={posting.error} />
      <AppButton label="닫기" disabled={posting.pending} onPress={close} />
      <AppButton label="게시 확인" variant="primary" loading={posting.pending} onPress={publish} />
    </Dialog>
  </>;
}

const styles = StyleSheet.create({ field: { gap: AppSpacing.sm } });
