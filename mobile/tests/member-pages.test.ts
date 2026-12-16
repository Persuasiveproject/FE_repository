import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { clearBasicAuth, commitBasicAuth, getAuthRevision } from '../src/services/basic-auth.ts';
import { bookmarks } from '../src/services/bookmarks.ts';
import { createHttpGateway } from '../src/services/http-gateway.ts';

const originalFetch = globalThis.fetch;
const origin = 'https://api.example.test';
const oldOrigin = process.env.EXPO_PUBLIC_API_BASE_URL;
const gateway = createHttpGateway();
const cursor = 'a+/b=동:의';
const createdAt = '2026-12-02T00:00:00Z';
const post = (postId: string) => ({ postId, debateId: '1', parentId: null, stanceAtWrite: 'PRO', status: 'VISIBLE',
  content: '내용', createdAt, upvoteCount: 0, replyCount: 0 });

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_BASE_URL = origin;
  commitBasicAuth({ origin, memberId: '42', authorization: 'Bearer local' }, getAuthRevision());
});
afterEach(() => {
  clearBasicAuth();
  globalThis.fetch = originalFetch;
  if (oldOrigin === undefined) delete process.env.EXPO_PUBLIC_API_BASE_URL;
  else process.env.EXPO_PUBLIC_API_BASE_URL = oldOrigin;
});

test('내 글과 북마크는 21번째 글까지 불러오고 겹친 글은 갱신한다', async () => {
  globalThis.fetch = async input => {
    const { pathname, searchParams } = new URL(String(input));
    assert.ok(['/v1/me/posts', '/v1/me/bookmarks'].includes(pathname));
    if (!searchParams.has('cursor')) return Response.json({
      data: { posts: Array.from({ length: 20 }, (_, i) => post(String(21 - i))) }, meta: { nextCursor: cursor } });
    assert.equal(searchParams.get('cursor'), cursor);
    return Response.json({ data: { posts: [{ ...post('2'), content: '변경' }, post('1')] }, meta: { nextCursor: null } });
  };
  for (const load of [gateway.listMyPosts!, gateway.listBookmarks!]) {
    const rows = await load();
    assert.equal(rows.length, 21);
    assert.equal(rows[19].content, '변경');
    assert.equal(rows[20].id, '1');
  }
  assert.equal(bookmarks.has('1'), true);
});

test('북마크 다음 페이지 실패·반복 커서에서 일부만 저장하지 않고 재시도한다', async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    if (++calls > 3) throw new Error('unexpected page');
    return Response.json({ data: { posts: [post('5')] }, meta: { nextCursor: cursor } });
  };
  await assert.rejects(gateway.listBookmarks!(), { code: 'INVALID_RESPONSE' });
  assert.equal(calls, 2);
  assert.equal(bookmarks.loaded(), false);
  assert.equal(bookmarks.has('5'), false);
  globalThis.fetch = async () => Response.json({ data: { posts: [post('6')] } });
  assert.deepEqual((await gateway.listBookmarks!()).map(row => row.id), ['6']);
  assert.equal(bookmarks.has('6'), true);
});

test('북마크 조회 중 계정이 바뀌면 전 계정의 결과를 반영하지 않는다', async () => {
  globalThis.fetch = async input => {
    if (String(input).includes('cursor=')) clearBasicAuth();
    return Response.json({ data: { posts: [post('2')] }, meta: { nextCursor: cursor } });
  };
  await assert.rejects(gateway.listBookmarks!(), { code: 'SESSION_CHANGED' });
  assert.equal(bookmarks.loaded(), false);
  assert.equal(bookmarks.has('2'), false);
});

test('참여 토론은 다음 페이지에서도 상태 필터를 유지한다', async () => {
  globalThis.fetch = async input => {
    const { pathname, searchParams } = new URL(String(input));
    if (pathname === '/v1/categories') return Response.json({ data: { categories: [{ id: '1', name: '일상', sortOrder: 1 }] } });
    assert.equal(searchParams.get('status'), 'OPEN');
    const last = searchParams.get('cursor') === cursor;
    return Response.json({ data: { debates: [{ id: last ? '1' : '2', title: '질문', categoryId: '1', kind: 'QUICK', status: 'OPEN',
      participantCount: 5, opinionCount: 2, viewCount: 2, createdAt, startedAt: createdAt, endsAt: null, closedAt: null, canceledAt: null }] },
      meta: { nextCursor: last ? null : cursor } });
  };
  assert.deepEqual((await gateway.listJoined('OPEN')).map(row => row.id), ['2', '1']);
});

test('지갑과 크레딧은 과거 내역과 세부 사유를 표시하고 지갑 잔액은 한 번만 읽는다', async () => {
  let wallets = 0;
  globalThis.fetch = async input => {
    const { pathname, searchParams } = new URL(String(input));
    if (pathname === '/v1/me/wallet') { wallets++; return Response.json({ data: { coinBalance: 30 } }); }
    const last = searchParams.get('cursor') === cursor;
    const entry = { id: last ? '1' : '2', createdAt };
    const data = pathname === '/v1/me/coin-transactions'
      ? { transactions: [{ ...entry, amount: 5, type: last ? 'WEEKLY_REFILL' : 'SIGNUP_BONUS' }] }
      : { histories: [{ ...entry, amount: last ? '0.035714' : '-0.035714', reason: last ? 'REJOIN_RESTORE' : 'PERSUASION_RECLAIM' }] };
    return Response.json({ data, meta: { nextCursor: last ? null : cursor } });
  };
  const wallet = await gateway.getWallet();
  assert.equal(wallets, 1);
  assert.equal(wallet.balance, 30);
  assert.deepEqual(wallet.transactions.map(row => row.label), ['가입 축하 코인', '주간 코인 충전']);
  assert.deepEqual((await gateway.getCreditHistory!()).map(row => [row.label, row.amount]),
    [['영업 보상 회수', -0.035714], ['재가입 복구', 0.035714]]);
});

test('PC 홈은 진행 중인 토론의 여러 페이지를 합쳐 집계하고 잘못된 반복 커서를 거부한다', async () => {
  const { getOpenDebateOverview } = await import('../src/services/public-api.ts');
  let loop = false;
  globalThis.fetch = async input => {
    const { searchParams } = new URL(String(input));
    assert.equal(searchParams.get('status'), 'OPEN');
    const last = searchParams.get('cursor') === cursor;
    return Response.json({ data: { debates: [{ id: last ? '1' : '2', title: '질문', categoryId: '1', kind: 'QUICK', status: 'OPEN',
      participantCount: 5, opinionCount: 2, viewCount: 2, createdAt, startedAt: createdAt, endsAt: null, closedAt: null, canceledAt: null }] },
      meta: { nextCursor: last && !loop ? null : cursor } });
  };
  const summary = await getOpenDebateOverview();
  assert.deepEqual(summary.items.map(row => row.id), ['2', '1']);
  assert.equal(summary.limited, false);
  loop = true;
  await assert.rejects(getOpenDebateOverview(), { code: 'INVALID_RESPONSE' });
});

test('다시 열어도 서버에 저장한 본인 초안을 읽고, 목록에 본문을 보관하지 않는다', async () => {
  globalThis.fetch = async input => {
    const { pathname, searchParams } = new URL(String(input));
    assert.equal(pathname, '/v1/me/drafts');
    const last = searchParams.has('cursor');
    return Response.json({ data: { drafts: [{ id: last ? '21' : '22', title: '이어 쓰기', category: '기술', createdAt }] },
      meta: { nextCursor: last ? null : cursor } });
  };
  const restored = createHttpGateway();
  assert.deepEqual(restored.getSavedDrafts!(), []);
  const summaries = await restored.listSavedDrafts!();
  assert.deepEqual(summaries.map(row => row.id), ['22', '21']);
  assert.deepEqual(restored.getSavedDrafts!(), []);
  clearBasicAuth();
  await assert.rejects(restored.listSavedDrafts!(), { code: 'AUTH_REQUIRED' });
});

test('의견 원문은 태그를 실행하지 않고 허용된 서식과 줄바꿈을 정리하며 문자 참조는 한 번만 푼다', async () => {
  const { opinionText } = await import('../src/services/api-values.ts');
  assert.equal(opinionText('<p><b>1 &lt; 2</b> &amp; 5 &gt; 4</p><p>문단<br>줄</p>'), '1 < 2 & 5 > 4\n문단\n줄');
  assert.equal(opinionText('&amp;lt; &lt;b&gt;본문&lt;/b&gt;'), '&lt; <b>본문</b>');
  globalThis.fetch = async () => Response.json({ data: { posts: [{ ...post('1'), content: '중간 &amp; 끝' }] } });
  assert.equal((await gateway.listMyPosts!())[0].content, '중간 & 끝');
});

test('답글 알림에서 원글과 토론 주소를 확인하고 두 번째 페이지의 원글까지 읽는다', async () => {
  const { getPostsForFocus, replyDestination } = await import('../src/services/public-debate-api.ts');
  const row = { ...post('11'), anonymousNo: 2, downvoteCount: 0, persuasionCount: 0, updatedAt: createdAt, rootId: null };
  globalThis.fetch = async input => {
    const { pathname, searchParams } = new URL(String(input));
    if (pathname === '/v1/posts/11/thread') return Response.json({
      data: { replies: [{ ...row, postId: '15', parentId: '11' }] }, meta: { nextCursor: null } });
    const last = searchParams.has('cursor');
    return Response.json({ data: { posts: [last ? row : { ...row, postId: '12' }] }, meta: { nextCursor: last ? null : cursor } });
  };
  assert.deepEqual(await replyDestination('11'), { id: '1', open: '11' });
  assert.deepEqual((await getPostsForFocus('1', {}, '11')).items.map(item => item.postId), ['12', '11']);
  globalThis.fetch = async () => Response.json({ data: { replies: [{ ...row, parentId: '99' }] } });
  await assert.rejects(replyDestination('11'), { code: 'INVALID_RESPONSE' });
});
