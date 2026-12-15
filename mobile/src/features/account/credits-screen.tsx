import { router, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Page } from '@/components/page';
import { RequireSession } from '@/components/require-session';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { Notice } from '@/components/ui/content-blocks';
import { Icon } from '@/components/ui/icon';
import { AppColors, AppSpacing, AppSurfaces, AppTypography, StanceColors } from '@/constants/theme';
import { useSession } from '@/features/session/session-provider';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { gateway } from '@/services/gateway';
import type { Badge } from '@/types/core';

function creditNumber(credit: number | string | undefined) {
  const value = Number(credit);
  if (!Number.isFinite(value)) return '-';
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}
// 서버는 크레딧을 소수점 이하 여섯 자리까지 배분한다. 0.035714를 +0.0으로 표시하지 않는다.
const preciseCredit = (value?: number | string) => Number.isFinite(Number(value))
  ? Number(value).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 6 }) : '-';
const day = (at: string) => new Date(at).toLocaleDateString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/\s/g, '').replace(/\.$/, '');

// 피그마 04-A: 크레딧 개요 → 변동 내역, 획득한 배지 2개 → 모두 보기.
export default function CreditsScreen() {
  const { profile } = useSession();
  const loader = useCallback(async () => gateway.listBadges ? gateway.listBadges() : [], []);
  const { resource, reload } = useFocusResource(loader);
  return <Page title="크레딧과 배지"><RequireSession>
    <View style={styles.hero}><Text style={styles.big}>{creditNumber(profile?.credit)}</Text><Text style={styles.unit}>크레딧</Text></View>
    {!!gateway.getCreditHistory && <MenuRow label="크레딧 변동 내역" onPress={() => router.navigate('/account/credit-history')} />}
    <View style={styles.sectionHead}>
      <Text style={styles.section}>획득한 배지</Text>
      {!!gateway.listBadges && <Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.navigate('/account/badges')}><Text style={styles.more}>모두 보기</Text></Pressable>}
    </View>
    <ResourceContent resource={resource} reload={reload}>{(badges) => badges.length
      ? <BadgeGrid badges={badges.slice(0, 2)} />
      : <Notice>아직 획득한 배지가 없어요.</Notice>}</ResourceContent>
  </RequireSession></Page>;
}

function MenuRow({ label, onPress }: { label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.menu, pressed && styles.pressed]}>
    <Text style={styles.menuLabel}>{label}</Text><Icon name="right" size={20} color={AppColors.text} />
  </Pressable>;
}

function BadgeGrid({ badges }: { badges: Badge[] }) {
  return <View style={styles.grid}>{badges.map((badge) => <Pressable key={badge.id} accessibilityRole="button" accessibilityLabel={`${badge.name} 배지 상세`}
    onPress={() => router.navigate({ pathname: '/account/badges/[badgeId]', params: { badgeId: badge.id } })} style={({ pressed }) => [styles.badge, pressed && styles.pressed]}>
    <Icon name="spark" size={24} color={AppColors.text} />
    <Text numberOfLines={1} style={styles.badgeName}>{badge.name}</Text>
    <Text style={styles.small}>{day(badge.acquiredAt)} 획득</Text>
  </Pressable>)}</View>;
}

// 피그마 04-B
export function CreditHistoryScreen() {
  const { profile } = useSession();
  const loader = useCallback(() => gateway.getCreditHistory!(), []);
  const { resource, reload } = useFocusResource(loader);
  return <Page title="크레딧 변동 내역"><RequireSession>
    <View style={styles.current}><Text style={styles.currentLabel}>현재 크레딧</Text><Text style={styles.currentValue}>{preciseCredit(profile?.credit)}</Text></View>
    <Text style={styles.section}>최근 활동</Text>
    <ResourceContent resource={resource} reload={reload}>{(entries) => <>
      {!entries.length && <Notice>아직 변동 내역이 없어요.</Notice>}
      {entries.map((entry) => <View key={entry.id} style={styles.entry}>
        <View style={styles.entryText}>
          <Text style={styles.entryLabel}>{entry.label}</Text>
          <Text style={styles.small}>{new Date(entry.createdAt).toLocaleDateString('ko-KR', { month: '2-digit', day: '2-digit' }).replace(/\s/g, '').replace(/\.$/, '')}</Text>
        </View>
        <Text style={[styles.amount, { color: entry.amount < 0 ? StanceColors.CON.text : StanceColors.PRO.text }]}>{entry.amount > 0 ? '+' : ''}{preciseCredit(entry.amount)}</Text>
      </View>)}
      <Text style={styles.help}>변동 사유와 점수는 실제 활동 기록에 따라 표시돼요.</Text>
    </>}</ResourceContent>
  </RequireSession></Page>;
}

// 피그마 04-C
export function BadgesScreen() {
  const loader = useCallback(() => gateway.listBadges!(), []);
  const { resource, reload } = useFocusResource(loader);
  return <Page title="내 배지"><RequireSession>
    <ResourceContent resource={resource} reload={reload}>{(badges) => <>
      <Text style={styles.small}>획득한 배지 {badges.length}개</Text>
      {badges.length ? <BadgeGrid badges={badges} /> : <Notice>아직 획득한 배지가 없어요.</Notice>}
      {!!badges.length && <Text style={styles.help}>배지를 누르면 획득 기록을 볼 수 있어요.</Text>}
    </>}</ResourceContent>
  </RequireSession></Page>;
}

// 피그마 04-D. 서버 배지 정보에는 설명이 없어 이름·획득일·대표 여부만 보여 준다.
export function BadgeDetailScreen() {
  const { badgeId } = useLocalSearchParams<{ badgeId: string }>();
  const loader = useCallback(async () => (await gateway.listBadges!()).find((badge) => badge.id === badgeId) ?? null, [badgeId]);
  const { resource, reload } = useFocusResource(loader);
  return <Page title="배지 상세" footer={<AppButton label="내 배지로 돌아가기" onPress={() => router.canGoBack() ? router.back() : router.replace('/account/badges')} />}><RequireSession>
    <ResourceContent resource={resource} reload={reload}>{(badge) => badge ? <View style={styles.detail}>
      <View style={styles.symbol}><Icon name="spark" size={44} color={AppColors.text} /></View>
      <Text accessibilityRole="header" style={styles.detailName}>{badge.name}</Text>
      <Text style={styles.chip}>{badge.representative ? '대표 배지' : '획득 완료'}</Text>
      <View style={styles.dateCard}><Text style={styles.small}>획득일</Text>
        <Text style={styles.entryLabel}>{new Date(badge.acquiredAt).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' })}</Text></View>
    </View> : <Notice>배지를 찾을 수 없어요.</Notice>}</ResourceContent>
  </RequireSession></Page>;
}

const styles = StyleSheet.create({
  hero: { ...AppSurfaces.card, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 4, paddingVertical: AppSpacing.xl },
  big: { fontSize: 44, lineHeight: 50, fontWeight: '900', letterSpacing: -1, color: AppColors.text, fontVariant: ['tabular-nums'] },
  unit: { ...AppTypography.label, color: AppColors.text },
  menu: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56, borderBottomWidth: 1, borderBottomColor: AppColors.border },
  menuLabel: { ...AppTypography.body, fontSize: 16, color: AppColors.text },
  pressed: { opacity: 0.6 },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  section: { ...AppTypography.heading, color: AppColors.text },
  more: { ...AppTypography.caption, color: AppColors.textSecondary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: AppSpacing.md },
  badge: { width: '48%', alignItems: 'center', gap: 6, paddingVertical: AppSpacing.lg, paddingHorizontal: AppSpacing.sm, borderRadius: 18, backgroundColor: AppColors.soft },
  badgeName: { ...AppTypography.label, fontWeight: '700', color: AppColors.text },
  small: { ...AppTypography.caption, fontSize: 12, color: AppColors.textSecondary },
  current: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: AppSpacing.lg, borderBottomWidth: 1, borderBottomColor: AppColors.border },
  currentLabel: { ...AppTypography.body, color: AppColors.textSecondary },
  currentValue: { fontSize: 30, lineHeight: 36, fontWeight: '800', color: AppColors.text, fontVariant: ['tabular-nums'] },
  entry: { flexDirection: 'row', alignItems: 'center', minHeight: 74, borderBottomWidth: 1, borderBottomColor: AppColors.border },
  entryText: { flex: 1, gap: 4 },
  entryLabel: { ...AppTypography.label, color: AppColors.text },
  amount: { ...AppTypography.heading, fontVariant: ['tabular-nums'] },
  help: { ...AppTypography.caption, color: AppColors.textSecondary, textAlign: 'center', paddingTop: AppSpacing.lg },
  detail: { alignItems: 'center', gap: AppSpacing.md, paddingTop: 48 },
  symbol: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: AppColors.soft },
  detailName: { ...AppTypography.display, color: AppColors.text },
  chip: { ...AppTypography.caption, fontSize: 12, color: StanceColors.PRO.text, backgroundColor: StanceColors.PRO.tint, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  dateCard: { ...AppSurfaces.card, alignSelf: 'stretch', marginTop: AppSpacing.md },
});
