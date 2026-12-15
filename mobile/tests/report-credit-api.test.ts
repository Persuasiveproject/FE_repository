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

test('신고: 의견 신고는 POST /v1/reports로 보내고, 중복 신고는 한국어 문구로 알린다', async () => {
  let reported = false;
  const { gateway, calls } = await signedIn((url) => {
    if (!url.endsWith('/v1/reports')) return undefined;
    if (reported) return Response.json({ error: { code: 'ALREADY_REPORTED', message: 'You already reported this.' } }, { status: 409 });
    reported = true;
    return Response.json({ data: { id: '1', status: 'PENDING' } }, { status: 201 });
  });
  await gateway.reportOpinion!('15', '욕설·비하');
  assert.deepEqual(calls.at(-1), { url: 'https://api.example.test/v1/reports', method: 'POST', body: { targetType: 'OPINION', targetId: '15', reason: '욕설·비하' } });
  await assert.rejects(gateway.reportOpinion!('15', '욕설·비하'), { code: 'ALREADY_REPORTED', message: '이미 신고한 글이에요.' });
});

test('본인 확인이 필요한 서버 오류는 한국어로 바꾸고, 서버가 한국어로 보낸 문구는 그대로 둔다', async () => {
  const { koreanMessage } = await import('../src/services/api-client.ts');
  assert.equal(koreanMessage('IDENTITY_VERIFICATION_REQUIRED', 'Verify identity to continue.'), '본인 확인을 마친 회원만 참여하고 글을 쓸 수 있어요.');
  assert.equal(koreanMessage('ACCOUNT_SUSPENDED', '이용이 제한된 계정이에요.'), '이용이 제한된 계정이에요.');
  assert.equal(koreanMessage('UNKNOWN_CODE', 'Something.'), 'Something.');
});

test('크레딧 내역: 변동 사유를 한국어로, 금액을 숫자로 읽는다', async () => {
  const { gateway } = await signedIn((url) => {
    if (url.endsWith('/v1/me/credits/history')) return Response.json({ data: { histories: [
      { id: '3', amount: '-5.000000', reason: 'REPORT_PENALTY', refId: '9', createdAt: '2026-11-25T10:00:00Z' },
      { id: '2', amount: '1.500000', reason: 'PERSUASION_REWARD', refId: '8', createdAt: '2026-11-25T09:00:00Z' },
      { id: '1', amount: '30.000000', reason: 'SIGNUP_BONUS', refId: null, createdAt: '2026-11-25T08:00:00Z' },
    ] }, meta: { nextCursor: null } });
  });
  const entries = await gateway.getCreditHistory!();
  assert.deepEqual(entries.map((entry) => [entry.label, entry.amount]), [['신고 처리로 감점', -5], ['내 의견이 영업에 성공', 1.5], ['가입 축하', 30]]);
});

test('내 글 삭제: DELETE /v1/posts/:id, 남의 글이면 한국어로 알린다', async () => {
  const { gateway, calls } = await signedIn((url, init) => {
    if (url.endsWith('/v1/posts/15') && init?.method === 'DELETE') return new Response(null, { status: 204 });
    if (url.endsWith('/v1/posts/16')) return Response.json({ error: { code: 'NOT_POST_AUTHOR', message: 'Only the author can delete this post.' } }, { status: 403 });
    return undefined;
  });
  await gateway.deletePost!('15');
  assert.deepEqual(calls.at(-1), { url: 'https://api.example.test/v1/posts/15', method: 'DELETE', body: undefined });
  await assert.rejects(gateway.deletePost!('16'), { code: 'NOT_POST_AUTHOR', message: '내가 쓴 글만 바꿀 수 있어요.' });
});

test('내가 쓴 글: /v1/me/posts를 읽고 가려진 글을 표시한다', async () => {
  const post = { postId: '21', debateId: '3', parentId: null, rootId: null, stanceAtWrite: 'CON', status: 'VISIBLE', content: '반대 의견', createdAt: '2026-11-25T09:00:00Z',
    updatedAt: '2026-11-25T09:00:00Z', upvoteCount: 4, downvoteCount: 0, persuasionCount: 1, replyCount: 2, anonymousNo: 7, references: [] };
  const { gateway } = await signedIn((url) => url.endsWith('/v1/me/posts')
    ? Response.json({ data: { posts: [post, { ...post, postId: '22', parentId: '21', status: 'FILTERED', content: '삭제된 글입니다' }] }, meta: { nextCursor: null } }) : undefined);
  const posts = await gateway.listMyPosts!();
  assert.deepEqual(posts.map((item) => [item.id, item.stance, item.hidden, item.parentId]), [['21', 'CON', false, null], ['22', 'CON', true, '21']]);
});

test('토론 글 목록: 삭제·가려진 글이 섞여도 목록을 읽고 카드에 표시 상태를 넘긴다', async () => {
  const { parsePublicPosts, toOpinionCard } = await import('../src/services/public-debate-api.ts');
  const base = { postId: '1', debateId: '3', parentId: null, rootId: null, stanceAtWrite: 'PRO', status: 'VISIBLE', content: '본문', createdAt: '2026-11-25T09:00:00Z',
    updatedAt: '2026-11-25T09:00:00Z', upvoteCount: 0, downvoteCount: 0, persuasionCount: 0, replyCount: 1, anonymousNo: 2 };
  const page = parsePublicPosts({ data: { posts: [base, { ...base, postId: '2', status: 'DELETED', content: '' }, { ...base, postId: '4', status: 'FILTERED', content: '' }] }, meta: { nextCursor: null } }, '3');
  assert.deepEqual(page.items.map((item) => toOpinionCard(item).hidden), [undefined, 'DELETED', 'FILTERED']);
  assert.throws(() => parsePublicPosts({ data: { posts: [{ ...base, status: 'UNKNOWN' }] }, meta: { nextCursor: null } }, '3'));
});
