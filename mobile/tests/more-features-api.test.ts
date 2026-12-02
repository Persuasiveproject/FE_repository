import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { clearBasicAuth } from '../src/services/basic-auth.ts';
import { createHttpGateway } from '../src/services/http-gateway.ts';

const savedFetch = globalThis.fetch;
const savedBase = process.env.EXPO_PUBLIC_API_BASE_URL;
afterEach(() => { clearBasicAuth(); globalThis.fetch = savedFetch; if (savedBase === undefined) delete process.env.EXPO_PUBLIC_API_BASE_URL; else process.env.EXPO_PUBLIC_API_BASE_URL = savedBase; });

const baseUser = { id: '42', status: 'ACTIVE', identityVerified: true, nickname: '판다', interests: [], credit: '30.000000', badges: [] };

async function signedIn(route: (url: string, init?: RequestInit) => Response | undefined) {
  process.env.EXPO_PUBLIC_API_BASE_URL = 'https://api.example.test';
  const gateway = createHttpGateway();
  const calls: { url: string; method: string; body: unknown }[] = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (url.endsWith('/v1/auth/kakao')) return Response.json({ data: { status: 'LOGGED_IN', accessToken: 'tok', expiresAt: '2026-12-25T00:00:00Z', user: baseUser } });
    return route(url, init) ?? Response.json({ error: { code: 'NOT_FOUND', message: 'x' } }, { status: 404 });
  };
  await gateway.signInKakao!('code', 'https://app.example/auth/kakao');
  return { gateway, calls };
}

const post = (changes: Record<string, unknown> = {}) => ({ postId: '21', debateId: '3', parentId: null, rootId: null, stanceAtWrite: 'PRO', status: 'VISIBLE',
  content: '본문', createdAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T09:00:00Z', upvoteCount: 1, downvoteCount: 0, persuasionCount: 0, replyCount: 0,
  anonymousNo: 2, references: [], ...changes });

test('근거 링크: 글과 함께 보내고, 안전 확인을 마친 링크만 주소를 읽는다', async () => {
  const { parsePublicPosts, toOpinionCard } = await import('../src/services/public-debate-api.ts');
  const page = parsePublicPosts({ data: { posts: [post({ references: [
    { referenceId: '7', status: 'SAFE', url: 'https://example.org/a', checkedAt: '2026-12-01T09:01:00Z' },
    { referenceId: '8', status: 'PENDING', url: null, checkedAt: null },
    { referenceId: '9', status: 'UNSAFE', url: null, checkedAt: '2026-12-01T09:01:00Z' },
  ] })] }, meta: { nextCursor: null } }, '3');
  assert.deepEqual(toOpinionCard(page.items[0]).references, [
    { id: '7', status: 'SAFE', url: 'https://example.org/a' }, { id: '8', status: 'PENDING', url: null }, { id: '9', status: 'UNSAFE', url: null }]);
  assert.deepEqual(parsePublicPosts({ data: { posts: [{ ...post(), references: undefined }] }, meta: { nextCursor: null } }, '3').items[0].references, []);
  assert.throws(() => parsePublicPosts({ data: { posts: [post({ references: [{ referenceId: '7', status: 'WHAT', url: null }] })] }, meta: { nextCursor: null } }, '3'));

  const { gateway, calls } = await signedIn((url) => {
    if (url.endsWith('/v1/debates/3/posts')) return Response.json({ data: { postId: '30', stanceAtWrite: 'PRO', status: 'VISIBLE', createdAt: '2026-12-01T09:00:00Z', references: [] } }, { status: 201 });
    if (url.endsWith('/v1/references/7/challenges')) return Response.json({ data: { id: '1', status: 'PENDING' } }, { status: 201 });
    return undefined;
  });
  await gateway.postOpinion({ debateId: '3', content: '근거가 있는 의견', references: ['https://example.org/a'] }, 'req-1');
  assert.deepEqual(calls.find((call) => call.url.endsWith('/posts'))?.body, { content: '근거가 있는 의견', references: [{ url: 'https://example.org/a' }] });
  await gateway.challengeReference!('7', '링크가 열리지 않아요');
  assert.deepEqual(calls.at(-1), { url: 'https://api.example.test/v1/references/7/challenges', method: 'POST', body: { reason: '링크가 열리지 않아요' } });
});

test('북마크: 저장·해제 요청과 저장 목록, 저장 상태 기억', async () => {
  const { bookmarks } = await import('../src/services/bookmarks.ts');
  const { gateway, calls } = await signedIn((url, init) => {
    if (url.endsWith('/v1/posts/21/bookmark')) return init?.method === 'PUT' ? Response.json({ data: { bookmarked: true } }) : new Response(null, { status: 204 });
    if (url.endsWith('/v1/me/bookmarks')) return Response.json({ data: { posts: [post({ postId: '40' })] }, meta: { nextCursor: null } });
    return undefined;
  });
  assert.deepEqual((await gateway.listBookmarks!()).map((item) => item.id), ['40']);
  assert.equal(bookmarks.has('40'), true);
  await gateway.setBookmark!('21', true);
  assert.equal(calls.at(-1)?.method, 'PUT');
  assert.equal(bookmarks.has('21'), true);
  await gateway.setBookmark!('21', false);
  assert.equal(calls.at(-1)?.method, 'DELETE');
  assert.equal(bookmarks.has('21'), false);
});

test('알림 읽음: 하나는 PATCH isRead true, 전체는 read-all', async () => {
  const { gateway, calls } = await signedIn((url) => {
    if (url.endsWith('/v1/me/notifications/5')) return Response.json({ data: { notificationId: '5', isRead: true } });
    if (url.endsWith('/v1/me/notifications/read-all')) return Response.json({ data: { updatedCount: 3 } });
    return undefined;
  });
  await gateway.markNotificationRead!('5');
  assert.deepEqual(calls.at(-1), { url: 'https://api.example.test/v1/me/notifications/5', method: 'PATCH', body: { isRead: true } });
  await gateway.markAllNotificationsRead!();
  assert.equal(calls.at(-1)?.url, 'https://api.example.test/v1/me/notifications/read-all');
});

test('배지 목록, 참여 추이, 비슷한 토론', async () => {
  const { gateway } = await signedIn((url) => {
    if (url.endsWith('/v1/me/badges')) return Response.json({ data: { badges: [{ id: '1', name: '첫 영업', iconUrl: '', acquiredAt: '2026-12-01T09:00:00Z', isRepresentative: true }] } });
    if (url.endsWith('/v1/debates/3/trend')) return Response.json({ data: { points: [
      { recordedAt: '2026-12-01T09:00:00Z', total: 2, pro: null, con: null, neutral: null }, { recordedAt: '2026-12-01T10:00:00Z', total: 3, pro: null, con: null, neutral: null }] } });
    if (url.includes('/v1/debates/similar?')) return Response.json({ data: { debates: [{ id: '8', title: '기말고사 대신 팀 프로젝트', status: 'OPEN', participantCount: 12 }] } });
    return undefined;
  });
  assert.deepEqual(await gateway.listBadges!(), [{ id: '1', name: '첫 영업', iconUrl: null, acquiredAt: '2026-12-01T09:00:00Z', representative: true }]);
  assert.deepEqual((await gateway.getTrend!('3')).map((point) => point.joined), [2, 3]);
  assert.deepEqual(await gateway.findSimilarDebates!('기말고사 대신'), [{ id: '8', title: '기말고사 대신 팀 프로젝트', participants: 12, status: 'OPEN' }]);
});

test('통계 정보: /v1/me에서 읽고 PUT으로 네 항목을 저장한다', async () => {
  const demographic = { gender: 'F', birthYear: 2003, region: '서울특별시', statisticsConsent: true, consentUpdatedAt: '2026-12-01T09:00:00Z' };
  const { gateway, calls } = await signedIn((url) => {
    if (url.endsWith('/v1/me/demographic')) return Response.json({ data: { demographic } });
    return undefined;
  });
  const saved = await gateway.saveDemographic!({ gender: 'F', birthYear: 2003, region: '서울', statisticsConsent: true });
  assert.deepEqual(calls.at(-1)?.body, { gender: 'F', birthYear: 2003, region: '서울', statisticsConsent: true });
  assert.deepEqual(saved, { gender: 'F', birthYear: 2003, region: '서울특별시', statisticsConsent: true });
});

test('결과: 성별·나이·지역 분포를 읽고, 숨겨진 경우 null', async () => {
  const { parseResults } = await import('../src/services/http-models.ts');
  const base = { counts: { totalParticipants: 20, opinionCount: 1, rebuttalCount: 0, finalPro: 10, finalCon: 10, finalNeutral: 0, stanceChangedCount: 2, stanceKeptCount: 18 },
    sankeyData: [], computedAt: '2026-12-01T09:00:00Z' };
  const rows = [{ label: 'F', count: 12, percentage: 60 }, { label: '미응답', count: 8, percentage: 40 }];
  assert.deepEqual(parseResults({ data: { ...base, genderData: rows, ageData: null, regionData: null } }, '3').demographics, { gender: rows, age: null, region: null });
  assert.equal(parseResults({ data: { ...base, genderData: null, ageData: null, regionData: null } }, '3').demographics, null);
});

test('근거 링크 관리: 추가·수정은 POST references, 삭제는 DELETE, 신고된 링크는 한국어 안내', async () => {
  const { gateway, calls } = await signedIn((url, init) => {
    if (url.endsWith('/v1/posts/21/references')) return Response.json({ data: { referenceId: '31', status: 'PENDING' } }, { status: 201 });
    if (url.endsWith('/v1/references/31') && init?.method === 'DELETE') return new Response(null, { status: 204 });
    if (url.endsWith('/v1/references/32')) return Response.json({ error: { code: 'REFERENCE_HAS_REPORTS', message: 'Reported links cannot be deleted.' } }, { status: 409 });
    return undefined;
  });
  assert.deepEqual(await gateway.saveReference!('21', 'https://example.org/a'), { id: '31', status: 'PENDING', url: null });
  assert.deepEqual(calls.at(-1)?.body, { url: 'https://example.org/a' });
  await gateway.saveReference!('21', 'https://example.org/b', '31');
  assert.deepEqual(calls.at(-1)?.body, { url: 'https://example.org/b', referenceId: '31' });
  await gateway.deleteReference!('31');
  assert.equal(calls.at(-1)?.method, 'DELETE');
  await assert.rejects(gateway.deleteReference!('32'), { message: '신고가 접수된 링크는 삭제할 수 없어요.' });
});
