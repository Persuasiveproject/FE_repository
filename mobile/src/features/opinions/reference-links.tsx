import { checkedState } from '@/components/ui/choice-state';
import { useState } from 'react';
import { Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppColors, AppSpacing, AppSurfaces, AppTypography } from '@/constants/theme';
import { gateway } from '@/services/gateway';
import type { OpinionReference } from '@/types/core';

const CHALLENGE_REASONS = ['링크가 열리지 않아요', '의견과 관계없는 자료예요', '사실과 다른 자료예요', '광고·악성 사이트 같아요'] as const;

function host(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
}

export function ReferenceLinks({ references, own, right }: { references: OpinionReference[]; own: boolean; right: boolean }) {
  const [target, setTarget] = useState<OpinionReference | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [state, setState] = useState<{ busy: boolean; done: boolean; error: string | null }>({ busy: false, done: false, error: null });
  if (!references.length) return null;
  const open = (reference: OpinionReference) => { setTarget(reference); setReason(null); setState({ busy: false, done: false, error: null }); };
  const submit = async () => {
    if (!target || !reason || !gateway.challengeReference) return;
    setState({ busy: true, done: false, error: null });
    try { await gateway.challengeReference(target.id, reason); setState({ busy: false, done: true, error: null }); }
    catch (error) { setState({ busy: false, done: false, error: error instanceof Error ? error.message : '접수하지 못했어요.' }); }
  };
  return <View style={[styles.list, right && styles.right]}>
    {references.map((reference, index) => <View key={reference.id} style={styles.row}>
      {reference.url
        ? <Pressable accessibilityRole="link" accessibilityLabel={`근거 ${index + 1}, ${host(reference.url)} 열기`} onPress={() => void Linking.openURL(reference.url!)}
            style={({ pressed }) => [styles.chip, pressed && styles.pressed]}>
            <Text style={styles.mark}>근거 {index + 1}</Text>
            <Text numberOfLines={1} style={styles.link}>{host(reference.url)}</Text>
          </Pressable>
        : <View style={[styles.chip, styles.muted]}>
            <Text style={styles.mark}>근거 {index + 1}</Text>
            <Text style={styles.note}>{reference.status === 'UNSAFE' ? '안전하지 않은 링크' : '링크 확인 중'}</Text>
          </View>}
      {!own && !!gateway.challengeReference && reference.status === 'SAFE' && <Pressable accessibilityRole="button" accessibilityLabel={`근거 ${index + 1}에 이의 제기`} hitSlop={6}
        onPress={() => open(reference)} style={({ pressed }) => pressed && styles.pressed}>
        <Text style={styles.challenge}>이의 제기</Text>
      </Pressable>}
    </View>)}
    <Modal visible={!!target} transparent animationType="fade" onRequestClose={() => setTarget(null)}>
      <View style={styles.backdrop}>
        <View accessibilityViewIsModal style={styles.dialog}>
          <Text accessibilityRole="header" style={styles.title}>근거 링크 이의 제기</Text>
          {state.done ? <Text style={styles.body}>접수했어요. 운영진이 링크를 확인할게요.</Text>
            : <View accessibilityRole="radiogroup" accessibilityLabel="이의 제기 사유" style={styles.reasons}>
              {CHALLENGE_REASONS.map((label) => <Pressable key={label} accessibilityRole="radio" {...checkedState(reason === label)}
                onPress={() => setReason(label)} style={[styles.reason, reason === label && styles.reasonOn]}>
                <Text style={[styles.body, reason === label && styles.bold]}>{label}</Text>
              </Pressable>)}
            </View>}
          {!!state.error && <Text accessibilityLiveRegion="polite" style={styles.error}>{state.error}</Text>}
          {!state.done && <AppButton label="이의 제기하기" variant="primary" disabled={!reason} loading={state.busy} onPress={submit} />}
          <AppButton label="닫기" onPress={() => setTarget(null)} />
        </View>
      </View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  list: { gap: 6, alignItems: 'flex-start', maxWidth: '86%' },
  right: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  row: { flexDirection: 'row', alignItems: 'center', gap: AppSpacing.sm, maxWidth: '100%' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, paddingHorizontal: 10, borderRadius: 10,
    borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface, flexShrink: 1 },
  muted: { backgroundColor: AppColors.soft, borderColor: AppColors.soft },
  mark: { ...AppTypography.caption, fontWeight: '700', color: AppColors.text },
  link: { ...AppTypography.caption, color: AppColors.text, textDecorationLine: 'underline', flexShrink: 1 },
  note: { ...AppTypography.caption, color: AppColors.textSecondary, flexShrink: 1 },
  challenge: { ...AppTypography.caption, color: AppColors.textSecondary },
  pressed: { opacity: 0.6 },
  backdrop: { flex: 1, justifyContent: 'center', padding: AppSpacing.lg, backgroundColor: AppColors.scrim },
  dialog: { ...AppSurfaces.card, gap: AppSpacing.md, width: '100%', maxWidth: 420, alignSelf: 'center' },
  title: { ...AppTypography.heading, color: AppColors.text },
  body: { ...AppTypography.body, color: AppColors.text },
  bold: { fontWeight: '700' },
  reasons: { gap: AppSpacing.sm },
  reason: { minHeight: 44, borderRadius: 12, borderWidth: 1.5, borderColor: AppColors.border, paddingHorizontal: AppSpacing.md, justifyContent: 'center' },
  reasonOn: { borderColor: AppColors.primary, backgroundColor: AppColors.soft },
  error: { ...AppTypography.caption, color: AppColors.danger },
});
