import { checkedState } from '@/components/ui/choice-state';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { ErrorNotice } from '@/components/ui/content-blocks';
import { Dialog } from '@/components/ui/dialog';
import { haptic } from '@/components/ui/haptics';
import { Icon } from '@/components/ui/icon';
import { AppColors, AppControl, AppSpacing, AppTypography, StanceColors } from '@/constants/theme';
import { STANCE_LABEL } from '@/features/core/rules';
import { useMutation } from '@/hooks/use-mutation';
import { gateway } from '@/services/gateway';
import type { Membership, Stance } from '@/types/core';

// 근거 없이 입장 바꾸기: 화면 가운데 팝업. 지금 입장 칸은 고를 수 없게 흐리게 둔다.
export function StanceDialog({ visible, debateId, membership, onClose, onChanged }: {
  visible: boolean; debateId: string; membership: Membership | null; onClose: () => void; onChanged: () => void;
}) {
  const [picked, setPicked] = useState<Stance | null>(null);
  const mutation = useMutation();
  if (!membership) return null;
  const current = membership.currentStance;
  const close = () => { setPicked(null); mutation.reset(); onClose(); };
  const option = (side: Stance, big: boolean) => {
    const on = picked === side; const mine = current === side; const tone = StanceColors[side];
    return <Pressable key={side} accessibilityRole="radio" {...checkedState(on, mine || mutation.pending)} disabled={mine || mutation.pending}
      onPress={() => { haptic.select(); setPicked(side); }}
      style={[big ? styles.big : styles.small, { backgroundColor: on ? tone.text : big ? tone.tint : AppColors.soft, borderColor: on ? tone.text : 'transparent' }, mine && styles.mine]}>
      <Text style={[big ? styles.bigText : styles.smallText, { color: on ? AppColors.onPrimary : big ? tone.text : AppColors.textSecondary }]}>{STANCE_LABEL[side]}</Text>
      {on && <Icon name="check" size={18} color="#FFFFFF" strokeWidth={2.6} />}
    </Pressable>;
  };
  return <Dialog visible={visible} title="입장 바꾸기" onClose={close}>
    <Text style={styles.now}>지금 입장 · <Text style={{ color: StanceColors[current].text, fontWeight: '800' }}>{STANCE_LABEL[current]}</Text></Text>
    <View accessibilityRole="radiogroup" accessibilityLabel="바꿀 입장" style={styles.group}>
      <View style={styles.pair}>{(['PRO', 'CON'] as const).map((side) => option(side, true))}</View>
      {option('NEUTRAL', false)}
    </View>
    <ErrorNotice message={mutation.error} />
    <View style={styles.pair}>
      <AppButton flex label="취소" disabled={mutation.pending} onPress={close} />
      <AppButton flex label="바꾸기" variant="primary" disabled={!picked} loading={mutation.pending}
        onPress={() => picked && void mutation.run(() => gateway.changeStance({ debateId, stance: picked, version: membership.version }), () => { haptic.success(); setPicked(null); onChanged(); })} />
    </View>
  </Dialog>;
}

const styles = StyleSheet.create({
  now: { ...AppTypography.body, color: AppColors.textSecondary },
  group: { gap: AppSpacing.sm, paddingVertical: 4 },
  pair: { flexDirection: 'row', gap: AppSpacing.sm },
  big: { flex: 1, minHeight: 96, borderRadius: 18, borderWidth: 2, alignItems: 'center', justifyContent: 'center', gap: 4 },
  bigText: { fontSize: 22, lineHeight: 28, fontWeight: '900' },
  small: { minHeight: AppControl.chipHeight, borderRadius: AppControl.radius, borderWidth: 2, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  smallText: { ...AppTypography.label, fontSize: 14 },
  mine: { opacity: 0.35 },
});
