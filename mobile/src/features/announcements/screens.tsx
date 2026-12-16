import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState, type PropsWithChildren } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Page } from '@/components/page';
import { ResourceContent } from '@/components/resource-content';
import { ResourceState } from '@/components/resource-state';
import { AppButton } from '@/components/ui/app-button';
import { Icon } from '@/components/ui/icon';
import { PressScale } from '@/components/ui/press-scale';
import { AppColors, AppSpacing, AppTypography } from '@/constants/theme';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { getAnnouncement, getAnnouncements } from '@/services/announcements';
import { ApiError } from '@/services/api-client';
import { dataSource } from '@/services/gateway';

const day = (at: string) => new Date(at).toLocaleDateString('ko-KR', {
  year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Seoul',
});

function AnnouncementLayout({ children }: PropsWithChildren) {
  return <View role="main" style={styles.screen}><Page title="공지사항">{children}</Page></View>;
}

export function AnnouncementsScreen() {
  const [cursors, setCursors] = useState<string[]>([]);
  const cursor = cursors[cursors.length - 1];
  return <AnnouncementPage key={cursor ?? 'first'} cursor={cursor}
    previous={() => setCursors(cursors.slice(0, -1))} next={(value) => setCursors([...cursors, value])} />;
}

function AnnouncementPage({ cursor, previous, next }: { cursor?: string; previous: () => void; next: (value: string) => void }) {
  const loader = useCallback(() => getAnnouncements(dataSource, cursor), [cursor]);
  const { resource, reload } = useFocusResource(loader);
  const nextCursor = resource.status === 'success' ? resource.data.nextCursor : null;
  return <AnnouncementLayout>
    <ResourceContent resource={resource} reload={reload}>{({ items }) => items.length === 0
      ? <ResourceState kind="empty" message="지금 게시 중인 공지사항이 없어요." />
      : <View>{items.map(({ id, title, publishedAt }) =>
        <PressScale key={id} accessibilityRole="button" accessibilityLabel={Platform.OS === 'web' ? undefined : `${title} ${day(publishedAt)}`} style={styles.row}
          onPress={() => router.navigate({ pathname: '/announcements/[id]', params: { id } })}>
          <View style={styles.summary}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.meta}>{day(publishedAt)}</Text>
          </View>
          <Icon name="right" size={18} color={AppColors.textSecondary} />
        </PressScale>)}</View>}
    </ResourceContent>
    {!!(cursor || nextCursor) && <View style={styles.controls}>
      {!!cursor && <AppButton flex label="이전 페이지" onPress={previous} />}
      {!!nextCursor && <AppButton flex label="다음 페이지" onPress={() => next(nextCursor)} />}
    </View>}
  </AnnouncementLayout>;
}

export function AnnouncementDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AnnouncementDetail key={id} id={id} />;
}

function AnnouncementDetail({ id }: { id: string }) {
  const loader = useCallback(() => getAnnouncement(dataSource, id), [id]);
  const { resource, reload } = useFocusResource(loader);
  const error = resource.status === 'error' ? resource.error : null;
  return <AnnouncementLayout>
    {error instanceof ApiError && (error.status === 404 || error.code === 'INVALID_ID')
      ? <ResourceState kind="empty" message="게시 중인 공지사항을 찾을 수 없어요." />
      : <ResourceContent resource={resource} reload={reload}>{(item) => <>
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={styles.headline}>{item.title}</Text>
          <Text style={styles.meta}>{day(item.publishedAt)}</Text>
        </View>
        <Text selectable style={styles.body}>{item.body}</Text>
      </>}</ResourceContent>}
    <AppButton label="공지사항 목록" onPress={() => router.dismissTo('/announcements')} />
  </AnnouncementLayout>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: AppSpacing.md, paddingVertical: AppSpacing.lg,
    borderBottomWidth: 1, borderBottomColor: AppColors.border },
  summary: { flex: 1, minWidth: 0, gap: AppSpacing.xs },
  title: { ...AppTypography.rowTitle, color: AppColors.text },
  meta: { ...AppTypography.caption, color: AppColors.textSecondary },
  controls: { flexDirection: 'row', gap: AppSpacing.sm },
  heading: { gap: AppSpacing.sm, paddingBottom: AppSpacing.lg, borderBottomWidth: 1, borderBottomColor: AppColors.border },
  headline: { ...AppTypography.title, color: AppColors.text },
  body: { ...AppTypography.body, color: AppColors.text, paddingBottom: AppSpacing.sm },
});
