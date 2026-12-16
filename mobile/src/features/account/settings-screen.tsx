import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Page } from '@/components/page';
import { RequireSession } from '@/components/require-session';
import { AppButton } from '@/components/ui/app-button';
import { ErrorNotice } from '@/components/ui/content-blocks';
import { Dialog } from '@/components/ui/dialog';
import { Icon } from '@/components/ui/icon';
import { Segmented } from '@/components/ui/segmented';
import { Sheet } from '@/components/ui/sheet';
import { AppColors, AppControl, AppSpacing, AppTypography } from '@/constants/theme';
import { ACTIVE_DISPLAY, FONT_FACTOR, FONT_LABEL, MODE_LABEL, SCALES, saveDisplay, type ColorMode, type FontSize, type ScreenScale } from '@/features/settings/display-store';
import { useSession } from '@/features/session/session-provider';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { useMutation } from '@/hooks/use-mutation';
import { gateway } from '@/services/gateway';

const TERM_NAME: Record<string, string> = { SERVICE: '이용약관', PRIVACY: '개인정보 처리방침', MARKETING: '마케팅 정보 수신' };

function Group({ title, children }: { title: string; children: ReactNode }) {
  return <View style={styles.group}><Text accessibilityRole="header" style={styles.groupTitle}>{title}</Text><View style={styles.groupCard}>{children}</View></View>;
}
function Row({ label, value, onPress, last = false }: { label: string; value?: string; onPress?: () => void; last?: boolean }) {
  const body = <><Text style={styles.rowLabel}>{label}</Text>{!!value && <Text style={styles.rowValue}>{value}</Text>}{onPress && <Icon name="right" size={18} color={AppColors.textFaint} />}</>;
  return onPress ? <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, last && styles.rowLast, pressed && styles.dim]}>{body}</Pressable>
    : <View style={[styles.row, last && styles.rowLast]}>{body}</View>;
}

export default function SettingsScreen() {
  return <Page title="설정"><RequireSession><Settings /></RequireSession></Page>;
}

function Settings() {
  const { refresh } = useSession();
  const [font, setFont] = useState<FontSize>(ACTIVE_DISPLAY.font);
  const [scale, setScale] = useState<ScreenScale>(ACTIVE_DISPLAY.scale);
  const [mode, setMode] = useState<ColorMode>(ACTIVE_DISPLAY.mode);
  const [dialog, setDialog] = useState<'consent' | 'logout' | 'delete1' | 'delete2' | null>(null);
  const [terms, setTerms] = useState(false);
  const mutation = useMutation();
  const changedDisplay = font !== ACTIVE_DISPLAY.font || scale !== ACTIVE_DISPLAY.scale || mode !== ACTIVE_DISPLAY.mode;
  const close = () => { mutation.reset(); setDialog(null); };
  const version = Constants.expoConfig?.version ?? '-';
  return <>
    <Group title="계정">
      <Row label="프로필과 관심 주제" onPress={() => router.navigate('/account/profile')} />
      {!!gateway.withdrawStatisticsConsent && <Row label="결과 통계 동의 철회" onPress={() => setDialog('consent')} last />}
    </Group>

    <Group title="화면">
      <View style={styles.inner}>
        <Text style={styles.label}>밝기</Text>
        <Segmented value={mode} onChange={setMode} options={(['system', 'light', 'dark'] as const).map((value) => ({ value, label: MODE_LABEL[value] }))} />
        <Text style={styles.label}>글꼴 크기</Text>
        <Segmented value={font} onChange={setFont} options={(['sm', 'md', 'lg', 'xl'] as const).map((value) => ({ value, label: FONT_LABEL[value] }))} />
        {/* 미리보기 문장은 고른 크기를 바로 보여 준다(화면 전체는 적용한 뒤 바뀐다). */}
        <View style={styles.preview}><Text style={[styles.previewText, { fontSize: 15 * FONT_FACTOR[font] * scale / 100 / (FONT_FACTOR[ACTIVE_DISPLAY.font] * ACTIVE_DISPLAY.scale / 100), lineHeight: 23 * FONT_FACTOR[font] * scale / 100 / (FONT_FACTOR[ACTIVE_DISPLAY.font] * ACTIVE_DISPLAY.scale / 100) }]}>
          오늘은 누구의 생각을 바꿔볼까요?</Text></View>
        <Text style={styles.label}>화면 배율</Text>
        <Segmented value={String(scale)} onChange={(value) => setScale(Number(value) as ScreenScale)} options={SCALES.map((value) => ({ value: String(value), label: `${value}%` }))} />
        {changedDisplay && <AppButton label="적용" variant="primary" loading={mutation.pending} onPress={() => void mutation.run(() => saveDisplay({ font, scale, mode }))} />}
      </View>
    </Group>

    <Group title="정보">
      <Row label="공지사항" onPress={() => router.navigate('/announcements')} />
      <Row label="약관" onPress={() => setTerms(true)} />
      <Row label="앱 버전" value={version} last />
    </Group>

    <AppButton label="로그아웃" onPress={() => setDialog('logout')} />
    {!!gateway.deleteAccount && <Pressable accessibilityRole="button" onPress={() => setDialog('delete1')} style={styles.delete}><Text style={styles.deleteText}>회원 탈퇴</Text></Pressable>}

    <Dialog visible={dialog === 'consent'} title="결과 통계 동의를 철회할까요?" onClose={close}>
      <Text style={styles.body}>이미 끝난 토론을 포함해 결과 통계에서 내 성별·나이·지역은 미응답으로 표시돼요.</Text>
      <ErrorNotice message={mutation.error} />
      <View style={styles.pair}><AppButton flex label="취소" onPress={close} />
        <AppButton flex label="철회" variant="primary" loading={mutation.pending} onPress={() => void mutation.run(() => gateway.withdrawStatisticsConsent!(), close)} /></View>
    </Dialog>
    <Dialog visible={dialog === 'logout'} title="로그아웃할까요?" onClose={close}>
      <ErrorNotice message={mutation.error} />
      <View style={styles.pair}><AppButton flex label="취소" onPress={close} />
        <AppButton flex label="로그아웃" variant="primary" loading={mutation.pending}
          onPress={() => void mutation.run(async () => { await gateway.signOut(); await refresh(); }, () => { setDialog(null); router.replace('/'); })} /></View>
    </Dialog>
    <Dialog visible={dialog === 'delete1'} title="회원 탈퇴" onClose={close}>
      <Text style={styles.body}>탈퇴하면 의견과 답글 본문이 삭제돼요. 코인과 배지는 복구되지 않아요. 1년 안에 같은 계정으로 다시 가입하면 이전 크레딧과 이용 정지 상태가 적용돼요.</Text>
      <View style={styles.pair}><AppButton flex label="취소" onPress={close} /><AppButton flex label="계속" variant="danger" onPress={() => setDialog('delete2')} /></View>
    </Dialog>
    <Dialog visible={dialog === 'delete2'} title="정말 탈퇴할까요?" onClose={close}>
      <ErrorNotice message={mutation.error} />
      <View style={styles.pair}><AppButton flex label="취소" onPress={close} />
        <AppButton flex label="탈퇴하기" variant="danger" loading={mutation.pending}
          onPress={() => void mutation.run(async () => { await gateway.deleteAccount!(); await refresh(); }, () => { setDialog(null); router.replace('/'); })} /></View>
    </Dialog>
    <TermsSheet visible={terms} onClose={() => setTerms(false)} />
  </>;
}

function TermsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const loader = useCallback(() => visible && gateway.getTerms ? gateway.getTerms() : Promise.resolve([]), [visible]);
  const { resource } = useFocusResource(loader);
  const [open, setOpen] = useState<string | null>(null);
  return <Sheet expandable visible={visible} title="약관" onClose={onClose}>
    {resource.status === 'loading' && <Text style={styles.body}>불러오는 중</Text>}
    {resource.status === 'error' && <ErrorNotice message={resource.error.message} />}
    {resource.status === 'success' && resource.data.map((term) => <View key={term.id} style={styles.term}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open === term.id }} onPress={() => setOpen(open === term.id ? null : term.id)} style={styles.termHead}>
        <Text style={styles.rowLabel}>{TERM_NAME[term.type] ?? term.type}</Text><Text style={styles.rowValue}>{term.version}</Text>
        <Icon name={open === term.id ? 'chevronUp' : 'down'} size={18} color={AppColors.textSecondary} />
      </Pressable>
      {open === term.id && <Text style={styles.termBody}>{term.content}</Text>}
    </View>)}
  </Sheet>;
}

const styles = StyleSheet.create({
  group: { gap: AppSpacing.sm },
  groupTitle: { ...AppTypography.caption, fontWeight: '700', color: AppColors.textSecondary },
  groupCard: { borderRadius: 18, borderWidth: 1, borderColor: AppColors.border, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: AppSpacing.sm, minHeight: AppControl.height + 2, paddingHorizontal: AppSpacing.lg, borderBottomWidth: 1, borderBottomColor: AppColors.border },
  rowLast: { borderBottomWidth: 0 },
  rowLabel: { ...AppTypography.body, fontSize: 16, color: AppColors.text, flex: 1 },
  rowValue: { ...AppTypography.body, fontSize: 14, color: AppColors.textSecondary },
  inner: { padding: AppSpacing.lg, gap: AppSpacing.md },
  label: { ...AppTypography.label, fontSize: 14, fontWeight: '700', color: AppColors.text },
  preview: { padding: AppSpacing.md, borderRadius: AppControl.radius, backgroundColor: AppColors.soft },
  previewText: { ...AppTypography.body, color: AppColors.text },
  delete: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: AppSpacing.lg },
  deleteText: { ...AppTypography.caption, fontSize: 14, color: AppColors.danger, textDecorationLine: 'underline' },
  body: { ...AppTypography.body, fontSize: 14, color: AppColors.textSecondary },
  pair: { flexDirection: 'row', gap: AppSpacing.sm },
  dim: { opacity: 0.6 },
  term: { borderBottomWidth: 1, borderBottomColor: AppColors.border },
  termHead: { flexDirection: 'row', alignItems: 'center', gap: AppSpacing.sm, minHeight: 52 },
  termBody: { ...AppTypography.body, fontSize: 14, color: AppColors.textSecondary, paddingBottom: AppSpacing.md },
});

