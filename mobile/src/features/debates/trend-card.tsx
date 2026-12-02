import { useCallback, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { AppColors, AppSpacing, AppSurfaces, AppTypography } from '@/constants/theme';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { gateway } from '@/services/gateway';
import type { TrendPoint } from '@/types/core';

const HEIGHT = 72;

// 서버는 시간대별(간단토론은 분, 끝장토론은 시간) 새 참여자 수를 준다. 누적해서 손님이 늘어난 흐름으로 그린다.
export function TrendCard({ debateId }: { debateId: string }) {
  const loader = useCallback(() => gateway.getTrend!(debateId), [debateId]);
  const { resource } = useFocusResource(loader);
  if (!gateway.getTrend || resource.status !== 'success' || resource.data.length < 2) return null;
  return <TrendChart points={resource.data} />;
}

function label(at: string) {
  return new Date(at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric' });
}

export function TrendChart({ points }: { points: TrendPoint[] }) {
  const [width, setWidth] = useState(0);
  const totals = points.reduce<number[]>((sums, point) => [...sums, (sums[sums.length - 1] ?? 0) + point.joined], []);
  const max = totals[totals.length - 1] || 1;
  const start = new Date(points[0].at).getTime();
  const span = Math.max(1, new Date(points[points.length - 1].at).getTime() - start);
  const xy = totals.map((total, index) => [
    ((new Date(points[index].at).getTime() - start) / span) * (width - 8) + 4,
    HEIGHT - 4 - (total / max) * (HEIGHT - 12),
  ] as const);
  const line = xy.map(([x, y], index) => `${index ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${line} L${xy[xy.length - 1][0].toFixed(1)},${HEIGHT} L${xy[0][0].toFixed(1)},${HEIGHT} Z`;
  const last = xy[xy.length - 1];
  return <View style={styles.card} accessible accessibilityLabel={`참여 흐름. ${label(points[0].at)}부터 ${label(points[points.length - 1].at)}까지 손님이 ${max}명으로 늘었어요.`}>
    <View style={styles.header}>
      <Text style={styles.title}>손님이 늘어난 흐름</Text>
      <Text style={styles.total}>{max}명</Text>
    </View>
    <View onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)} style={{ height: HEIGHT }}>
      {width > 0 && <Svg width={width} height={HEIGHT}>
        <Path d={area} fill={AppColors.soft} />
        <Path d={line} stroke={AppColors.primary} strokeWidth={2} fill="none" strokeLinejoin="round" />
        <Circle cx={last[0]} cy={last[1]} r={3.5} fill={AppColors.primary} />
      </Svg>}
    </View>
    <View style={styles.header}>
      <Text style={styles.axis}>{label(points[0].at)}</Text>
      <Text style={styles.axis}>{label(points[points.length - 1].at)}</Text>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  card: { ...AppSurfaces.card, gap: AppSpacing.sm },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  title: { ...AppTypography.label, fontWeight: '700', color: AppColors.text },
  total: { ...AppTypography.label, fontWeight: '700', color: AppColors.text, fontVariant: ['tabular-nums'] },
  axis: { ...AppTypography.caption, color: AppColors.textSecondary },
});
