import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { clearBasicAuth, commitBasicAuth, getAuthRevision, getBasicSession } from '../src/services/basic-auth.ts';
import { createHttpGateway } from '../src/services/http-gateway.ts';
import { ownsOpinion, toOpinion } from '../src/services/http-models.ts';
import { parseJoinedDebates, parsePublicDebates, toDiscussion } from '../src/services/public-api.ts';
import { getPublicIssues, getPublicPosts, getPublicSummary, getPublicThread, parsePublicDetail, parsePublicPosts } from '../src/services/public-debate-api.ts';
import { getServerTiming } from '../src/services/remaining-api.ts';
import { getSpaceReport, isGroupId, listSpaceDebates, publishGroupDraft } from '../src/services/spaces-api.ts';

const origin = 'https://groups.example.test';
const originalFetch = globalThis.fetch;
const previousOrigin = process.env.EXPO_PUBLIC_API_BASE_URL;
const now = '2026-12-15T20:00:00Z';
const group = { id: '1', title: '그룹 안건', categoryId: '2', spaceId: '3', kind: 'CUSTOM', status: 'OPEN', createdAt: now,
  startedAt: now, endsAt: null, closedAt: null, canceledAt: null, participantCount: 0, opinionCount: 0, viewCount: 0 };
const post = { postId: '5', debateId: '1', parentId: null, rootId: null, stanceAtWrite: 'PRO', status: 'VISIBLE', content: '의견',
  createdAt: now, updatedAt: now, upvoteCount: 0, downvoteCount: 0, persuasionCount: 0, replyCount: 0, anonymousNo: null,
  identityMode: 'REAL_NAME', authorDisplayName: '표시 이름', isAuthor: true };
const meta = { nextCursor: null };

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_BASE_URL = origin;
  commitBasicAuth({ origin, memberId: '4', authorization: 'Bearer local-test-token' }, getAuthRevision());
});
afterEach(() => {
  globalThis.fetch = originalFetch;
  clearBasicAuth();
  if (previousOrigin === undefined) delete process.env.EXPO_PUBLIC_API_BASE_URL;
  else process.env.EXPO_PUBLIC_API_BASE_URL = previousOrigin;
});

test('맞춤 그룹 토론을 참여 목록과 상세에 표시하되 공개 홈·검색 목록으로 섞지 않는다', () => {
  const page = { data: { debates: [group] }, meta };
  const personal = parseJoinedDebates(page);
  assert.equal(toDiscussion(personal.data.debates[0], []).kind, '맞춤토론');
  assert.equal(toDiscussion(personal.data.debates[0], []).spaceId, '3');
  assert.throws(() => parsePublicDebates(page), { code: 'INVALID_RESPONSE' });
  assert.throws(() => parsePublicDebates({ ...page, data: { debates: [{ ...group, kind: 'QUICK' }] } }), { code: 'INVALID_RESPONSE' });

  const debate = { ...group, content: '그룹 설명', category: { id: '2', name: '기술', sortOrder: 1 },
    identityMode: 'REAL_NAME', resultVisibility: 'MANAGERS_ONLY', durationMinutes: 80 };
  assert.equal(parsePublicDetail({ data: { debate, participantCount: 0, myParticipation: null } }).durationMinutes, 80);
  assert.throws(() => parsePublicDetail({ data: { debate: { ...debate, spaceId: null }, participantCount: 0, myParticipation: null } }), { code: 'INVALID_RESPONSE' });
});

test('실명 그룹 의견은 제공된 이름을 쓰고, 같은 이름이어도 자기 글 여부는 서버 표시만으로 구분한다', () => {
  const parse = (value: unknown) => parsePublicPosts({ data: { posts: [value] }, meta }, '1').items[0];
  const own = parse(post);
  const other = parse({ ...post, isAuthor: false });
  assert.equal(toOpinion(own, '4').authorName, '표시 이름');
  assert.equal(toOpinion(own, '4').authorId, '4');
  assert.equal(toOpinion(other, '4').authorId, undefined);
  assert.ok(!ownsOpinion(parse({ ...post, isAuthor: undefined })));
  const anonymous = parse({ ...post, identityMode: 'ANONYMOUS', anonymousNo: 7, isAuthor: undefined });
  assert.equal(toOpinion(anonymous).authorName, '익명 7');
  assert.throws(() => parse({ ...post, anonymousNo: 7 }), { code: 'INVALID_RESPONSE' });
});

test('토론 시간·의견·답글·요약·쟁점·참여 흐름 읽기에 회원 로그인 정보가 유지된다', async () => {
  const paths = new Set();
  const expected: Record<string, unknown> = {
    '/v1/debates/1/posts': { data: { posts: [post] }, meta },
    '/v1/posts/5/thread': { data: { replies: [{ ...post, postId: '6', parentId: '5', rootId: '5' }] }, meta },
    '/v1/debates/1/summary': { data: { summaries: [] } },
    '/v1/debates/1/issues': { data: { issues: [] } },
    '/v1/debates/1/timing': { debateId: '1', status: 'OPEN', serverTime: now, endsAt: null, remainingSeconds: null, isReadOnly: false },
    '/v1/debates/1/trend': { data: { points: [{ recordedAt: now, total: 1 }] } },
  };
  globalThis.fetch = async (url, req) => {
    const { pathname } = new URL(String(url));
    assert.ok(pathname in expected);
    assert.equal(new Headers(req?.headers).get('Authorization'), 'Bearer local-test-token');
    paths.add(pathname);
    return Response.json(expected[pathname]);
  };
  await Promise.all([getPublicPosts('1'), getPublicThread('1', '5'), getPublicSummary('1'), getPublicIssues('1'), getServerTiming('1'), createHttpGateway().getTrend!('1')]);
  assert.equal(paths.size, Object.keys(expected).length);
});

test('비회원 그룹 조회는 인증 헤더를 보내지 않으며 401 응답이 불필요하게 세션을 갱신하지 않는다', async () => {
  clearBasicAuth();
  const revision = getAuthRevision();
  globalThis.fetch = async (_url, req) => {
    assert.equal(new Headers(req?.headers).get('Authorization'), null);
    return Response.json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Sign in to continue.' } }, { status: 401 });
  };
  await assert.rejects(getPublicPosts('1'), { status: 401, code: 'AUTHENTICATION_REQUIRED' });
  assert.equal(getAuthRevision(), revision);
  assert.equal(getBasicSession(), null);
});

test('참여 현황은 현재 멤버와 참여 수만 집계하고, 닫힌 집계의 과거 참여 수와 섞지 않는다', async () => {
  const report = { debate: { id: '1', spaceId: '3', title: '그룹 안건' },
    participation: { activeMemberCount: 3, activeParticipantCount: 1, nonParticipantCount: 2, participationRate: 0.3333, totalParticipants: 8 } };
  globalThis.fetch = async (url, req) => {
    assert.equal(new URL(String(url)).pathname, '/v1/spaces/3/debates/1/report');
    assert.equal(new Headers(req?.headers).get('Authorization'), 'Bearer local-test-token');
    return Response.json({ data: report });
  };
  assert.deepEqual(await getSpaceReport('3', '1'), { title: '그룹 안건', members: 3, participants: 1, remaining: 2, percent: 33 });
  report.participation.nonParticipantCount = 1;
  await assert.rejects(getSpaceReport('3', '1'), { code: 'INVALID_RESPONSE' });
});

test('그룹 초안은 운영진용 목록에서만 읽고, 그룹 게시 시 이미 저장한 초안과 같은 게시 키를 재사용한다', async () => {
  assert.equal(isGroupId('9223372036854775808'), false);
  assert.equal(isGroupId(['3']), false);
  const seen: string[] = [];
  globalThis.fetch = async (url, req) => {
    const { pathname, search } = new URL(String(url));
    seen.push(pathname + search);
    if (pathname === '/v1/spaces/3/debates') return Response.json({ data: { debates: [{ ...group, status: 'DRAFT' }] } });
    assert.equal(req?.method, 'POST');
    assert.equal(new Headers(req?.headers).get('Idempotency-Key'), 'same-key');
    return Response.json({ data: { debateId: '1', status: 'OPEN', coinBalance: 10 } });
  };
  await assert.rejects(listSpaceDebates('3'), { code: 'INVALID_RESPONSE' });
  assert.equal((await listSpaceDebates('3', true))[0].status, 'DRAFT');
  await publishGroupDraft('1', 'same-key');
  await publishGroupDraft('1', 'same-key');
  assert.deepEqual(seen, ['/v1/spaces/3/debates', '/v1/spaces/3/debates?includeDrafts=true', '/v1/debates/1/publish', '/v1/debates/1/publish']);
});
