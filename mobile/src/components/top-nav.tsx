import { tabState } from '@/components/ui/choice-state';
import { router, usePathname } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Icon } from '@/components/ui/icon';
import { AppColors, AppControl, AppSpacing, AppTypography } from '@/constants/theme';
import { useSession } from '@/features/session/session-provider';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { dataSource } from '@/services/gateway';
import { getNotifications, subscribeRead } from '@/services/remaining-api';

const ITEMS = [
  { label: '홈', href: '/' as const, match: (p: string) => p === '/' },
  { label: '탐색', href: '/explore' as const, match: (p: string) => p.startsWith('/explore') || p === '/discussions' },
  { label: '참여 중', href: '/joined' as const, match: (p: string) => p.startsWith('/joined') },
  { label: '만들기', href: '/discussions/create' as const, match: (p: string) => p.startsWith('/discussions/create') },
];

// PC(가로 태블릿 포함) 위쪽 가로 메뉴: 로고 · 메뉴 · 검색 · 알림 · 마이. 왼쪽 메뉴를 없애 본문 폭을 되찾는다.
export function TopNav() {
  const path = usePathname();
  const { profile, revision } = useSession();
  const [query, setQuery] = useState('');
  const unreadLoader = useCallback(async () => profile && dataSource === 'api' ? (await getNotifications({ unreadOnly: true })).unreadCount : 0, [profile, revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const { resource, reload } = useFocusResource(unreadLoader);
  useEffect(() => subscribeRead(reload), [reload]);
  const unread = resource.status === 'success' ? resource.data : 0;
  return <View style={styles.bar}>
    <View style={styles.inner}>
      <Pressable accessibilityRole="link" accessibilityLabel="영업중 홈" onPress={() => router.navigate('/')} style={styles.brand}>
        <Image source={require('@/assets/images/brand-mark.png')} style={styles.mark} />
        <Text style={styles.brandName}>영업중</Text>
      </Pressable>
      <View accessibilityRole="tablist" style={styles.menu}>
        {ITEMS.map((item) => { const on = item.match(path);
          return <Pressable key={item.href} accessibilityRole="tab" {...tabState(on)} onPress={() => router.navigate(item.href)} style={styles.menuItem}>
            <Text style={[styles.menuText, on && styles.menuOn]}>{item.label}</Text>
          </Pressable>; })}
      </View>
      <View style={styles.search}>
        <Icon name="search" size={18} color={AppColors.textSecondary} />
        <TextInput maxLength={100} value={query} onChangeText={setQuery} placeholder="토론 검색" placeholderTextColor={AppColors.textFaint} accessibilityLabel="토론 검색"
          returnKeyType="search" onSubmitEditing={() => router.navigate({ pathname: '/discussions', params: query.trim() ? { query: query.trim() } : {} })} style={styles.searchInput} />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={unread ? `알림, 안 읽은 알림 ${unread}개` : '알림'} onPress={() => router.navigate('/account/notifications')} style={styles.icon}>
        <Icon name="bell" size={22} />
        {unread > 0 && <View style={styles.badge}><Text style={styles.badgeText}>{unread > 99 ? '99+' : unread}</Text></View>}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="마이" onPress={() => router.navigate('/my')} style={[styles.icon, (path.startsWith('/my') || path.startsWith('/account')) && styles.iconOn]}>
        <Icon name="user" size={22} />
      </Pressable>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  bar: { backgroundColor: AppColors.surface, borderBottomWidth: 1, borderBottomColor: AppColors.border },
  inner: { width: '100%', maxWidth: 1400, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: AppSpacing.lg, paddingHorizontal: 24, minHeight: 64 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mark: { width: 30, height: 30, borderRadius: 8 },
  brandName: { ...AppTypography.logo, fontSize: 20, lineHeight: 26, color: AppColors.text },
  menu: { flexDirection: 'row', gap: 4, flex: 1 },
  menuItem: { paddingHorizontal: 12, minHeight: 40, justifyContent: 'center', borderRadius: 10 },
  menuText: { ...AppTypography.label, fontSize: 16, color: AppColors.textSecondary },
  menuOn: { color: AppColors.text, fontWeight: '800' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, width: 280, minHeight: 40, paddingHorizontal: 12, borderRadius: AppControl.radius, backgroundColor: AppColors.soft },
  searchInput: { ...AppTypography.body, flex: 1, color: AppColors.text, outlineStyle: 'none' } as object,
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  iconOn: { backgroundColor: AppColors.soft },
  badge: { position: 'absolute', top: 2, right: 0, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: AppColors.alert, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: AppColors.onPrimary, fontSize: 11, lineHeight: 14, fontWeight: '800' },
});
