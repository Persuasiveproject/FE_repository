import { router } from 'expo-router';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/components/ui/icon';
import { PressScale } from '@/components/ui/press-scale';
import { AppColors, AppLayout, AppRadius, AppSpacing, AppTypography, PanelSurface } from '@/constants/theme';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { getAnnouncements } from '@/services/announcements';
import { dataSource } from '@/services/gateway';

const latest = async () => (await getAnnouncements(dataSource)).items[0];

// 토론 목록과 따로 읽는다. 공지가 없거나 요청이 실패하면 빈 자리도 남기지 않는다.
export function HomeAnnouncement({ rail = false }: { rail?: boolean }) {
  const { resource } = useFocusResource(latest);
  if (resource.status !== 'success' || !resource.data) return null;
  const { id, title } = resource.data;
  return <PressScale accessibilityRole="button" accessibilityLabel={Platform.OS === 'web' ? undefined : `공지사항 ${title}`}
    onPress={() => router.navigate({ pathname: '/announcements/[id]', params: { id } })}
    style={rail ? styles.panel : styles.strip}>
    <View style={styles.head}>
      <Text style={rail ? styles.heading : styles.label}>공지사항</Text>
      {rail && <Icon name="right" size={16} color={AppColors.textSecondary} />}
    </View>
    <Text numberOfLines={rail ? 2 : 1} style={[styles.title, !rail && styles.inline]}>{title}</Text>
    {!rail && <Icon name="right" size={16} color={AppColors.textSecondary} />}
  </PressScale>;
}

const styles = StyleSheet.create({
  strip: { minHeight: AppLayout.touchTarget, flexDirection: 'row', alignItems: 'center', gap: AppSpacing.sm,
    paddingHorizontal: AppSpacing.md, paddingVertical: AppSpacing.sm, backgroundColor: AppColors.soft, borderRadius: AppRadius.control },
  panel: { ...PanelSurface, padding: 18, gap: AppSpacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heading: { ...AppTypography.heading, fontSize: 17, color: AppColors.text },
  label: { ...AppTypography.caption, fontWeight: '800', color: AppColors.text },
  title: { ...AppTypography.body, color: AppColors.text },
  inline: { flex: 1, minWidth: 0, fontSize: 14 },
});
