import { apiRequest } from './api-client.ts';
import { count, id, invalidResponse, kindLabel, nextCursor, nullableTime, record, roomKind, string, timestamp } from './api-values.ts';
import type { CategoriesResponse, CategoryDto, JoinedDebateDto, JoinedDebatesResponse, PublicDebateDto, PublicDebatesQuery, PublicDebatesResponse } from '../types/api';
import type { Discussion } from '../types/discussion';

export function parseCategories(value: unknown): CategoriesResponse {
  const data = record(record(value).data);
  if (!Array.isArray(data.categories)) invalidResponse();
  const categories = data.categories.map((entry): CategoryDto => {
    const item = record(entry);
    return { id: id(item.id), name: string(item.name), sortOrder: count(item.sortOrder) };
  });
  return { data: { categories } };
}
export function parsePublicDebateItems(value: unknown): PublicDebateDto[] {
  return debateItems(value, false) as PublicDebateDto[];
}
type DebateListItem = JoinedDebateDto & Pick<PublicDebateDto, 'topOpinions' | 'todayParticipantCount'>;
function debateItems(value: unknown, includeGroups: boolean): DebateListItem[] {
  if (!Array.isArray(value)) invalidResponse();
  return value.map((entry): DebateListItem => {
    const item = record(entry);
    const kind = roomKind(item.kind);
    const spaceId = item.spaceId === undefined || item.spaceId === null ? undefined : id(item.spaceId);
    if ((!includeGroups && spaceId) || (kind === 'CUSTOM' && !spaceId)) invalidResponse();
    if (item.status !== 'OPEN' && item.status !== 'CLOSED') invalidResponse();
    return {
      id: id(item.id), kind, ...(spaceId ? { spaceId } : {}), title: string(item.title), status: item.status,
      createdAt: timestamp(item.createdAt), categoryId: id(item.categoryId),
      participantCount: count(item.participantCount), opinionCount: count(item.opinionCount), viewCount: count(item.viewCount),
      startedAt: nullableTime(item.startedAt), endsAt: nullableTime(item.endsAt),
      closedAt: nullableTime(item.closedAt), canceledAt: nullableTime(item.canceledAt),
      ...(typeof item.todayParticipantCount === 'number' ? { todayParticipantCount: count(item.todayParticipantCount) } : {}),
      ...(item.topOpinions && typeof item.topOpinions === 'object' ? { topOpinions: topOpinions(record(item.topOpinions)) } : {}),
    };
  });
}
function topOpinions(raw: Record<string, unknown>) {
  const side = (value: unknown) => {
    if (value == null) return null;
    const entry = record(value);
    return { postId: id(entry.postId), content: string(entry.content), upvoteCount: count(entry.upvoteCount) };
  };
  return { PRO: side(raw.PRO), CON: side(raw.CON) };
}
export function parsePublicDebates(value: unknown): PublicDebatesResponse {
  const envelope = record(value);
  const data = record(envelope.data);
  const meta = record(envelope.meta);
  return { data: { debates: parsePublicDebateItems(data.debates) }, meta: { nextCursor: nextCursor(meta.nextCursor) } };
}

export function parseJoinedDebates(value: unknown): JoinedDebatesResponse {
  const envelope = record(value);
  const data = record(envelope.data);
  return { data: { debates: debateItems(data.debates, true) }, meta: { nextCursor: nextCursor(record(envelope.meta).nextCursor) } };
}

export async function getPublicCategories(signal?: AbortSignal): Promise<CategoryDto[]> {
  const response = await apiRequest<unknown>('/v1/categories', { auth: 'public', signal });
  return parseCategories(response).data.categories;
}
export async function getPublicDebates(query: PublicDebatesQuery = {}, signal?: AbortSignal): Promise<PublicDebatesResponse> {
  const search = new URLSearchParams({ sort: 'latest' });
  if (query.query?.trim()) search.set('query', query.query.trim());
  if (query.categoryId) search.set('categoryId', query.categoryId);
  if (query.status) search.set('status', query.status);
  if (query.kind) search.set('kind', query.kind);
  if (query.cursor) search.set('cursor', query.cursor);
  const response = await apiRequest<unknown>(`/v1/debates?${search}`, { auth: 'public', signal });
  return parsePublicDebates(response);
}

export function toDiscussion(item: DebateListItem, categories: CategoryDto[]): Discussion {
  return {
    id: item.id,
    category: categories.find((category) => category.id === item.categoryId)?.name ?? '분류 미확인',
    title: item.title,
    // #15에는 본문 요약이 없습니다. 설명이나 현재 입장을 예시 값으로 채우지 않습니다.
    description: '', participants: item.participantCount, opinionCount: item.opinionCount,
    kind: kindLabel(item.kind), ...(item.spaceId ? { spaceId: item.spaceId } : {}), status: item.status, endsAt: item.endsAt, startedAt: item.startedAt ?? item.createdAt,
    ...(item.todayParticipantCount !== undefined ? { todayJoins: item.todayParticipantCount } : {}),
    ...(item.topOpinions ? { topQuotes: (['PRO', 'CON'] as const).flatMap((stance) => item.topOpinions![stance] ? [{ stance, content: item.topOpinions![stance]!.content }] : []) } : {}),
  };
}

export function appendDebatePage(items: PublicDebateDto[], page: PublicDebatesResponse, requestedCursors: string[]): PublicDebateDto[] {
  if (page.meta.nextCursor !== null && requestedCursors.includes(page.meta.nextCursor)) invalidResponse();
  // 페이지 사이에 항목이 겹쳐도 카드/React key가 중복되지 않게 최신 응답으로 갱신합니다.
  return [...new Map([...items, ...page.data.debates].map((item) => [item.id, item])).values()];
}
