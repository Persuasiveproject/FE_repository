import { ApiError, apiRequest } from './api-client.ts';
import { id, invalidResponse, nextCursor, record, string, timestamp } from './api-values.ts';

export type AnnouncementSummary = { id: string; title: string; publishedAt: string };
type Announcement = AnnouncementSummary & { body: string };
type AnnouncementPage = { items: AnnouncementSummary[]; nextCursor: string | null };

// 데모 모드에서만 쓴다. 서버 오류나 빈 목록을 예시 공지로 대체하지 않는다.
const samples: Announcement[] = [
  {
    id: '2', publishedAt: '2026-12-15T01:00:00Z', title: '토론에 근거 링크를 남기는 방법',
    body: '의견을 쓸 때 참고한 기사나 자료가 있다면 근거 링크를 함께 남겨 주세요.\n\n다른 손님도 원문을 읽고 어떤 부분에 동의하는지 이야기할 수 있어요.',
  },
  {
    id: '1', publishedAt: '2026-12-08T01:00:00Z', title: '처음 오신 손님께',
    body: '영업중에 오신 걸 환영해요. 관심 있는 토론에서 찬성, 반대, 유보 중 지금 생각과 가장 가까운 입장을 골라 보세요.',
  },
];

function summary(value: unknown): AnnouncementSummary {
  const item = record(value);
  const title = string(item.title);
  if (!title.trim()) invalidResponse();
  return { id: id(item.id), title, publishedAt: timestamp(item.publishedAt) };
}

function requireApi(source: string) {
  if (source !== 'api') throw new ApiError(0, 'INVALID_DATA_SOURCE', '데이터 설정을 확인해 주세요.');
}

export async function getAnnouncements(source: string, cursor?: string): Promise<AnnouncementPage> {
  if (source === 'mock') return { items: samples.map(summary), nextCursor: null };
  requireApi(source);
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
  const envelope = record(await apiRequest(`/v1/announcements${query}`, { auth: 'public' }));
  const rows = record(envelope.data).announcements;
  if (!Array.isArray(rows)) invalidResponse();
  const next = nextCursor(record(envelope.meta).nextCursor);
  if (next && (next === cursor || !rows.length)) invalidResponse();
  return { items: rows.map(summary), nextCursor: next };
}

export async function getAnnouncement(source: string, key: string): Promise<Announcement> {
  try { id(key); } catch { throw new ApiError(0, 'INVALID_ID', '공지사항 주소를 확인해 주세요.'); }
  if (source === 'mock') {
    const item = samples.find((entry) => entry.id === key);
    if (!item) throw new ApiError(404, 'NOT_FOUND', '게시 중인 공지사항을 찾을 수 없어요.');
    return { ...item };
  }
  requireApi(source);
  const envelope = record(await apiRequest(`/v1/announcements/${key}`, { auth: 'public' }));
  const entry = record(record(envelope.data).announcement);
  const item = summary(entry);
  const body = string(entry.body);
  if (item.id !== key || !body.trim()) invalidResponse();
  return { ...item, body };
}
