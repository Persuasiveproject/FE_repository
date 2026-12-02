import { useCallback } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { Sheet } from '@/components/ui/sheet';
import { AppColors, AppSpacing, AppTypography, StanceColors } from '@/constants/theme';
import { STANCE_LABEL } from '@/features/core/rules';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { dataSource } from '@/services/gateway';
import { getStanceEvents } from '@/services/remaining-api';
import type { Membership } from '@/types/core';

// 내 입장 흐름: 처음 입장 → 바꿀 때마다 점 하나 → 지금 입장(진하게). 영업으로 바뀐 경우 표시를 붙인다.
// 서버 이력에는 어떤 의견에 설득됐는지(의견 내용)가 없어 표시만 붙인다.
export function StanceHistorySheet({ visible, debateId, membership, onClose, onChange }: {
  visible: boolean; debateId: string; membership: Membership; onClose: () => void; onChange?: () => void;
}) {
  const loader = useCallback(async () => visible && dataSource === 'api' ? getStanceEvents(debateId) : [], [visible, debateId]);
  const { resource } = useFocusResource(loader);
  const events = resource.status === 'success' ? [...resource.data].sort((a, b) => Date.parse(a.changedAt) - Date.parse(b.changedAt)) : [];
  const when = (at: string) => new Date(at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const steps = [
    { key: 'start', stance: membership.initialStance, label: '처음 입장', meta: null as string | null, persuaded: false },
    ...events.map((event) => ({ key: event.id, stance: event.toStance, label: `${STANCE_LABEL[event.fromStance]} → ${STANCE_LABEL[event.toStance]}`, meta: when(event.changedAt), persuaded: event.persuasionId !== null })),
  ];
  return <Sheet visible={visible} title="내 입장 흐름" onClose={onClose}
    footer={onChange ? <AppButton label="입장 바꾸기" onPress={() => { onClose(); onChange(); }} /> : undefined}>
    {resource.status === 'error' && <Text style={styles.note}>{resource.error.message}</Text>}
    <View style={styles.timeline}>
      {steps.map((step, i) => { const last = i === steps.length - 1; const tone = StanceColors[step.stance];
        return <View key={step.key} style={styles.step}>
          <View style={styles.rail}>
            <View style={[styles.dot, { backgroundColor: last ? tone.text : tone.bar }, last && styles.dotNow]} />
            {!last && <View style={styles.line} />}
          </View>
          <View style={styles.body}>
            <View style={styles.row}>
              <Text style={[styles.label, last && { color: tone.text }]}>{i === 0 ? `${step.label} · ${STANCE_LABEL[step.stance]}` : step.label}</Text>
              {last && <Text style={[styles.now, { backgroundColor: tone.tint, color: tone.text }]}>지금</Text>}
            </View>
            {!!step.meta && <Text style={styles.meta}>{step.meta}{step.persuaded ? ' · 영업으로 바뀜' : ''}</Text>}
          </View>
        </View>; })}
    </View>
    {resource.status === 'success' && events.length === 0 && <Text style={styles.note}>아직 입장을 바꾼 적이 없어요</Text>}
  </Sheet>;
}

const styles = StyleSheet.create({
  timeline: { paddingTop: AppSpacing.xs },
  step: { flexDirection: 'row', gap: AppSpacing.md, minHeight: 56 },
  rail: { width: 16, alignItems: 'center' },
  dot: { width: 12, height: 12, borderRadius: 6, marginTop: 5 },
  dotNow: { width: 16, height: 16, borderRadius: 8, marginTop: 3 },
  line: { flex: 1, width: 2, backgroundColor: AppColors.border, marginVertical: 4 },
  body: { flex: 1, gap: 2, paddingBottom: AppSpacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { ...AppTypography.label, color: AppColors.text },
  now: { ...AppTypography.caption, fontSize: 11, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  meta: { ...AppTypography.caption, color: AppColors.textSecondary },
  note: { ...AppTypography.body, fontSize: 14, color: AppColors.textSecondary },
});
