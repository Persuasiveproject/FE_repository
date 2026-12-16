import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { getAnnouncement, getAnnouncements } from '../src/services/announcements.ts';
import { clearBasicAuth, commitBasicAuth, getAuthRevision } from '../src/services/basic-auth.ts';

const originalFetch = globalThis.fetch;
const originalBase = process.env.EXPO_PUBLIC_API_BASE_URL;
const origin = 'https://api.example.test';
const item = { id: '9223372036854775807', title: '점검 안내', publishedAt: '2026-12-15T01:00:00Z' };
const body = '잠시 점검합니다.\n\n문의는 고객센터로 보내 주세요.';
const list = (announcements: unknown[], nextCursor: string | null = null) => ({ data: { announcements }, meta: { nextCursor } });

beforeEach(() => { process.env.EXPO_PUBLIC_API_BASE_URL = origin; });
afterEach(() => {
  globalThis.fetch = originalFetch;
  clearBasicAuth();
  if (originalBase === undefined) delete process.env.EXPO_PUBLIC_API_BASE_URL;
  else process.env.EXPO_PUBLIC_API_BASE_URL = originalBase;
});

test('로그인해도 공지 목록·상세는 인증 없이 공개 GET으로 읽고 ID와 줄바꿈을 보존한다', async () => {
  commitBasicAuth({ origin, memberId: '1', authorization: 'Bearer session' }, getAuthRevision());
  const cursor = 'opaque+/= &';
  globalThis.fetch = async (url, options) => {
    assert.equal(options?.method, 'GET');
    assert.equal(options?.credentials, 'omit');
    assert.equal(new Headers(options?.headers).has('Authorization'), false);
    if (String(url) === `${origin}/v1/announcements?cursor=${encodeURIComponent(cursor)}`) {
      return Response.json(list([item], 'next'));
    }
    assert.equal(String(url), `${origin}/v1/announcements/${item.id}`);
    return Response.json({ data: { announcement: { ...item, body } } });
  };
  assert.deepEqual(await getAnnouncements('api', cursor), { items: [item], nextCursor: 'next' });
  assert.deepEqual(await getAnnouncement('api', item.id), { ...item, body });
});

test('빈 목록·게시 종료·오류 때 예시 공지를 보여 주지 않는다', async () => {
  globalThis.fetch = async () => Response.json(list([]));
  assert.deepEqual(await getAnnouncements('api'), { items: [], nextCursor: null });
  globalThis.fetch = async () => Response.json({ error: { code: 'NOT_FOUND', message: '게시 종료' } }, { status: 404 });
  await assert.rejects(getAnnouncement('api', '2'), { status: 404, code: 'NOT_FOUND' });
  globalThis.fetch = async () => Response.error();
  await assert.rejects(getAnnouncements('api'));
  await assert.rejects(getAnnouncements('unknown'), { code: 'INVALID_DATA_SOURCE' });
});

test('잘못된 주소는 요청하지 않고 목록과 상세의 잘못된 응답은 거부한다', async () => {
  let called = false;
  globalThis.fetch = async () => { called = true; return Response.error(); };
  for (const key of ['0', '../me', '9223372036854775808']) {
    await assert.rejects(getAnnouncement('api', key), { code: 'INVALID_ID' });
  }
  assert.equal(called, false);
  for (const response of [
    {}, list([{ ...item, title: ' ' }]), list([{ ...item, publishedAt: 'bad' }]), list([{ ...item, id: 1 }]),
    list([], 'next'), list([item], 'cursor'),
  ]) {
    globalThis.fetch = async () => Response.json(response);
    await assert.rejects(getAnnouncements('api', 'cursor'), { code: 'INVALID_RESPONSE' });
  }
  for (const announcement of [{ ...item, body: ' ' }, { ...item, body, id: '1' }]) {
    globalThis.fetch = async () => Response.json({ data: { announcement } });
    await assert.rejects(getAnnouncement('api', item.id), { code: 'INVALID_RESPONSE' });
  }
});

test('데모 목록과 상세는 네트워크 없이 같은 공지를 보여 준다', async () => {
  globalThis.fetch = async () => { throw new Error('unexpected fetch'); };
  const { items, nextCursor } = await getAnnouncements('mock');
  assert.ok(items.length > 0);
  assert.equal(nextCursor, null);
  const { body: text, ...summary } = await getAnnouncement('mock', items[0].id);
  assert.ok(text.length > 0);
  assert.deepEqual(summary, items[0]);
  await assert.rejects(getAnnouncement('mock', '999'), { status: 404 });
});
