import { checkedState } from '@/components/ui/choice-state';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CategoryChip } from '@/components/ui/category-chip';
import { Icon } from '@/components/ui/icon';
import { AppColors, AppSpacing, AppTypography, StanceColors } from '@/constants/theme';
import { Page } from '@/components/page';
import { RequireSession } from '@/components/require-session';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { Body, Caption, ErrorNotice, Heading, Notice, Panel } from '@/components/ui/content-blocks';
import { isClosed, STANCE_LABEL } from '@/features/core/rules';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { useMutation } from '@/hooks/use-mutation';
import { useSession } from '@/features/session/session-provider';
import { dataSource, gateway } from '@/services/gateway';
import type { Debate, Opinion, Stance } from '@/types/core';

// 찬성·반대는 앱 전체에서 쓰는 색의 큰 카드로, 유보는 그 아래 작은 선택지로. 고르면 색이 채워진다.
function StancePicker({ value, onChange, disabled }: { value: Stance | ''; onChange: (value: Stance) => void; disabled?: boolean }) {
  return <View accessibilityRole="radiogroup" accessibilityLabel="참여 입장" style={styles.picker}>
    <View style={styles.pair}>
      {(['PRO', 'CON'] as const).map((side) => { const on = value === side; const color = StanceColors[side];
        return <Pressable key={side} accessibilityRole="radio" {...checkedState(on, disabled)} disabled={disabled} onPress={() => onChange(side)}
          style={({ pressed }) => [styles.side, { borderColor: color.text, backgroundColor: on ? color.text : color.tint }, pressed && !on && styles.pressed]}>
          <Text style={[styles.sideLabel, { color: on ? AppColors.onPrimary : color.text }]}>{STANCE_LABEL[side]}</Text>
          {on && <Icon name="check" size={22} color="#FFFFFF" strokeWidth={2.6} />}
        </Pressable>; })}
    </View>
    <Pressable accessibilityRole="radio" {...checkedState(value === 'NEUTRAL', disabled)} disabled={disabled} onPress={() => onChange('NEUTRAL')}
      style={({ pressed }) => [styles.neutral, value === 'NEUTRAL' && styles.neutralOn, pressed && styles.pressed]}>
      <Text style={[styles.neutralText, value === 'NEUTRAL' && styles.neutralTextOn]}>아직 모르겠어요 · 유보</Text>
    </Pressable>
  </View>;
}

export default function StanceScreen({ mode }: { mode: 'join' | 'change' }) {
  const { revision } = useSession();
  return <StanceContent key={revision} mode={mode} />;
}
function StanceContent({ mode }: { mode: 'join' | 'change' }) {
  const { id, opinionId } = useLocalSearchParams<{ id: string; opinionId?: string }>();
  const loader = useCallback(async () => {
    const debate = await gateway.getDebate(id);
    const opinions = await gateway.listOpinions(id);
    // 펼친 답글의 '영업'으로 진입해도 선택한 근거가 화면에 보이도록 포함합니다.
    if (opinionId && !opinions.some((item) => item.id === opinionId)) opinions.push(await gateway.getOpinion(id, opinionId));
    return { debate, opinions };
  }, [id, opinionId]);
  const { resource, reload } = useFocusResource(loader);
  return <Page title={mode === 'join' ? '입장 선택' : '투표 · 입장 변경'}><RequireSession>
    <ResourceContent resource={resource} reload={reload}>{(data) => <StanceForm {...data} mode={mode} selectedOpinionId={opinionId} reload={reload} />}</ResourceContent>
  </RequireSession></Page>;
}
function StanceForm({ debate, opinions, mode, selectedOpinionId, reload }: { debate: Debate; opinions: Opinion[]; mode: 'join' | 'change'; selectedOpinionId?: string; reload: () => void }) {
  const [stance, setStance] = useState<Stance | ''>(mode === 'change' ? debate.membership?.currentStance ?? '' : '');
  const [source, setSource] = useState(selectedOpinionId ?? '');
  const mutation = useMutation();
  const { profile } = useSession();
  const closed = dataSource === 'api' ? debate.status === 'CLOSED' : isClosed(debate);
  function openRoom() { router.replace({ pathname: '/discussions/[id]', params: { id: debate.id } }); }
  if (closed) return <><Notice>종료된 토론에서는 입장을 선택하거나 변경할 수 없습니다.</Notice><AppButton label="토론 보기" onPress={openRoom} /></>;
  if (mode === 'change' && !debate.membership) return <><Notice>먼저 토론에 참여해 주세요.</Notice><AppButton label="입장 선택" onPress={() => router.replace({ pathname: '/discussions/[id]/join', params: { id: debate.id } })} /></>;
  if (mode === 'join' && debate.membership) return <><Notice>이미 참여 중입니다.</Notice><AppButton label="토론 보기" onPress={openRoom} /></>;
  return <>
    <View style={styles.head}>
      <View style={styles.headMeta}><CategoryChip name={debate.category} size="md" /><Text style={styles.headKind}>{debate.type === 'ENDLESS' ? '끝장토론' : '간단토론'} · 손님 {debate.participants}명</Text></View>
      <Text accessibilityRole="header" style={styles.headTitle}>{debate.title}</Text>
      {!!debate.description && <Text numberOfLines={3} style={styles.headBody}>{debate.description}</Text>}
    </View>
    {mode === 'change' && <>
      <Caption>최초 입장 · {debate.membership ? STANCE_LABEL[debate.membership.initialStance] : ''}</Caption>
      <Heading>어떤 의견이 생각을 바꿨나요?</Heading>
      <AppButton label="근거 없이 변경" selected={!source} onPress={() => setSource('')} />
      {opinions.filter((item) => item.authorId !== profile?.id).map((item) => <Panel key={item.id}>
        <Caption>{item.authorName} · {STANCE_LABEL[item.stance]}</Caption><Body>{item.content}</Body>
        <AppButton label="이 의견 선택" selected={source === item.id} onPress={() => setSource(item.id)} />
      </Panel>)}
    </>}
    <Heading>{mode === 'join' ? '어느 쪽에 서 볼까요?' : '지금 어느 쪽인가요?'}</Heading>
    <StancePicker value={stance} onChange={setStance} disabled={mutation.pending} />
    <ErrorNotice message={mutation.error} />
    <AppButton label={mode === 'join' ? '이 입장으로 참여하기' : '입장 변경'} variant="primary" loading={mutation.pending}
      disabled={!stance || (mode === 'change' && stance === debate.membership?.currentStance)}
      onPress={() => { if (!stance) return; void mutation.run(() => mode === 'join' ? gateway.joinDebate(debate.id, stance) : gateway.changeStance({ debateId: debate.id, stance, opinionId: source || undefined, version: debate.membership!.version }), openRoom); }} />
    {!!mutation.error && <AppButton label="최신 상태 다시 불러오기" onPress={reload} />}
  </>;
}

const styles = StyleSheet.create({
  head: { gap: AppSpacing.sm },
  headMeta: { flexDirection: 'row', alignItems: 'center', gap: AppSpacing.sm },
  headKind: { ...AppTypography.caption, color: AppColors.textSecondary },
  headTitle: { ...AppTypography.title, fontSize: 22, lineHeight: 30, color: AppColors.text },
  headBody: { ...AppTypography.body, color: AppColors.textSecondary },
  picker: { gap: AppSpacing.sm },
  pair: { flexDirection: 'row', gap: AppSpacing.sm },
  side: { flex: 1, minHeight: 120, borderRadius: 22, borderWidth: 2, alignItems: 'center', justifyContent: 'center', gap: 6 },
  sideLabel: { fontSize: 26, lineHeight: 32, fontWeight: '900' },
  neutral: { minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: AppColors.soft },
  neutralOn: { backgroundColor: AppColors.primary },
  neutralText: { ...AppTypography.label, fontSize: 15, color: AppColors.textSecondary },
  neutralTextOn: { color: AppColors.onPrimary, fontWeight: '800' },
  pressed: { opacity: 0.75 },
});
