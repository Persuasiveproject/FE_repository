import { apiRequest } from './api-client.ts';
import { count, id, invalidResponse, nullableTime, record, string, timestamp } from './api-values.ts';

// 공개용 '토론 이야기'. 관리자가 검수·발행한 글만 서버가 준다. 로그인 없이 읽는다.
export type StoryCard = { debateId: string; title: string; debateTitle: string; category: string; publishedAt: string; preview: string };
export type StoryStance = 'PRO' | 'CON' | 'NEUTRAL';
export type Story = StoryCard & {
  body: string; closedAt: string | null;
  stats: { participants: number; final: Record<StoryStance, number | null>; changeRate: number | null };
  persuasiveOpinions: { stance: StoryStance; persuadedCount: number; excerpt: string }[];
  issues: { title: string; pro: string | null; con: string | null }[];
};

const STANCES = ['PRO', 'CON', 'NEUTRAL'] as const;
function stance(value: unknown): StoryStance {
  if (!STANCES.includes(value as StoryStance)) invalidResponse();
  return value as StoryStance;
}
function rate(value: unknown): number | null {
  if (value === null) return null;
  if (typeof value !== 'number' || value < 0 || value > 1) invalidResponse();
  return value;
}
const text = (value: unknown) => value === null || value === undefined ? null : string(value);

function card(value: unknown): StoryCard {
  const s = record(value);
  return { debateId: id(s.debateId), title: string(s.title), debateTitle: string(s.debateTitle), category: string(s.category),
    publishedAt: timestamp(s.publishedAt), preview: string(s.preview) };
}

export async function getStories(page = 1): Promise<{ stories: StoryCard[]; hasNext: boolean; page: number }> {
  const data = record(record(await apiRequest(`/v1/stories?page=${page}`, { auth: 'public' })).data);
  if (!Array.isArray(data.stories) || typeof data.hasNext !== 'boolean') invalidResponse();
  return { stories: data.stories.map(card), hasNext: data.hasNext, page: count(data.page) };
}

export async function getStory(debateId: string): Promise<Story> {
  const data = record(record(await apiRequest(`/v1/stories/${debateId}`, { auth: 'public' })).data);
  const stats = record(data.stats);
  const final = record(stats.final);
  if (!Array.isArray(data.persuasiveOpinions) || !Array.isArray(data.issues)) invalidResponse();
  return {
    ...card(data), body: string(data.body), closedAt: nullableTime(data.closedAt),
    stats: { participants: count(stats.participants), changeRate: rate(stats.changeRate),
      final: { PRO: rate(final.PRO ?? null), CON: rate(final.CON ?? null), NEUTRAL: rate(final.NEUTRAL ?? null) } },
    persuasiveOpinions: data.persuasiveOpinions.map((entry) => {
      const o = record(entry);
      return { stance: stance(o.stanceAtWrite), persuadedCount: count(o.persuadedCount), excerpt: string(o.excerpt) };
    }),
    issues: data.issues.map((entry) => {
      const i = record(entry);
      return { title: string(i.title), pro: text(i.pro), con: text(i.con) };
    }),
  };
}

// 공유 링크는 서버가 그리는 공유 페이지(/s/번호)다. 검색 로봇과 메신저 미리보기가 본문을 읽는다.
export function siteUrl(): string {
  if (typeof window !== 'undefined' && window.location?.origin?.startsWith('http')) return window.location.origin;
  return (process.env.EXPO_PUBLIC_SITE_URL || 'https://yeongup.shop').replace(/\/$/, '');
}
export const shareLink = (debateId: string) => `${siteUrl()}/s/${debateId}`;
