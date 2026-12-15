import { apiRequest, ApiError } from './api-client.ts';
import { count, id, invalidResponse, nextCursor, opinionText, nullableTime, record, routeId, string, timestamp } from './api-values.ts';
import { getPublicCategories, parsePublicDebateItems, toDiscussion } from './public-api.ts';
import type { PublicDetailDto, PublicHomeDto, PublicPostDto, PublicPostPage, PublicPostQuery } from '../types/api';
import type { CoachResult, Issue, IssueMap, IssueSide, OpinionCardData, OpinionReference, SourceQuote, Summary, SummaryItem } from '../types/core';
import type { HomeFeed } from '../types/discussion';
import { parseMembership } from './http-models.ts';
import { getAuthRevision, subscribeBasicAuth } from './basic-auth.ts';
import { nextPostRevision, rememberPostRead } from './post-observation.ts';

export function parsePublicHome(value: unknown): PublicHomeDto {
  const data = record(record(value).data);
  return { popularDebates: parsePublicDebateItems(data.popularDebates), recommendedDebates: parsePublicDebateItems(data.recommendedDebates) };
}
export async function getPublicHomeFeed(signal?: AbortSignal): Promise<HomeFeed> {
  const revision = getAuthRevision();
  const [response, categories] = await Promise.all([
    apiRequest<unknown>('/v1/home', { auth: 'optional', signal }), getPublicCategories(signal),
  ]);
  if (revision !== getAuthRevision()) throw new ApiError(0, 'SESSION_CHANGED', '계정이 변경되었습니다. 홈을 다시 열어 주세요.');
  const data = parsePublicHome(response);
  return { popular: data.popularDebates.map((item) => toDiscussion(item, categories)), recommended: data.recommendedDebates.map((item) => toDiscussion(item, categories)) };
}

export function parsePublicDetail(value: unknown): PublicDetailDto {
  const data = record(record(value).data);
  const item = record(data.debate);
  const category = record(item.category);
  if (item.kind !== 'QUICK' && item.kind !== 'ENDLESS') invalidResponse();
  if (item.status !== 'OPEN' && item.status !== 'CLOSED') invalidResponse();
  const participants = count(item.participantCount);
  if (count(data.participantCount) !== participants) invalidResponse();
  return {
    id: id(item.id), kind: item.kind, title: string(item.title), content: string(item.content), status: item.status,
    category: { id: id(category.id), name: string(category.name), sortOrder: count(category.sortOrder) },
    createdAt: timestamp(item.createdAt), startedAt: nullableTime(item.startedAt), endsAt: nullableTime(item.endsAt),
    closedAt: nullableTime(item.closedAt), canceledAt: nullableTime(item.canceledAt), participantCount: participants,
    durationMinutes: item.durationMinutes === null ? null : count(item.durationMinutes),
    myParticipation: data.myParticipation === null ? null : parseMembership(data.myParticipation),
  };
}

function parsePost(value: unknown): PublicPostDto {
  const item = record(value);
  if (!['PRO', 'CON', 'NEUTRAL'].includes(string(item.stanceAtWrite)) || !['VISIBLE', 'FILTERED', 'DELETED'].includes(string(item.status))) invalidResponse();
  const anonymousNo = count(item.anonymousNo);
  if (anonymousNo === 0) invalidResponse();
  return {
    postId: id(item.postId), debateId: id(item.debateId), parentId: item.parentId === null ? null : id(item.parentId),
    rootId: item.rootId === null ? null : id(item.rootId), stanceAtWrite: item.stanceAtWrite as PublicPostDto['stanceAtWrite'],
    status: item.status as PublicPostDto['status'], anonymousNo, content: opinionText(item.content), createdAt: timestamp(item.createdAt), updatedAt: timestamp(item.updatedAt),
    upvoteCount: count(item.upvoteCount), downvoteCount: count(item.downvoteCount), persuasionCount: count(item.persuasionCount), replyCount: count(item.replyCount),
    references: parseReferences(item.references),
  };
}
export function parseReferences(value: unknown): OpinionReference[] {
  // 이전 서버는 references를 주지 않는다.
  if (value === undefined) return [];
  if (!Array.isArray(value)) invalidResponse();
  return value.map((entry) => {
    const ref = record(entry);
    const status = string(ref.status);
    if (status !== 'PENDING' && status !== 'SAFE' && status !== 'UNSAFE') invalidResponse();
    const url = status === 'SAFE' && typeof ref.url === 'string' && /^https?:\/\//.test(ref.url) ? ref.url : null;
    return { id: id(ref.referenceId), status, url };
  });
}
export function parsePublicPosts(value: unknown, debateId: string, parentId?: string): PublicPostPage {
  const envelope = record(value);
  const data = record(envelope.data);
  const entries = data[parentId === undefined ? 'posts' : 'replies'];
  if (!Array.isArray(entries)) invalidResponse();
  const items = entries.map(parsePost);
  // 다른 토론/부모의 글이 섞인 응답을 현재 화면에 표시하지 않습니다.
  if (items.some((item) => item.debateId !== debateId || item.parentId !== (parentId ?? null))) invalidResponse();
  return { items, nextCursor: nextCursor(record(envelope.meta).nextCursor) };
}

// 전체 글을 다시 훑지 않고 방금 목록에서 본 원문을 전체 답글 화면에도 표시합니다.
// #31은 replies만 반환합니다. 직접 주소를 열어 캐시가 없으면 원문을 만들어 표시하지 않습니다.
const recentPosts = new Map<string, PublicPostDto>();
subscribeBasicAuth(() => recentPosts.clear());
function rememberPosts(items: PublicPostDto[], readRevision: number) {
  for (const item of items) {
    rememberPostRead(item, readRevision);
    recentPosts.delete(item.postId); recentPosts.set(item.postId, item);
    if (recentPosts.size > 200) recentPosts.delete(recentPosts.keys().next().value!);
  }
}
export function getRecentPublicPost(debateId: string, postId: string): PublicPostDto | undefined {
  const item = recentPosts.get(postId);
  return item?.debateId === debateId ? item : undefined;
}
export function toOpinionCard(item: PublicPostDto): OpinionCardData {
  return {
    id: item.postId, authorName: `익명 ${item.anonymousNo}`, stance: item.stanceAtWrite, content: item.content,
    createdAt: item.createdAt, upvotes: item.upvoteCount, downvotes: item.downvoteCount, replyCount: item.replyCount,
    ...(item.status === 'VISIBLE' ? { references: item.references } : { hidden: item.status }),
  };
}
function readError(error: unknown): never {
  if (error instanceof ApiError) {
    const message: Record<string, string> = {
      DEBATE_NOT_FOUND: '토론을 찾을 수 없습니다.', POST_NOT_FOUND: '의견을 찾을 수 없습니다.',
      DRAFT_NOT_ACCESSIBLE: '공개되지 않은 토론입니다.', CURSOR_INVALID: '목록이 변경되었습니다. 다시 불러와 주세요.',
    };
    if (message[error.code]) throw new ApiError(error.status, error.code, message[error.code], error.details);
  }
  throw error;
}
export async function getPublicDetail(debateId: string, signal?: AbortSignal): Promise<PublicDetailDto> {
  const key = routeId(debateId);
  try {
    const item = parsePublicDetail(await apiRequest<unknown>(`/v1/debates/${key}`, { auth: 'optional', signal }));
    if (item.id !== key) invalidResponse();
    return item;
  } catch (error) { return readError(error); }
}
export async function getPublicPosts(debateId: string, query: PublicPostQuery = {}, signal?: AbortSignal): Promise<PublicPostPage> {
  const readRevision = nextPostRevision();
  const key = routeId(debateId);
  const search = new URLSearchParams({ sort: query.sort ?? 'latest' });
  if (query.stance) search.set('stance', query.stance);
  if (query.cursor) search.set('cursor', query.cursor);
  try {
    const page = parsePublicPosts(await apiRequest<unknown>(`/v1/debates/${key}/posts?${search}`, { auth: 'public', signal }), key);
    rememberPosts(page.items, readRevision); return page;
  } catch (error) { return readError(error); }
}
export async function getPublicThread(debateId: string, parentId: string, cursor?: string, signal?: AbortSignal): Promise<PublicPostPage> {
  const readRevision = nextPostRevision();
  const debate = routeId(debateId); const parent = routeId(parentId);
  const search = new URLSearchParams();
  if (cursor) search.set('cursor', cursor);
  try {
    const page = parsePublicPosts(await apiRequest<unknown>(`/v1/posts/${parent}/thread${search.size ? `?${search}` : ''}`, { auth: 'public', signal }), debate, parent);
    rememberPosts(page.items, readRevision); return page;
  } catch (error) { return readError(error); }
}
export function appendPostPage(items: PublicPostDto[], page: PublicPostPage, requested: string[]): PublicPostDto[] {
  if (page.nextCursor !== null && requested.includes(page.nextCursor)) invalidResponse();
  return [...new Map([...items, ...page.items].map((item) => [item.postId, item])).values()];
}

// 알림의 대상은 원글 ID뿐이다. 실제 답글과 원글의 관계를 확인한 뒤 토론 주소를 만든다.
export async function replyDestination(opinionId: string) {
  const parent = routeId(opinionId);
  const body = record(await apiRequest<unknown>(`/v1/posts/${parent}/thread`, { auth: 'required' }));
  const replies = record(body.data).replies;
  if (!Array.isArray(replies)) invalidResponse();
  if (!replies.length) throw new ApiError(404, 'REPLY_NOT_FOUND', '지금은 답글을 볼 수 없어요.');
  const first = parsePost(replies[0]);
  if (first.parentId !== parent) invalidResponse();
  return { id: first.debateId, open: first.rootId ?? parent };
}

// 알림·북마크·요약 링크로 진입했을 때 첫 페이지 뒤의 원글도 펼친다. 오래된 글은 수동 더보기를 유지한다.
export async function getPostsForFocus(debateId: string, query: PublicPostQuery, focusId?: string) {
  let page = await getPublicPosts(debateId, query);
  const requested: string[] = [];
  while (focusId && page.nextCursor && requested.length < 9 && !page.items.some((row) => row.postId === focusId)) {
    const cursor = page.nextCursor;
    requested.push(cursor);
    const next = await getPublicPosts(debateId, { ...query, cursor });
    page = { items: appendPostPage(page.items, next, requested), nextCursor: next.nextCursor };
  }
  return page;
}

// API 43: PRO/CON별 최신 AI 요약. 요약이 아직 없으면 sections가 빈 배열이다.
const summaryTitles = { PRO: '찬성 핵심 근거', CON: '반대 핵심 근거' } as const;
export function parsePublicSummary(value: unknown): Summary {
  const data = record(record(value).data);
  if (!Array.isArray(data.summaries)) invalidResponse();
  const sections: { stance: string; createdAt: string; title: string; text: string; opinionIds: string[]; items?: SummaryItem[] }[] = data.summaries.map((entry) => {
    const item = record(entry);
    if (item.stance !== 'PRO' && item.stance !== 'CON') invalidResponse();
    if (!Array.isArray(item.sourcePostIds)) invalidResponse();
    return {
      stance: item.stance as 'PRO' | 'CON', createdAt: timestamp(item.createdAt),
      title: summaryTitles[item.stance as 'PRO' | 'CON'], text: string(item.summaryText),
      opinionIds: [...new Set(item.sourcePostIds.map(id))],
      items: summaryItems(item.items),
    };
  });
  if (new Set(sections.map((s) => s.stance)).size !== sections.length) invalidResponse();
  // 유보 쪽 정리(neutralSummary)가 있으면 맨 뒤에 붙인다. 모양이 다르면 건너뛴다.
  const neutral = data.neutralSummary && typeof data.neutralSummary === 'object' ? record(data.neutralSummary) : null;
  if (neutral && typeof neutral.summaryText === 'string' && Array.isArray(neutral.sourcePostIds)) {
    sections.push({ stance: 'NEUTRAL', createdAt: timestamp(neutral.createdAt), title: '유보 쪽 이야기', text: neutral.summaryText,
      opinionIds: [...new Set(neutral.sourcePostIds.map(id))], items: summaryItems(neutral.items) });
  }
  // 소수점 유무가 다른 ISO 문자열도 실제 시각으로 비교합니다.
  const generatedAt = sections.reduce<string | null>((latest, section) => latest === null || Date.parse(section.createdAt) > Date.parse(latest) ? section.createdAt : latest, null);
  return { generatedAt, sections: sections.map(({ title, text, opinionIds, createdAt, items }) => ({ title, text, opinionIds, generatedAt: createdAt, ...(items ? { items } : {}) })) };
}
// 줄별 근거(items[].sources). 답글이 근거면 그 답글이 달린 원래 의견(rootPostId)의 대화로 연결한다.
// 옛 서버처럼 items가 없거나 모양이 다르면 undefined를 돌려 화면이 text 기준으로 보이게 한다.
function summaryItems(value: unknown): SummaryItem[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items: SummaryItem[] = [];
  for (const entry of value) {
    const item = record(entry);
    if (typeof item.text !== 'string' || !Array.isArray(item.sources)) return undefined;
    const ids = item.sources.map((source) => {
      const src = record(source);
      return src.rootPostId != null ? id(src.rootPostId) : id(src.postId);
    });
    const quotes = sourceQuotes(item.sources);
    items.push({ text: item.text, opinionIds: [...new Set(ids)], ...(quotes ? { quotes } : {}) });
  }
  return items;
}
// 근거 글의 입장·앞부분(서버가 줄 때만). 하나라도 모양이 다르면 쓰지 않는다.
function sourceQuotes(sources: unknown[]): SourceQuote[] | undefined {
  const quotes: SourceQuote[] = [];
  for (const source of sources) {
    const src = record(source);
    if (typeof src.excerpt !== 'string' || (src.stance !== 'PRO' && src.stance !== 'CON' && src.stance !== 'NEUTRAL')) return undefined;
    quotes.push({ id: src.rootPostId != null ? id(src.rootPostId) : id(src.postId), stance: src.stance, excerpt: src.excerpt });
  }
  return quotes.length ? quotes : undefined;
}
export async function getPublicSummary(debateId: string, signal?: AbortSignal): Promise<Summary> {
  const key = routeId(debateId);
  try { return parsePublicSummary(await apiRequest<unknown>(`/v1/debates/${key}/summary`, { auth: 'public', signal })); }
  catch (error) { return readError(error); }
}

// 쟁점 정리(GET /v1/debates/:id/issues). 근거가 답글이면 그 답글이 달린 원래 의견의 대화로 연결한다.
export function parsePublicIssues(value: unknown): IssueMap {
  const data = record(record(value).data);
  if (!Array.isArray(data.issues)) invalidResponse();
  const side = (raw: unknown): IssueSide | null => {
    if (raw == null) return null;
    const entry = record(raw);
    if (!Array.isArray(entry.sources)) invalidResponse();
    const opinionIds = [...new Set(entry.sources.map((source) => {
      const src = record(source);
      return src.rootPostId != null ? id(src.rootPostId) : id(src.postId);
    }))];
    const quotes = sourceQuotes(entry.sources);
    return opinionIds.length ? { text: string(entry.text), opinionIds, ...(quotes ? { quotes } : {}) } : null;
  };
  const issues = data.issues.map((raw): Issue => {
    const item = record(raw);
    const pro = side(item.pro), con = side(item.con);
    const awaiting = item.awaiting === 'PRO' ? 'PRO' : item.awaiting === 'CON' ? 'CON' : null;
    return { title: string(item.title), pro, con, awaiting: pro && con ? null : awaiting };
  }).filter((issue) => issue.pro || issue.con);
  return { createdAt: data.createdAt == null ? null : timestamp(data.createdAt), issues };
}
export async function getPublicIssues(debateId: string, signal?: AbortSignal): Promise<IssueMap> {
  const key = routeId(debateId);
  try { return parsePublicIssues(await apiRequest<unknown>(`/v1/debates/${key}/issues`, { auth: 'public', signal })); }
  catch (error) { return readError(error); }
}
const COACH_REASONS = ['ATTACK', 'MOCKING', 'GENERALIZING', 'HOSTILE'] as const;
// 작성 코치(POST /v1/debates/:id/posts/coach). 응답 모양이 이상하면 UNAVAILABLE로 보고 그대로 올린다.
export function parseCoach(value: unknown): CoachResult {
  const outer = value && typeof value === 'object' ? (value as { data?: unknown }).data : null;
  const data = (outer && typeof outer === 'object' ? outer : {}) as Record<string, unknown>;
  const reasons = Array.isArray(data.reasons) ? data.reasons.filter((r): r is CoachResult['reasons'][number] => (COACH_REASONS as readonly unknown[]).includes(r)) : [];
  const suggestion = typeof data.suggestion === 'string' && data.suggestion.trim() ? data.suggestion.trim() : null;
  // 제안 글이 없어도 이유가 있으면 SUGGEST다(서버가 올리기를 막는다). 그때는 직접 고치게 한다.
  if (data.verdict === 'SUGGEST' && reasons.length) return { verdict: 'SUGGEST', reasons, suggestion };
  if (data.verdict === 'OK') return { verdict: 'OK', reasons: [], suggestion: null };
  return { verdict: 'UNAVAILABLE', reasons: [], suggestion: null };
}
