import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, Share, StyleSheet, Text, View } from 'react-native';
import { Page } from '@/components/page';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { Caption, Heading, Panel } from '@/components/ui/content-blocks';
import { AppColors, AppSpacing, AppTypography, StanceColors } from '@/constants/theme';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { routeId } from '@/services/api-values';
import { getStory, shareLink, type Story, type StoryStance } from '@/services/stories';
import { useMutation } from '@/hooks/use-mutation';
import { storyDate } from './story-parts';

const LABEL: Record<StoryStance, string> = { PRO: '찬성', CON: '반대', NEUTRAL: '유보' };
const pct = (rate: number | null) => rate === null ? '-' : `${Math.round(rate * 100)}%`;

export default function StoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const loader = useCallback(() => getStory(routeId(id)), [id]);
  const { resource, reload } = useFocusResource(loader);
  const share = useMutation();
  const [copied, setCopied] = useState(false);
  const story = resource.status === 'success' ? resource.data : null;
  const footer = <View style={styles.footer}>
    {copied && <Text accessibilityLiveRegion="polite" style={styles.copied}>링크를 복사했어요.</Text>}
    <View style={styles.buttons}>
      {story && <AppButton flex label="공유하기" loading={share.pending} onPress={() => share.run(() => shareStory(story), setCopied)} />}
      <AppButton flex label="토론 결과 보기" onPress={() => router.navigate({ pathname: '/discussions/[id]/results', params: { id: String(id) } })} />
    </View>
  </View>;
  return <Page title="토론 이야기" footer={footer}>
    <ResourceContent resource={resource} reload={reload}>{(story) => <View style={styles.stack}>
      <View style={styles.head}>
        <Caption>{story.category} · {storyDate(story.publishedAt)}</Caption>
        <Text accessibilityRole="header" style={styles.title}>{story.title}</Text>
        <Caption>{story.debateTitle}</Caption>
      </View>
      <Panel>
        <View style={styles.stats}>
          <Stat label="참여" value={`${story.stats.participants.toLocaleString('ko-KR')}명`} />
          {(['PRO', 'CON', 'NEUTRAL'] as const).map((s) => <Stat key={s} label={LABEL[s]} value={pct(story.stats.final[s])} color={StanceColors[s].text} />)}
          {story.stats.changeRate !== null && <Stat label="입장 변경" value={pct(story.stats.changeRate)} />}
        </View>
      </Panel>
      {story.body.split(/\n+/).filter(Boolean).map((para, i) => <Text key={i} style={styles.body}>{para}</Text>)}
      {story.persuasiveOpinions.length > 0 && <View style={styles.stack}>
        <Heading>생각을 바꾼 의견</Heading>
        {story.persuasiveOpinions.map((o, i) => <View key={i} style={[styles.quote, { borderLeftColor: StanceColors[o.stance].text }]}>
          <Caption>{LABEL[o.stance]} · {o.persuadedCount}명이 이 의견에 입장을 바꿨어요</Caption>
          <Text style={styles.body}>{o.excerpt}</Text>
        </View>)}
      </View>}
      {story.issues.length > 0 && <View style={styles.stack}>
        <Heading>쟁점</Heading>
        {story.issues.map((issue, i) => <Panel key={i}>
          <Text style={styles.issue}>{issue.title}</Text>
          {issue.pro && <Text style={styles.body}><Text style={{ color: StanceColors.PRO.text }}>찬성 </Text>{issue.pro}</Text>}
          {issue.con && <Text style={styles.body}><Text style={{ color: StanceColors.CON.text }}>반대 </Text>{issue.con}</Text>}
        </Panel>)}
      </View>}
    </View>}</ResourceContent>
  </Page>;
}

// 웹: 브라우저 공유 → 안 되면 링크 복사(true를 돌려 안내). 앱: 공유 시트.
async function shareStory(story: Story): Promise<boolean> {
  const url = shareLink(story.debateId);
  if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
    if (navigator.share) {
      try { await navigator.share({ title: story.title, url }); return false; }
      catch (error) { if ((error as Error).name === 'AbortError') return false; }
    }
    await navigator.clipboard.writeText(url);
    return true;
  }
  await Share.share({ message: `${story.title}\n${url}`, url });
  return false;
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return <View style={styles.stat}><Caption>{label}</Caption><Text style={[styles.statValue, color ? { color } : null]}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  stack: { gap: AppSpacing.md },
  footer: { gap: AppSpacing.sm },
  buttons: { flexDirection: 'row', gap: AppSpacing.sm },
  copied: { ...AppTypography.caption, color: AppColors.textSecondary, textAlign: 'center' },
  head: { gap: AppSpacing.xs },
  title: { ...AppTypography.title, color: AppColors.text },
  body: { ...AppTypography.body, color: AppColors.text, lineHeight: 26 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: AppSpacing.lg },
  stat: { minWidth: 64, gap: 2 },
  statValue: { ...AppTypography.heading, color: AppColors.text, fontVariant: ['tabular-nums'] },
  quote: { borderLeftWidth: 3, paddingLeft: AppSpacing.md, gap: 4 },
  issue: { ...AppTypography.rowTitle, color: AppColors.text },
});
