import { router, useFocusEffect } from 'expo-router';
import { useCallback, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Page } from '@/components/page';
import { RequireSession } from '@/components/require-session';
import { Icon, type IconName } from '@/components/ui/icon';
import { AppColors, AppSpacing, AppTypography } from '@/constants/theme';
import { useSession } from '@/features/session/session-provider';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { useTablet, useWide } from '@/hooks/use-wide';
import { dataSource, gateway } from '@/services/gateway';
import { getNotifications } from '@/services/remaining-api';
import { ProfileIcon } from './profile-icon';

function MenuRow({ icon, label, value, onPress }: { icon: IconName; label: string; value?: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={value ? `${label}, ${value}` : label} onPress={onPress}
    style={({ pressed }) => [styles.menu, pressed && styles.dim]}>
    <View style={styles.menuIcon}><Icon name={icon} size={18} color={AppColors.text} /></View>
    <Text style={styles.menuLabel}>{label}</Text>
    {!!value && <Text style={styles.menuBadge}>{value}</Text>}
    <Icon name="right" size={18} color={AppColors.textFaint} />
  </Pressable>;
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return <View style={styles.group}><Text style={styles.groupTitle}>{title}</Text><View style={styles.groupCard}>{children}</View></View>;
}

function creditShort(credit: number | string | undefined) {
  const value = Number(credit);
  return Number.isFinite(value) ? (Math.round(value * 10) / 10).toLocaleString() : '-';
}

// 마이: 이름 옆에 배지, 크레딧·코인은 붙여서 누르면 내역으로, 메뉴는 성격별로 묶는다.
export default function MyScreen() {
  const { profile, revision, applyShop } = useSession();
  const memberId = profile?.id;
  // A fresh login or another device may have changed the icon. Shop failures never block My.
  useFocusEffect(useCallback(() => {
    if (!memberId) return;
    let active = true;
    gateway.getShop().then((shop) => { if (active) applyShop(shop); }, () => {});
    return () => { active = false; };
  }, [memberId, applyShop]));
  const unreadLoader = useCallback(async () => profile && dataSource === 'api' ? (await getNotifications({ unreadOnly: true })).unreadCount : 0, [profile, revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const { resource: unread } = useFocusResource(unreadLoader);
  const unreadCount = unread.status === 'success' ? unread.data : 0;
  const tablet = useTablet();
  const wide = useWide();
  const badge = profile?.badge && profile.badge !== '배지 없음' ? profile.badge : null;
  // 태블릿·PC: 왼쪽에 프로필·크레딧·코인, 오른쪽에 메뉴를 나란히 둔다.
  const twoCol = tablet || wide;
  return <Page title="마이" back={false} tab demo={false}><RequireSession><View style={twoCol ? styles.cols : styles.stack}>
    <View style={[styles.stack, twoCol && styles.colLeft]}>
    <View style={styles.profile}>
      <Pressable accessibilityRole="button" accessibilityLabel="프로필 아이콘 변경, 코인 상점 열기" style={styles.avatar}
        onPress={() => router.navigate('/account/shop')}><ProfileIcon code={profile?.profileIcon} /></Pressable>
      <View style={styles.profileText}>
        <Text accessibilityRole="header" style={styles.name}>{profile?.nickname}</Text>
        {/* 배지는 늘 이름 옆에 둔다. 없으면 흐린 '배지 없음'. 누르면 크레딧과 배지로 간다. */}
        <Pressable accessibilityRole="button" accessibilityLabel={badge ? `배지 ${badge}, 크레딧과 배지 보기` : '배지 없음, 크레딧과 배지 보기'} hitSlop={6}
          onPress={() => router.navigate('/account/credits')} style={styles.badge}>
          <Icon name="spark" size={14} color={badge ? AppColors.text : AppColors.textFaint} strokeWidth={2} />
          <Text style={[styles.badgeText, !badge && styles.badgeNone]}>{badge ?? '배지 없음'}</Text>
        </Pressable>
      </View>
    </View>
    <View style={styles.stats}>
      <Pressable accessibilityRole="button" accessibilityLabel={`크레딧 ${creditShort(profile?.credit)}, 크레딧과 배지 보기`} onPress={() => router.navigate('/account/credits')}
        style={({ pressed }) => [styles.stat, pressed && styles.dim]}>
        <Text style={styles.statLabel}>크레딧</Text><Text style={styles.statNumber}>{creditShort(profile?.credit)}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`코인 ${profile?.coins ?? '-'}, 코인 내역 보기`} onPress={() => router.navigate('/account/coins')}
        style={({ pressed }) => [styles.stat, pressed && styles.dim]}>
        <Text style={styles.statLabel}>코인</Text><Text style={styles.statNumber}>{profile?.coins == null ? '-' : profile.coins.toLocaleString()}</Text>
      </Pressable>
    </View>
    </View>
    <View style={[styles.stack, twoCol && styles.colRight]}>
    <Group title="내 활동">
      <MenuRow icon="chat" label="참여한 토론" onPress={() => router.navigate('/joined')} />
      {!!gateway.listMyPosts && <MenuRow icon="reply" label="내가 쓴 글" onPress={() => router.navigate('/account/posts')} />}
      {!!gateway.listBookmarks && <MenuRow icon="bookmark" label="저장한 의견" onPress={() => router.navigate('/account/saved')} />}
      {dataSource === 'api' && <MenuRow icon="plus" label="저장한 초안" onPress={() => router.navigate('/discussions/drafts')} />}
    </Group>
    <Group title="기록과 상점">
      {dataSource === 'api' && <MenuRow icon="bell" label="알림" value={unreadCount ? `${unreadCount}` : undefined} onPress={() => router.navigate('/account/notifications')} />}
      <MenuRow icon="spark" label="크레딧과 배지" onPress={() => router.navigate('/account/credits')} />
      <MenuRow icon="shop" label="코인 상점" onPress={() => router.navigate('/account/shop')} />
      <MenuRow icon="up" label="코인 사용 내역" onPress={() => router.navigate('/account/coins')} />
    </Group>
    <Group title="설정">
      <MenuRow icon="gear" label="설정" onPress={() => router.navigate('/account/settings')} />
      {dataSource === 'api' && <MenuRow icon="trend" label="기업 데이터 서비스" onPress={() => router.navigate('/business')} />}
    </Group>
    </View>
  </View></RequireSession></Page>;
}

const styles = StyleSheet.create({
  stack: { gap: AppSpacing.lg },
  cols: { flexDirection: 'row', gap: AppSpacing.xl, alignItems: 'flex-start' },
  colLeft: { flex: 2, minWidth: 0 },
  colRight: { flex: 3, minWidth: 0 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: AppSpacing.md },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: AppColors.soft, alignItems: 'center', justifyContent: 'center' },
  profileText: { flex: 1, gap: 4 },
  name: { ...AppTypography.title, color: AppColors.text },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: AppColors.soft },
  badgeText: { ...AppTypography.caption, fontSize: 12, fontWeight: '700', color: AppColors.text },
  badgeNone: { color: AppColors.textFaint, fontWeight: '600' },
  stats: { flexDirection: 'row', gap: AppSpacing.sm },
  stat: { flex: 1, padding: AppSpacing.lg, borderRadius: 18, backgroundColor: AppColors.soft, gap: 2 },
  statNumber: { ...AppTypography.number, fontSize: 24, lineHeight: 30, color: AppColors.text },
  statLabel: { ...AppTypography.caption, color: AppColors.textSecondary, fontWeight: '600' },
  group: { gap: AppSpacing.sm },
  groupTitle: { ...AppTypography.caption, fontWeight: '700', color: AppColors.textSecondary },
  groupCard: { borderRadius: 18, borderWidth: 1.5, borderColor: AppColors.border, overflow: 'hidden' },
  menu: { flexDirection: 'row', alignItems: 'center', gap: AppSpacing.md, minHeight: 54, marginBottom: -1, paddingHorizontal: AppSpacing.md, borderBottomWidth: 1, borderBottomColor: AppColors.border },
  menuIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: AppColors.soft, alignItems: 'center', justifyContent: 'center' },
  menuLabel: { ...AppTypography.body, fontSize: 16, color: AppColors.text, flex: 1 },
  menuBadge: { minWidth: 22, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 11, overflow: 'hidden', backgroundColor: AppColors.alert, color: AppColors.onPrimary, fontSize: 12, fontWeight: '800', textAlign: 'center' },
  logout: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: AppSpacing.lg },
  logoutText: { ...AppTypography.caption, fontSize: 14, color: AppColors.textSecondary, textDecorationLine: 'underline' },
  dim: { opacity: 0.6 },
  backdrop: { flex: 1, justifyContent: 'center', padding: AppSpacing.lg, backgroundColor: AppColors.scrim },
  dialog: { backgroundColor: AppColors.surface, borderRadius: 20, padding: AppSpacing.lg, gap: AppSpacing.sm, width: '100%', maxWidth: 360, alignSelf: 'center' },
  dialogTitle: { ...AppTypography.heading, color: AppColors.text, paddingBottom: AppSpacing.sm },
});
