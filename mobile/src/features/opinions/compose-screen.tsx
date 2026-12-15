import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Page } from '@/components/page';
import { RequireSession } from '@/components/require-session';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { FormField } from '@/components/ui/form-field';
import { ErrorNotice, Notice } from '@/components/ui/content-blocks';
import { CoachPanel } from './coach-panel';
import { linkError, MAX_LINKS } from './link-editor';
import { StyleSheet, Text, View } from 'react-native';
import { AnonAvatar, displayName } from '@/components/ui/stance';
import { AppColors, AppControl, AppSpacing, AppTypography, StanceColors } from '@/constants/theme';
import { getPublicPosts } from '@/services/public-debate-api';
import { isClosed, LIMITS, STANCE_LABEL, validateOpinion } from '@/features/core/rules';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { useMutation } from '@/hooks/use-mutation';
import { dataSource, gateway } from '@/services/gateway';
import type { CoachResult, Debate, Opinion, Stance } from '@/types/core';
import { useSession } from '@/features/session/session-provider';

export default function ComposeScreen({ reply = false }: { reply?: boolean }) {
  const { revision } = useSession();
  return <ComposeContent key={revision} reply={reply} />;
}
function ComposeContent({ reply = false }: { reply?: boolean }) {
  const { id, opinionId } = useLocalSearchParams<{ id: string; opinionId?: string }>();
  const loader = useCallback(async () => ({ debate: await gateway.getDebate(id), parent: reply && opinionId ? await gateway.getOpinion(id, opinionId) : null }), [id, opinionId, reply]);
  const { resource, reload } = useFocusResource(loader);
  const title = reply ? '답글 · 반박 작성' : '의견 작성';
  if (resource.status === 'success') return <RequireSession><ComposeForm {...resource.data} reply={reply} title={title} /></RequireSession>;
  return <Page title={title}><RequireSession><ResourceContent resource={resource} reload={reload}>{() => null}</ResourceContent></RequireSession></Page>;
}
function ComposeForm({ debate, parent, reply, title }: { debate: Debate; parent: Opinion | null; reply: boolean; title: string }) {
  const [content, setContent] = useState('');
  // 근거 링크는 다른 화면으로 가지 않고 입력칸 아래에서 바로 쓴다. 주소를 넣으면 다음 칸이 생긴다(최대 3개).
  const [links, setLinks] = useState<string[]>(['']);
  const filled = links.map((link) => link.trim()).filter(Boolean);
  const badLink = filled.find((link) => linkError(link));
  const references = filled;
  const [requestId] = useState(() => `opinion-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const mutation = useMutation();
  // 작성 코치: 올리기 전에 확인한다. 공격 표현이면 고치기 전에는 올리지 않는다(서버도 같은 판정으로 막는다).
  const [coach, setCoach] = useState<CoachResult | null>(null);
  const [checking, setChecking] = useState(false);
  if (dataSource === 'api' ? debate.status === 'CLOSED' : isClosed(debate)) return <Page title={title}><Notice>종료된 토론에는 글을 작성할 수 없습니다.</Notice></Page>;
  if (!debate.membership) return <Page title={title}><Notice>입장을 선택하고 토론에 참여한 뒤 의견을 남길 수 있습니다.</Notice>
    <AppButton label="입장 선택" onPress={() => router.navigate({ pathname: '/discussions/[id]/join', params: { id: debate.id } })} /></Page>;
  if (reply && !parent) return <Page title={title}><Notice>답글을 작성할 원래 의견을 찾을 수 없습니다.</Notice></Page>;
  const post = (text: string) => void mutation.run(() => gateway.postOpinion({ debateId: debate.id, parentId: parent?.id, content: text, references }, requestId), () => {
    if (parent) router.replace({ pathname: '/discussions/[id]/threads/[opinionId]', params: { id: debate.id, opinionId: parent.id } });
    else router.replace({ pathname: '/discussions/[id]', params: { id: debate.id } });
  });
  async function submit() {
    if (gateway.coachOpinion) {
      setChecking(true);
      const result = await gateway.coachOpinion({ debateId: debate.id, parentId: parent?.id, content })
        .catch((): CoachResult => ({ verdict: 'UNAVAILABLE', reasons: [], suggestion: null }));
      setChecking(false);
      if (result.verdict === 'SUGGEST') { setCoach(result); return; }
    }
    post(content);
  }
  const stance = debate.membership.currentStance;
  const setLink = (index: number, value: string) => setLinks((current) => {
    const next = current.map((link, at) => at === index ? value : link).filter((link, at, all) => link.trim() || at === all.length - 1);
    return next.length < MAX_LINKS && next[next.length - 1]?.trim() ? [...next, ''] : next;
  });
  const footer = coach ? undefined : <>
    <ErrorNotice message={mutation.error} />
    <AppButton label={checking ? '표현 확인 중' : reply ? '답글 남기기' : `${STANCE_LABEL[stance]} 쪽에 남기기`} variant="primary"
      disabled={!!validateOpinion(content) || checking || !!badLink} loading={mutation.pending || checking} onPress={() => void submit()} />
  </>;
  return <Page title={title} footer={footer}>
    <Text numberOfLines={1} style={styles.debateTitle}>{debate.title}</Text>
    <View style={styles.me}>
      <AnonAvatar authorName="" anonymousNo={debate.identityMode === 'REAL_NAME' ? null : debate.membership.anonymousNo ?? null} size={36} />
      <Text style={styles.meTitle}>{debate.identityMode === 'REAL_NAME' ? '그룹 표시 이름으로 작성해요' : `이 토론에서 나는 ${debate.membership.anonymousNo ? displayName('', debate.membership.anonymousNo) : '익명'}`}</Text>
      <Text style={[styles.stance, { color: StanceColors[stance].text }]}>{STANCE_LABEL[stance]}</Text>
    </View>
    {parent && <View style={styles.parent}><Text style={styles.parentWho}>{parent.namedAuthor ? parent.authorName : displayName(parent.authorName, parent.anonymousNo)}에게 답글</Text><Text numberOfLines={4} style={styles.parentBody}>{parent.content}</Text></View>}
    {!parent && <OtherSide debateId={debate.id} mine={stance} />}
    <FormField label="한마디" value={content} onChangeText={(text) => { setContent(text); setCoach(null); }} maxLength={LIMITS.opinion} counter multiline
      placeholder="근거를 들어 생각을 적어 주세요" style={{ minHeight: 200 }} />
    {dataSource === 'api' && <View style={styles.links}>
      <Text style={styles.linkTitle}>근거 링크 <Text style={styles.linkOptional}>선택 · 최대 {MAX_LINKS}개</Text></Text>
      {links.map((link, index) => { const error = link.trim() && linkError(link) ? linkError(link) : undefined;
        return <FormField key={index} label="" accessibilityLabel={`근거 링크 ${index + 1}`} value={link} onChangeText={(value) => setLink(index, value)}
          placeholder="https://" keyboardType="url" autoCapitalize="none" autoCorrect={false} error={error} />; })}
    </View>}
    {coach && <CoachPanel original={content} result={coach} stance={stance} pending={mutation.pending}
      onUseSuggestion={() => post(coach.suggestion!)}
      onEdit={() => { if (coach.suggestion) setContent(coach.suggestion); setCoach(null); }} />}
  </Page>;
}

// 내가 답할 상대편에서 공감을 가장 많이 받은 한마디. 무엇에 답할지 보면서 쓸 수 있게 한다(찬반 비율은 쓰지 않는다).
function OtherSide({ debateId, mine }: { debateId: string; mine: Stance }) {
  const other: Stance | null = mine === 'PRO' ? 'CON' : mine === 'CON' ? 'PRO' : null;
  const loader = useCallback(async () => other && dataSource === 'api' ? (await getPublicPosts(debateId, { sort: 'upvotes', stance: other })).items[0] ?? null : null, [debateId, other]);
  const { resource } = useFocusResource(loader);
  if (!other || resource.status !== 'success' || !resource.data) return null;
  const top = resource.data;
  return <View style={[styles.other, { borderLeftColor: StanceColors[other].bar }]}>
    <Text style={[styles.otherLabel, { color: StanceColors[other].text }]}>{STANCE_LABEL[other]} 쪽에서 공감 많은 한마디 · 공감 {top.upvoteCount}</Text>
    <Text numberOfLines={4} style={styles.otherBody}>{top.content}</Text>
  </View>;
}

const styles = StyleSheet.create({
  debateTitle: { ...AppTypography.caption, fontSize: 14, color: AppColors.textSecondary },
  me: { flexDirection: 'row', alignItems: 'center', gap: AppSpacing.md, minHeight: AppControl.height + 8, paddingHorizontal: 14, borderRadius: AppControl.radius, backgroundColor: AppColors.soft },
  meTitle: { ...AppTypography.label, fontWeight: '700', color: AppColors.text, flex: 1 },
  stance: { ...AppTypography.label, fontWeight: '800' },
  parent: { gap: 4, padding: 14, borderRadius: AppControl.radius, backgroundColor: AppColors.soft },
  parentWho: { ...AppTypography.caption, fontWeight: '700', color: AppColors.textSecondary },
  parentBody: { ...AppTypography.body, color: AppColors.text },
  other: { gap: 4, paddingLeft: 12, borderLeftWidth: 3 },
  otherLabel: { ...AppTypography.caption, fontWeight: '700' },
  otherBody: { ...AppTypography.body, fontSize: 14, color: AppColors.text },
  links: { gap: AppSpacing.sm },
  linkTitle: { ...AppTypography.label, fontSize: 14, fontWeight: '700', color: AppColors.text },
  linkOptional: { ...AppTypography.caption, fontSize: 12, fontWeight: '400', color: AppColors.textSecondary },
});
