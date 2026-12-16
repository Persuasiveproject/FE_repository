import { checkedState } from '@/components/ui/choice-state';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Page } from '@/components/page';
import { RequireSession } from '@/components/require-session';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { ErrorNotice } from '@/components/ui/content-blocks';
import { Icon } from '@/components/ui/icon';
import { displayName } from '@/components/ui/stance';
import { AppColors, AppSpacing, AppSurfaces, AppTypography } from '@/constants/theme';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { gateway } from '@/services/gateway';

const REASONS = ['욕설·비하 표현', '혐오·차별 표현', '광고·스팸', '개인정보 노출', '기타'] as const;
type Reason = typeof REASONS[number];
const DETAIL_MAX = 255;

export default function ReportScreen() {
  const { id, opinionId } = useLocalSearchParams<{ id: string; opinionId: string }>();
  const loader = useCallback(async () => {
    const [debate, opinion] = await Promise.all([gateway.getDebate(id), gateway.getOpinion(id, opinionId).catch(() => null)]);
    return { title: debate.title, author: opinion ? displayName(opinion.authorName, opinion.anonymousNo) : null };
  }, [id, opinionId]);
  const { resource, reload } = useFocusResource(loader);
  return <RequireSession><ResourceContent resource={resource} reload={reload}>{(target) =>
    <ReportFlow debateId={id} opinionId={opinionId} title={target.title} author={target.author} />}</ResourceContent></RequireSession>;
}

function ReportFlow({ debateId, opinionId, title, author }: { debateId: string; opinionId: string; title: string; author: string | null }) {
  const [step, setStep] = useState<'reason' | 'detail' | 'done'>('reason');
  const [reason, setReason] = useState<Reason | null>(null);
  const [detail, setDetail] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  const back = () => router.canGoBack() ? router.back() : router.replace({ pathname: '/discussions/[id]', params: { id: debateId } });
  const submit = async (text: string) => {
    if (state.busy || !gateway.reportOpinion) return;
    setState({ busy: true, error: null });
    try { await gateway.reportOpinion(opinionId, text); setState({ busy: false, error: null }); setStep('done'); }
    catch (error) { setState({ busy: false, error: error instanceof Error ? error.message : '신고하지 못했어요.' }); }
  };

  if (step === 'done') return <Page title="의견 신고" footer={<AppButton label="토론으로 돌아가기" variant="primary" onPress={back} />}>
    <View style={styles.center}>
      <Icon name="check" size={44} color={AppColors.text} strokeWidth={1.6} />
      <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.title}>신고를 접수했어요</Text>
    </View>
  </Page>;

  if (step === 'detail') return <Page title="의견 신고" footer={<>
    <AppButton label="신고 접수하기" variant="primary" disabled={!detail.trim()} loading={state.busy} onPress={() => void submit(detail.trim())} />
    <AppButton label="이전으로" disabled={state.busy} onPress={() => { setStep('reason'); setState({ busy: false, error: null }); }} />
  </>}>
    <Text accessibilityRole="header" style={styles.title}>신고 사유를 알려 주세요</Text>
    <View style={styles.card}>
      <Text style={styles.small}>선택한 사유</Text>
      <View style={styles.chosen}><Text style={styles.chosenText}>{reason}</Text><Icon name="check" size={20} color={AppColors.text} /></View>
    </View>
    <Text style={styles.label}>상세 내용</Text>
    <TextInput accessibilityLabel="상세 내용" value={detail} onChangeText={(text) => setDetail(text.slice(0, DETAIL_MAX))} multiline maxLength={DETAIL_MAX}
      style={styles.textarea} textAlignVertical="top" />
    <Text style={styles.small}>{detail.length} / {DETAIL_MAX}</Text>
    <ErrorNotice message={state.error ?? ''} />
    <Text style={styles.help}>신고 내용은 운영 정책에 따라 검토돼요.</Text>
  </Page>;

  return <Page title="의견 신고" footer={<>
    <AppButton label="신고하기" variant="primary" disabled={!reason} loading={state.busy}
      onPress={() => { if (reason === '기타') { setStep('detail'); setState({ busy: false, error: null }); } else if (reason) void submit(reason); }} />
    <AppButton label="취소" disabled={state.busy} onPress={back} />
  </>}>
    <Text accessibilityRole="header" style={styles.title}>어떤 문제인가요?</Text>
    <Text style={styles.sub}>신고할 내용을 선택해 주세요.</Text>
    <View style={styles.card}>
      <Text style={styles.small}>신고할 의견</Text>
      <Text numberOfLines={2} style={styles.cardTitle}>{title}</Text>
      {author && <Text style={styles.small}>{author}의 의견</Text>}
    </View>
    <View accessibilityRole="radiogroup" accessibilityLabel="신고 사유">
      {REASONS.map((label) => <Pressable key={label} accessibilityRole="radio" {...checkedState(reason === label)}
        onPress={() => setReason(label)} style={({ pressed }) => [styles.reason, pressed && styles.pressed]}>
        <Text style={[styles.reasonText, reason === label && styles.reasonOn]}>{label}</Text>
        <View style={[styles.radio, reason === label && styles.radioOn]}>{reason === label && <View style={styles.dot} />}</View>
      </Pressable>)}
    </View>
    <View style={styles.helpBox}><Text style={styles.help}>의견에 대한 단순한 반대는 신고 사유가 아니에요.</Text></View>
    <ErrorNotice message={state.error ?? ''} />
  </Page>;
}

const styles = StyleSheet.create({
  title: { ...AppTypography.title, color: AppColors.text },
  sub: { ...AppTypography.body, fontSize: 14, color: AppColors.textSecondary, marginTop: -AppSpacing.sm },
  card: { ...AppSurfaces.card },
  small: { ...AppTypography.caption, fontSize: 12, color: AppColors.textSecondary },
  cardTitle: { ...AppTypography.label, fontWeight: '700', color: AppColors.text },
  chosen: { flexDirection: 'row', alignItems: 'center', gap: AppSpacing.sm },
  chosenText: { ...AppTypography.heading, color: AppColors.text },
  label: { ...AppTypography.label, color: AppColors.text },
  reason: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56 },
  pressed: { opacity: 0.6 },
  reasonText: { ...AppTypography.body, fontSize: 16, color: AppColors.text },
  reasonOn: { fontWeight: '700' },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: AppColors.border, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: AppColors.primary },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: AppColors.primary },
  helpBox: { padding: AppSpacing.md, borderRadius: 14, backgroundColor: AppColors.soft },
  help: { ...AppTypography.caption, color: AppColors.textSecondary },
  textarea: { ...AppTypography.body, minHeight: 150, padding: AppSpacing.lg, borderRadius: 16, borderWidth: 1.5, borderColor: AppColors.border, color: AppColors.text },
  center: { flex: 1, minHeight: 420, alignItems: 'center', justifyContent: 'center', gap: AppSpacing.lg },
});
