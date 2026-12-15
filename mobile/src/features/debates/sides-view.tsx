import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { Icon } from '@/components/ui/icon';
import { AppColors, AppRadius, AppSpacing, AppTypography, StanceColors } from '@/constants/theme';
import { STANCE_LABEL } from '@/features/core/rules';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { getPublicPosts } from '@/services/public-debate-api';
import type { PublicPostDto } from '@/types/api';
import type { Issue, SourceQuote, Stance, Summary } from '@/types/core';

type Line = { text: string; opinionIds: string[]; quotes?: SourceQuote[] };

function sectionItems(summary: Summary | null, prefix: string): Line[] {
  const section = summary?.sections.find((item) => item.title.startsWith(prefix));
  if (!section) return [];
  if (section.items?.length) return section.items;
  const lines = section.text.split('\n').map((line) => line.replace(/^\s*-\s*/, '').trim()).filter(Boolean);
  return lines.map((text, i) => ({ text, opinionIds: i === lines.length - 1 ? section.opinionIds : [] }));
}

// 찬반을 탭으로 나누지 않고 대화처럼: 쟁점마다 찬성 말풍선은 왼쪽, 반대 말풍선은 오른쪽.
// 쟁점 정리가 없으면(간단토론 등) 요약 문장을 찬성·반대 번갈아 놓는다. 유보 쪽 정리는 맨 아래 가운데.
export function SidesView({ debateId, summary, issues, myStance }: { debateId: string; summary: Summary | null; issues: Issue[]; myStance: Stance | null }) {
  const neutral = sectionItems(summary, '유보');
  const pro = sectionItems(summary, '찬성'); const con = sectionItems(summary, '반대');
  const pairs = Array.from({ length: Math.max(pro.length, con.length) }, (_, i) => ({ pro: pro[i] ?? null, con: con[i] ?? null }));
  const empty = issues.length === 0 && pairs.length === 0 && neutral.length === 0;
  return <View style={styles.wrap}>
    {summary?.generatedAt && <Text style={styles.when}>{new Date(summary.generatedAt).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}에 정리</Text>}
    {empty && <Text style={styles.empty}>의견이 더 모이면 양쪽 이야기를 정리해 드려요</Text>}
    {issues.length > 0 ? issues.map((issue, i) => <View key={i} style={styles.issue}>
      <Text style={styles.issueTitle}>{issue.title}</Text>
      <Bubble debateId={debateId} side="PRO" line={issue.pro} awaiting={issue.awaiting === 'PRO'} myStance={myStance} />
      <Bubble debateId={debateId} side="CON" line={issue.con} awaiting={issue.awaiting === 'CON'} myStance={myStance} />
    </View>) : pairs.map((pair, i) => <View key={i} style={styles.issue}>
      {pair.pro && <Bubble debateId={debateId} side="PRO" line={pair.pro} myStance={myStance} />}
      {pair.con && <Bubble debateId={debateId} side="CON" line={pair.con} myStance={myStance} />}
    </View>)}
    {neutral.length > 0 && <View style={styles.issue}>
      {neutral.map((line, i) => <Bubble key={i} debateId={debateId} side="NEUTRAL" line={line} myStance={myStance} />)}
    </View>}
  </View>;
}

function Bubble({ debateId, side, line, awaiting = false, myStance }: { debateId: string; side: Stance; line: Line | null; awaiting?: boolean; myStance: Stance | null }) {
  const [open, setOpen] = useState(false);
  const tone = StanceColors[side];
  const align = side === 'PRO' ? styles.left : side === 'CON' ? styles.right : styles.center;
  if (!line) {
    if (!awaiting) return null;
    return <View style={[styles.col, align]}>
      <View style={[styles.waiting, side === 'CON' ? styles.tailRight : styles.tailLeft]}>
        <Text style={styles.waitingText}>아직 {STANCE_LABEL[side]} 쪽 이야기가 없어요</Text>
        {myStance === side && <AppButton label="의견 남기기" variant="primary" onPress={() => router.navigate({ pathname: '/discussions/[id]/opinion', params: { id: debateId } })} />}
      </View>
    </View>;
  }
  return <View style={[styles.col, align]}>
    <Text style={[styles.label, { color: tone.text }]}>{STANCE_LABEL[side]}</Text>
    <View style={[styles.bubble, { backgroundColor: tone.tint }, side === 'PRO' ? styles.tailLeft : side === 'CON' ? styles.tailRight : null]}>
      <Text style={styles.text}>{line.text}</Text>
      {line.opinionIds.length > 0 && <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={6} onPress={() => setOpen((v) => !v)} style={styles.sourceToggle}>
        <Text style={[styles.sourceText, { color: tone.text }]}>의견 {line.opinionIds.length}개</Text>
        <Icon name={open ? 'chevronUp' : 'down'} size={14} color={tone.text} strokeWidth={2.2} />
      </Pressable>}
    </View>
    {open && (line.quotes ? <QuoteList quotes={line.quotes} /> : <SourceList debateId={debateId} ids={line.opinionIds} />)}
  </View>;
}

// 서버가 근거 글의 앞부분을 같이 주면 바로 보여 준다.
function QuoteList({ quotes }: { quotes: SourceQuote[] }) {
  return <View style={styles.sources}>
    {quotes.map((quote, i) => <View key={`${quote.id}-${i}`} style={styles.source}>
      <Text style={[styles.sourceStance, { color: StanceColors[quote.stance].text }]}>{STANCE_LABEL[quote.stance]}</Text>
      <Text numberOfLines={4} style={styles.sourceBody}>{quote.excerpt}</Text>
    </View>)}
  </View>;
}

// 옛 서버(앞부분 없음): 바탕이 된 의견들을 그 자리에서 펼쳐 본다. 의견 목록을 몇 쪽까지 읽어 해당 의견을 찾는다.
function SourceList({ debateId, ids }: { debateId: string; ids: string[] }) {
  const loader = useCallback(async () => {
    const found = new Map<string, PublicPostDto>();
    let cursor: string | undefined;
    for (let page = 0; page < 6 && found.size < ids.length; page += 1) {
      const result = await getPublicPosts(debateId, { sort: 'latest', cursor });
      for (const post of result.items) if (ids.includes(post.postId)) found.set(post.postId, post);
      if (!result.nextCursor) break;
      cursor = result.nextCursor;
    }
    return ids.map((id) => found.get(id)).filter((post): post is PublicPostDto => !!post);
  }, [debateId, ids]);
  const { resource } = useFocusResource(loader);
  if (resource.status === 'loading') return <Text style={styles.sourceNote}>불러오는 중</Text>;
  if (resource.status === 'error') return <Text style={styles.sourceNote}>의견을 불러오지 못했어요</Text>;
  return <View style={styles.sources}>
    {resource.data.map((post) => <View key={post.postId} style={styles.source}>
      <Text style={[styles.sourceStance, { color: StanceColors[post.stanceAtWrite].text }]}>{STANCE_LABEL[post.stanceAtWrite]} · {post.authorDisplayName ?? (post.anonymousNo === null ? '그룹 회원' : `익명 ${post.anonymousNo}`)}</Text>
      <Text numberOfLines={4} style={styles.sourceBody}>{post.content}</Text>
    </View>)}
    {resource.data.length < ids.length && <Text style={styles.sourceNote}>{ids.length - resource.data.length}개는 지금 볼 수 없어요</Text>}
  </View>;
}

const styles = StyleSheet.create({
  wrap: { gap: AppSpacing.lg },
  when: { ...AppTypography.caption, color: AppColors.textSecondary },
  empty: { ...AppTypography.body, color: AppColors.textSecondary, textAlign: 'center', paddingVertical: AppSpacing.xl },
  issue: { gap: AppSpacing.sm },
  issueTitle: { ...AppTypography.label, fontWeight: '800', color: AppColors.text, textAlign: 'center' },
  col: { gap: 4, maxWidth: '86%' },
  left: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  right: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  center: { alignSelf: 'center', alignItems: 'center' },
  label: { ...AppTypography.caption, fontSize: 12, fontWeight: '800' },
  bubble: { borderRadius: AppRadius.bubble, paddingHorizontal: 14, paddingVertical: 11, gap: 6 },
  tailLeft: { borderTopLeftRadius: 4 },
  tailRight: { borderTopRightRadius: 4 },
  text: { ...AppTypography.body, color: AppColors.text },
  sourceToggle: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start' },
  sourceText: { ...AppTypography.caption, fontWeight: '800' },
  waiting: { borderRadius: AppRadius.bubble, borderWidth: 1.5, borderStyle: 'dashed', borderColor: AppColors.border, padding: 12, gap: 8 },
  waitingText: { ...AppTypography.body, fontSize: 14, color: AppColors.textSecondary },
  sources: { gap: 6, alignSelf: 'stretch' },
  source: { gap: 2, padding: 10, borderRadius: 12, backgroundColor: AppColors.soft },
  sourceStance: { ...AppTypography.caption, fontSize: 12, fontWeight: '700' },
  sourceBody: { ...AppTypography.body, fontSize: 14, color: AppColors.text },
  sourceNote: { ...AppTypography.caption, color: AppColors.textSecondary },
});
