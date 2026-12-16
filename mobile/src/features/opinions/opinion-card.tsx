import { checkedState } from '@/components/ui/choice-state';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Dialog } from '@/components/ui/dialog';
import { haptic } from '@/components/ui/haptics';
import { Sheet } from '@/components/ui/sheet';
import { AppButton } from '@/components/ui/app-button';
import { AnonAvatar, displayName } from '@/components/ui/stance';
import { Icon } from '@/components/ui/icon';
import { gateway } from '@/services/gateway';
import { ReferenceLinks } from './reference-links';
import { AppColors, AppRadius, AppSpacing, AppTypography, StanceColors } from '@/constants/theme';
import { STANCE_LABEL } from '@/features/core/rules';
import type { OpinionCardData, Stance } from '@/types/core';

// 결과 화면 막대·흐름 차트용 입장 색. 의견 말풍선은 tint/text를 따로 쓴다.
export // 긴 의견은 4줄까지만 보이고 '더보기'로 펼친다. RN Web은 onTextLayout이 없어 글자 수로 판단한다(말풍선 한 줄 약 20자).
const CLAMP_CHARS = 90;
function ClampedText({ text, style }: { text: string; style: object }) {
  const [open, setOpen] = useState(false);
  const long = text.length > CLAMP_CHARS || text.split('\n').length > 4;
  return <Pressable accessibilityRole={long ? 'button' : undefined} aria-expanded={long ? open : undefined} accessibilityState={long ? { expanded: open } : undefined} disabled={!long} onPress={() => setOpen((value) => !value)}>
    <Text numberOfLines={open || !long ? undefined : 4} style={style}>{text}</Text>
    {long && <Text style={styles.moreText}>{open ? '접기' : '더보기'}</Text>}
  </Pressable>;
}
const REPORT_REASONS = ['욕설·비하', '광고·도배', '허위 정보', '주제와 관계없음', '개인정보 노출'] as const;
export const STANCE_COLOR: Record<Stance, string> = { PRO: StanceColors.PRO.text, CON: StanceColors.CON.text, NEUTRAL: StanceColors.NEUTRAL.text };
export type PersuadeState = { open: boolean; from: Stance; to: Stance; count: number; pending: boolean; error: string | null;
  onOpen: () => void; onCancel: () => void; onConfirm: () => void };
type Props = {
  item: OpinionCardData;
  disabled?: boolean;
  canVote?: boolean;
  canPersuade?: boolean;
  onOpen?: () => void;
  onReply?: () => void;
  onVote?: (vote: 'UP' | 'DOWN') => void;
  onPersuaded?: () => void;
  persuade?: PersuadeState;
  repliesExpanded?: boolean;
  votePending?: boolean;
  countsUnavailable?: boolean;
  onDelete?: () => Promise<void>;
  bookmark?: { on: boolean; pending: boolean; toggle: () => void };
  onReport?: () => void;
  onManageLinks?: () => void;
  reply?: boolean;
};
// 의견 한 개: 찬성은 왼쪽, 반대는 오른쪽, 유보는 가운데 말풍선. 아래 행동 줄은 모두 같은 크기·회색.
// 신고·근거 관리·삭제는 '⋯' 메뉴 안에 넣는다. 영업을 누르면 화면을 가리지 않고 이 의견 바로 아래에 확인 말풍선이 열린다.
export function OpinionCard({ item, disabled, canVote, canPersuade = canVote, onOpen, onReply, onVote, onPersuaded, persuade, repliesExpanded = false, votePending = false, countsUnavailable = false, onDelete, bookmark, onReport, onManageLinks, reply = false }: Props) {
  const [menu, setMenu] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteState, setDeleteState] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  const confirmDelete = async () => {
    if (!onDelete) return;
    setDeleteState({ busy: true, error: null });
    try { await onDelete(); setDeleteOpen(false); setDeleteState({ busy: false, error: null }); }
    catch (error) { setDeleteState({ busy: false, error: error instanceof Error ? error.message : '삭제하지 못했어요.' }); }
  };
  const hidden = item.hidden;
  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [reportState, setReportState] = useState<{ busy: boolean; done: boolean; error: string | null }>({ busy: false, done: false, error: null });
  const openReport = () => { setReason(null); setReportState({ busy: false, done: false, error: null }); setReportOpen(true); };
  const submitReport = async () => {
    if (!reason || !gateway.reportOpinion) return;
    setReportState({ busy: true, done: false, error: null });
    try { await gateway.reportOpinion(item.id, reason); setReportState({ busy: false, done: true, error: null }); }
    catch (error) { setReportState({ busy: false, done: false, error: error instanceof Error ? error.message : '신고하지 못했어요.' }); }
  };
  const voteDisabled = !!disabled || !canVote || votePending;
  const score = item.upvotes - item.downvotes;
  const side = item.stance === 'CON' ? 'right' : item.stance === 'NEUTRAL' ? 'center' : 'left';
  const name = displayName(item.authorName);
  const tone = StanceColors[item.stance];
  const menuItems = [
    !hidden && onManageLinks ? { label: '근거 링크 관리', run: onManageLinks } : null,
    !hidden && onDelete ? { label: '삭제', run: () => { setDeleteState({ busy: false, error: null }); setDeleteOpen(true); }, danger: true } : null,
    !hidden && !onDelete ? { label: '신고', run: onReport ?? openReport, danger: true } : null,
  ].filter((entry): entry is { label: string; run: () => void; danger?: boolean } => !!entry);
  const showPersuade = !hidden && !!(persuade || onPersuaded) && !!canPersuade;
  return <View style={[styles.row, side === 'right' && styles.rowRight, side === 'center' && styles.rowCenter]}>
   {side !== 'center' && <AnonAvatar authorName={item.authorName} size={reply ? 26 : 32} />}
   <View style={[styles.column, side === 'right' && styles.columnRight, side === 'center' && styles.columnCenter]}>
    <View style={[styles.header, side === 'right' && styles.headerRight]}>
      <Text style={[styles.stance, { color: tone.text }]}>{STANCE_LABEL[item.stance]}</Text>
      <Text accessibilityLabel={`${name}, ${item.authorName}`} style={styles.meta}>{name}</Text>
      <Text style={styles.time}>{new Date(item.createdAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</Text>
    </View>
    <View style={[styles.bubble, { backgroundColor: tone.tint }, side === 'right' ? styles.bubbleRight : side === 'left' ? styles.bubbleLeft : null]}>
      {hidden ? <Text style={[styles.body, styles.hiddenText]}>{hidden === 'DELETED' ? '작성자가 삭제한 글이에요.' : '운영 정책에 따라 가려진 글이에요.'}</Text>
        : <ClampedText text={item.content} style={styles.body} />}
    </View>
    {!hidden && !!item.references?.length && <ReferenceLinks references={item.references} own={!!onDelete} right={side === 'right'} />}
    {!hidden && <View style={[styles.actions, side === 'right' && styles.actionsRight]}>
      {!onVote && <View style={styles.action}><Icon name="arrowUp" size={14} color={AppColors.textSecondary} strokeWidth={2} />
        <Text accessibilityLabel={`공감 ${item.upvotes}`} style={styles.actionLabel}>{item.upvotes}</Text></View>}
      {onVote && <View style={styles.votes}>
        <Pressable accessibilityRole="button" accessibilityLabel={countsUnavailable ? '공감 · 표수 확인 중' : `공감 · ${item.upvotes}개`} aria-pressed={item.myVote === 'UP'} accessibilityState={{ disabled: voteDisabled, selected: item.myVote === 'UP', busy: votePending }}
          disabled={voteDisabled} onPress={() => { haptic.tap(); onVote('UP'); }} hitSlop={4}
          style={({ pressed }) => [styles.vote, item.myVote === 'UP' && styles.voteOn, (pressed || voteDisabled) && styles.dim]}>
          <Icon name="arrowUp" size={15} color={item.myVote === 'UP' ? AppColors.surface : AppColors.textSecondary} strokeWidth={2.2} />
        </Pressable>
        <Text accessibilityLabel={countsUnavailable ? '표수 확인 중' : `현재 표수 ${score}, 공감 ${item.upvotes}개, 비공감 ${item.downvotes}개`} accessibilityLiveRegion="polite" style={styles.score}>{countsUnavailable ? '…' : score}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={countsUnavailable ? '비공감 · 표수 확인 중' : `비공감 · ${item.downvotes}개`} aria-pressed={item.myVote === 'DOWN'} accessibilityState={{ disabled: voteDisabled, selected: item.myVote === 'DOWN', busy: votePending }}
          disabled={voteDisabled} onPress={() => { haptic.tap(); onVote('DOWN'); }} hitSlop={4}
          style={({ pressed }) => [styles.vote, item.myVote === 'DOWN' && styles.voteOn, (pressed || voteDisabled) && styles.dim]}>
          <Icon name="arrowDown" size={15} color={item.myVote === 'DOWN' ? AppColors.surface : AppColors.textSecondary} strokeWidth={2.2} />
        </Pressable>
      </View>}
      {showPersuade && <Pressable accessibilityRole="button" accessibilityLabel="영업 · 이 의견에 설득됐어요" aria-expanded={persuade?.open} accessibilityState={{ disabled: !!disabled, expanded: persuade?.open }}
        disabled={!!disabled} onPress={persuade ? (persuade.open ? persuade.onCancel : persuade.onOpen) : onPersuaded} style={({ pressed }) => [styles.action, persuade?.open && styles.actionOn, (pressed || disabled) && styles.dim]}>
        <Text style={[styles.actionLabel, persuade?.open && styles.actionLabelOn]}>영업{persuade?.count ? ` ${persuade.count}` : ''}</Text>
      </Pressable>}
      {onReply && <Pressable accessibilityRole="button" accessibilityLabel="이 의견에 답글 쓰기" disabled={!!disabled} onPress={onReply}
        style={({ pressed }) => [styles.action, (pressed || disabled) && styles.dim]}>
        <Text style={styles.actionLabel}>답글</Text>
      </Pressable>}
      {bookmark && <Pressable accessibilityRole="button" accessibilityLabel={bookmark.on ? '저장 취소' : '이 의견 저장'} aria-pressed={bookmark.on} accessibilityState={{ selected: bookmark.on, busy: bookmark.pending }}
        disabled={bookmark.pending} onPress={bookmark.toggle} style={({ pressed }) => [styles.action, (pressed || bookmark.pending) && styles.dim]}>
        <Icon name="bookmark" size={15} color={bookmark.on ? AppColors.text : AppColors.textSecondary} filled={bookmark.on} />
      </Pressable>}
      {menuItems.length > 0 && <Pressable accessibilityRole="button" accessibilityLabel="더보기 메뉴" onPress={() => setMenu(true)}
        style={({ pressed }) => [styles.action, pressed && styles.dim]}>
        <Icon name="more" size={18} color={AppColors.textSecondary} />
      </Pressable>}
    </View>}
    {!hidden && onOpen && item.replyCount > 0 && <Pressable accessibilityRole="button" aria-expanded={!!repliesExpanded} accessibilityState={{ expanded: repliesExpanded }} onPress={onOpen}
      style={({ pressed }) => [styles.repliesToggle, side === 'right' && styles.repliesRight, pressed && styles.dim]}>
      <Text style={styles.repliesText}>답글 {item.replyCount}개</Text>
      <Icon name={repliesExpanded ? 'chevronUp' : 'down'} size={14} color={AppColors.text} strokeWidth={2.2} />
    </Pressable>}
    {persuade?.open && <PersuadeBubble state={persuade} side={side} />}
    <Sheet visible={menu} title="이 의견" onClose={() => setMenu(false)}>
      {menuItems.map((entry) => <AppButton key={entry.label} label={entry.label} variant={entry.danger ? 'danger' : 'secondary'} onPress={() => { setMenu(false); entry.run(); }} />)}
    </Sheet>
    <Dialog visible={deleteOpen} title="내 의견을 삭제할까요?" onClose={() => setDeleteOpen(false)}>
      {!!deleteState.error && <Text accessibilityLiveRegion="polite" style={styles.reportError}>{deleteState.error}</Text>}
      <View style={styles.pair}>
        <AppButton flex label="취소" onPress={() => setDeleteOpen(false)} />
        <AppButton flex label="삭제" variant="danger" loading={deleteState.busy} onPress={confirmDelete} />
      </View>
    </Dialog>
    <Dialog visible={reportOpen} title="의견 신고" onClose={() => setReportOpen(false)}>
      {reportState.done ? <Text style={styles.body}>신고했어요.</Text>
        : !gateway.reportOpinion ? <Text style={styles.body}>아직 신고를 접수할 수 없어요.</Text>
        : <View accessibilityRole="radiogroup" accessibilityLabel="신고 사유" style={styles.reasons}>
          {REPORT_REASONS.map((label) => <Pressable key={label} accessibilityRole="radio" {...checkedState(reason === label)}
            onPress={() => setReason(label)} style={[styles.reason, reason === label && styles.reasonOn]}>
            <Text style={[styles.reasonText, reason === label && styles.reasonTextOn]}>{label}</Text>
          </Pressable>)}
        </View>}
      {!!reportState.error && <Text accessibilityLiveRegion="polite" style={styles.reportError}>{reportState.error}</Text>}
      <View style={styles.pair}>
        <AppButton flex label="닫기" onPress={() => setReportOpen(false)} />
        {!reportState.done && !!gateway.reportOpinion && <AppButton flex label="신고하기" variant="primary" disabled={!reason} loading={reportState.busy} onPress={submitReport} />}
      </View>
    </Dialog>
   </View>
  </View>;
}

// 영업 확인 말풍선: 꼬리가 위의 의견을 가리킨다. 스크롤하거나 다른 곳을 눌러도 닫히지 않고 '취소'로만 닫힌다.
function PersuadeBubble({ state, side }: { state: PersuadeState; side: 'left' | 'right' | 'center' }) {
  return <View style={[styles.pBubbleWrap, side === 'right' && styles.pRight, side === 'center' && styles.pCenter]}>
    <View style={[styles.pTail, side === 'right' && styles.pTailRight, side === 'center' && styles.pTailCenter]} />
    <View accessibilityLiveRegion="polite" style={styles.pBubble}>
      <View style={styles.pChange}>
        <Text style={[styles.pStance, { color: StanceColors[state.from].text }]}>{STANCE_LABEL[state.from]}</Text>
        <Icon name="right" size={16} color={AppColors.textSecondary} strokeWidth={2.2} />
        <Text style={[styles.pStance, { color: StanceColors[state.to].text }]}>{STANCE_LABEL[state.to]}</Text>
      </View>
      {!!state.error && <Text style={styles.reportError}>{state.error}</Text>}
      <View style={styles.pair}>
        <AppButton flex label="취소" disabled={state.pending} onPress={state.onCancel} />
        <AppButton flex label="바꾸기" variant="primary" loading={state.pending} onPress={state.onConfirm} />
      </View>
    </View>
  </View>;
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: AppSpacing.sm },
  rowRight: { flexDirection: 'row-reverse' },
  rowCenter: { justifyContent: 'center' },
  // 넓은 화면에서도 말풍선이 본문 폭을 넉넉히 쓰게 한다(휴대폰은 화면 폭이 먼저 막는다).
  column: { flex: 1, maxWidth: 680, gap: 6, alignItems: 'flex-start' },
  columnRight: { alignItems: 'flex-end' },
  columnCenter: { alignItems: 'center', maxWidth: 400 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  headerRight: { flexDirection: 'row-reverse' },
  stance: { ...AppTypography.caption, fontSize: 12, fontWeight: '700' },
  meta: { ...AppTypography.caption, fontSize: 12, fontWeight: '500', color: AppColors.textSecondary },
  time: { ...AppTypography.caption, fontSize: 12, color: AppColors.textFaint },
  bubble: { borderRadius: AppRadius.bubble, paddingHorizontal: 14, paddingVertical: 11, maxWidth: '96%' },
  bubbleLeft: { borderTopLeftRadius: 4 },
  bubbleRight: { borderTopRightRadius: 4 },
  body: { ...AppTypography.body, color: AppColors.text },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 2, flexWrap: 'wrap' },
  actionsRight: { flexDirection: 'row-reverse' },
  votes: { flexDirection: 'row', alignItems: 'center' },
  vote: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  voteOn: { backgroundColor: AppColors.primary },
  score: { ...AppTypography.caption, fontWeight: '700', color: AppColors.text, minWidth: 20, textAlign: 'center' },
  action: { minHeight: 32, paddingHorizontal: 8, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 },
  actionOn: { backgroundColor: AppColors.soft },
  actionLabel: { ...AppTypography.caption, fontWeight: '600', color: AppColors.textSecondary },
  actionLabelOn: { color: AppColors.text, fontWeight: '800' },
  more: { fontSize: 16, lineHeight: 18, fontWeight: '800' },
  repliesToggle: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32, paddingHorizontal: 8 },
  repliesRight: { alignSelf: 'flex-end' },
  repliesText: { ...AppTypography.caption, fontWeight: '800', color: AppColors.text },
  dim: { opacity: 0.5 },
  pair: { flexDirection: 'row', gap: AppSpacing.sm },
  pBubbleWrap: { alignSelf: 'stretch', paddingTop: 4 },
  pRight: { alignItems: 'flex-end' },
  pCenter: { alignItems: 'center' },
  pTail: { width: 14, height: 14, marginLeft: 22, marginBottom: -8, backgroundColor: AppColors.surface, borderLeftWidth: 1.5, borderTopWidth: 1.5, borderColor: AppColors.border, transform: [{ rotate: '45deg' }], zIndex: 1 },
  pTailRight: { marginLeft: 0, marginRight: 22 },
  pTailCenter: { marginLeft: 0 },
  pBubble: { alignSelf: 'stretch', backgroundColor: AppColors.surface, borderWidth: 1.5, borderColor: AppColors.border, borderRadius: 16, padding: AppSpacing.md, gap: AppSpacing.sm,
    boxShadow: '0 4px 14px rgba(22, 24, 28, 0.08)' },
  pChange: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 32 },
  pStance: { ...AppTypography.heading, fontWeight: '800' },
  reasons: { gap: AppSpacing.sm },
  hiddenText: { color: AppColors.textSecondary },
  moreText: { ...AppTypography.caption, fontWeight: '700', color: AppColors.text, paddingTop: 2 },
  reason: { minHeight: 48, borderRadius: 14, backgroundColor: AppColors.soft, paddingHorizontal: AppSpacing.md, justifyContent: 'center' },
  reasonOn: { backgroundColor: AppColors.primary },
  reasonText: { ...AppTypography.body, color: AppColors.text },
  reasonTextOn: { fontWeight: '700', color: AppColors.onPrimary },
  reportError: { ...AppTypography.caption, color: AppColors.danger },
});
