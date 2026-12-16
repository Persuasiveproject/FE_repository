import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Page } from '@/components/page';
import { RequireSession } from '@/components/require-session';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { Segmented } from '@/components/ui/segmented';
import { ErrorNotice, Notice } from '@/components/ui/content-blocks';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppColors, AppSpacing, AppSurfaces, AppTypography, StanceColors } from '@/constants/theme';
import { useSession } from '@/features/session/session-provider';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { useMutation } from '@/hooks/use-mutation';
import { withAuthRevision } from '@/services/basic-auth';
import { dataSource, gateway } from '@/services/gateway';
import { replyDestination } from '@/services/public-debate-api';
import { appendNotifications, getNotifications, notifyRead, type NotificationItem, type NotificationPage } from '@/services/remaining-api';

export default function NotificationsScreen() {
  const { revision } = useSession();
  return <Page title="알림"><RequireSession>{dataSource === 'api' ? <Notifications key={revision} /> : <Notice>아직 알림이 없어요.</Notice>}</RequireSession></Page>;
}
function Notifications() {
  const [filter, setFilter] = useState<'ALL' | 'UNREAD'>('ALL');
  return <NotificationPages key={filter} unreadOnly={filter === 'UNREAD'} setFilter={setFilter} />;
}
function NotificationPages({ unreadOnly, setFilter }: { unreadOnly: boolean; setFilter: (value: 'ALL' | 'UNREAD') => void }) {
  const { revision } = useSession();
  const sequence = useRef(0);
  const loader = useCallback(async () => ({ page: await withAuthRevision(revision, () => getNotifications({ unreadOnly })), number: ++sequence.current }), [revision, unreadOnly]);
  const { resource, reload } = useFocusResource(loader);
  return <ResourceContent resource={resource} reload={reload}>{({ page, number }) =>
    <LoadedNotifications key={number} firstPage={page} unreadOnly={unreadOnly} setFilter={setFilter} />}</ResourceContent>;
}

function ago(at: string) {
  const minutes = Math.floor((Date.now() - new Date(at).getTime()) / 60000);
  if (minutes < 1) return '방금';
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}시간 전`;
  const days = Math.floor(hours / 24);
  if (days === 1) return '어제';
  if (days < 7) return `${days}일 전`;
  return new Date(at).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' });
}

function LoadedNotifications({ firstPage, unreadOnly, setFilter }: { firstPage: NotificationPage; unreadOnly: boolean; setFilter: (value: 'ALL' | 'UNREAD') => void }) {
  const [items, setItems] = useState(firstPage.items);
  const [cursor, setCursor] = useState(firstPage.nextCursor);
  const [unreadCount, setUnreadCount] = useState(firstPage.unreadCount);
  const requested = useRef<string[]>([]);
  const mutation = useMutation();
  const readAll = useMutation();
  const action = useMutation();
  const busy = action.pending || readAll.pending || mutation.pending;
  const visible = unreadOnly ? items.filter((item) => !item.isRead) : items;
  const open = (item: NotificationItem) => void action.run(async () => {
    if (!item.isRead && gateway.markNotificationRead) {
      await gateway.markNotificationRead(item.id);
      setItems((current) => current.map((row) => row.id === item.id ? { ...row, isRead: true } : row));
      setUnreadCount((count) => Math.max(0, count - 1));
      notifyRead();
    }
    // 취소한 토론은 더 이상 공개 상세가 없으므로 제목은 알림 자체에 남긴다.
    if (!item.targetId || item.type === 'DEBATE_CANCELED') return null;
    if (item.type === 'STORY_PUBLISHED' && item.targetType === 'STORY') {
      router.navigate({ pathname: '/stories/[id]', params: { id: item.targetId } });
      return null;
    }
    if (item.type === 'REPLY' && item.targetType === 'OPINION') return replyDestination(item.targetId);
    return item.targetType === 'DEBATE' ? { id: item.targetId } : null;
  }, (params) => {
    if (params) router.navigate({ pathname: '/discussions/[id]', params });
  });
  return <>
    <Segmented value={unreadOnly ? 'UNREAD' : 'ALL'} onChange={setFilter}
      options={[{ value: 'ALL', label: '전체' }, { value: 'UNREAD', label: '안 읽음', count: unreadCount }]} />
    {!!gateway.markAllNotificationsRead && unreadCount > 0 && <AppButton label="모두 읽음" disabled={busy} loading={readAll.pending}
      onPress={() => void readAll.run(() => gateway.markAllNotificationsRead!(),
        () => {
          setUnreadCount(0);
          if (unreadOnly) { setItems([]); setCursor(null); }
          else setItems((current) => current.map((item) => ({ ...item, isRead: true })));
          notifyRead();
        })} />}
    <ErrorNotice message={readAll.error} />
    <ErrorNotice message={action.error} />
    {visible.length === 0 && !cursor && <Text style={styles.empty}>{unreadOnly ? '안 읽은 알림이 없어요' : '아직 알림이 없어요'}</Text>}
    {visible.map((item) => <Pressable key={item.id} disabled={busy} accessibilityRole="button" accessibilityLabel={`${item.isRead ? '' : '새 알림, '}${item.title}${item.body ? ', ' + item.body : ''}`} onPress={() => open(item)}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      {item.isRead ? <>
        <Text style={styles.readTitle}>{item.title}</Text>
        <Text style={styles.meta}>{ago(item.createdAt)} · 읽음</Text>
      </> : <>
        <View style={styles.row}><Text style={styles.badge}>새 알림</Text><Text style={styles.meta}>{ago(item.createdAt)}</Text></View>
        <Text style={styles.cardTitle}>{item.title}</Text>
      </>}
      {item.body !== null && <Text style={styles.meta}>{item.body}</Text>}
    </Pressable>)}
    <ErrorNotice message={mutation.error} />
    {cursor !== null && <AppButton label="알림 더 보기" disabled={busy} loading={mutation.pending} onPress={() => {
      const next = cursor;
      void mutation.run(async () => {
        const page = await getNotifications({ unreadOnly, cursor: next });
        return { page, combined: appendNotifications(items, page, [...requested.current, next]) };
      }, ({ page, combined }) => { requested.current.push(next); setItems(combined); setCursor(page.nextCursor); setUnreadCount(page.unreadCount); });
    }} />}
  </>;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { ...AppTypography.title, color: AppColors.text },
  link: { ...AppTypography.caption, color: AppColors.textSecondary },
  chips: { flexDirection: 'row', gap: AppSpacing.sm },
  chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: AppColors.soft },
  chipOn: { backgroundColor: AppColors.primary },
  chipText: { ...AppTypography.caption, fontSize: 12, color: AppColors.textSecondary },
  chipTextOn: { color: AppColors.onPrimary, fontWeight: '700' },
  card: { ...AppSurfaces.card },
  pressed: { opacity: 0.6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: AppSpacing.md },
  badge: { ...AppTypography.caption, fontSize: 12, color: StanceColors.PRO.text, backgroundColor: StanceColors.PRO.tint, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  cardTitle: { ...AppTypography.label, fontSize: 16, fontWeight: '700', color: AppColors.text },
  readTitle: { ...AppTypography.body, color: AppColors.textSecondary },
  meta: { ...AppTypography.caption, color: AppColors.textSecondary },
  empty: { ...AppTypography.body, color: AppColors.textSecondary, textAlign: 'center', paddingVertical: AppSpacing.xl },
});
