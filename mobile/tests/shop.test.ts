import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { clearBasicAuth } from '../src/services/basic-auth.ts';
import { createHttpGateway } from '../src/services/http-gateway.ts';
import { createMockGateway } from '../src/services/mock-gateway.ts';
import { parseShop } from '../src/services/shop.ts';

const originalFetch = globalThis.fetch;
const originalBase = process.env.EXPO_PUBLIC_API_BASE_URL;
afterEach(() => {
  clearBasicAuth();
  globalThis.fetch = originalFetch;
  if (originalBase === undefined) delete process.env.EXPO_PUBLIC_API_BASE_URL;
  else process.env.EXPO_PUBLIC_API_BASE_URL = originalBase;
});

const bubble = { code: 'bubble', name: '수다쟁이', price: 2, owned: false };
const initial = { coinBalance: 10, equippedCode: null, items: [bubble] };
const purchased = { coinBalance: 8, equippedCode: 'bubble', items: [{ ...bubble, owned: true }] };
const user = { id: '42', status: 'ACTIVE', nickname: '마이', interests: [], credit: '30.000000', badges: [] };

test('상점: 실제 모드는 인증·서버 응답으로만 구매하고 기본 아이콘을 복원한다', async () => {
  const api = createHttpGateway();
  const origin = 'https://api.example.test';
  process.env.EXPO_PUBLIC_API_BASE_URL = origin;
  await assert.rejects(api.getShop(), { code: 'AUTH_REQUIRED' });
  await assert.rejects(api.purchaseIcon('bubble', 2), { code: 'AUTH_REQUIRED' });
  const calls: unknown[] = [];
  globalThis.fetch = async (input, init) => {
    const path = String(input).slice(origin.length);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    if (path === '/v1/me') return Response.json({ data: user });
    calls.push([path, init?.method, body, new Headers(init?.headers).has('Authorization')]);
    if (path === '/v1/shop') return Response.json({ data: initial });
    if (path === '/v1/shop/purchases') return Response.json({ data: purchased }, { status: 201 });
    if (path === '/v1/shop/equipped') return Response.json({ data: { ...purchased, equippedCode: null } });
    if (path === '/v1/me/wallet') return Response.json({ data: { coinBalance: 8 } });
    if (path === '/v1/me/coin-transactions') return Response.json({ data: { transactions: [
      { id: '5', amount: -2, type: 'SHOP_PURCHASE', createdAt: '2026-12-15T01:00:00Z' },
    ] } });
    return new Response(null, { status: 404 });
  };
  await api.signInBasic!({ memberId: '42', password: 'unit-only' });
  assert.deepEqual(await api.getShop(), initial);
  assert.deepEqual(await api.purchaseIcon('bubble', 2), purchased);
  assert.equal((await api.equipIcon(null)).equippedCode, null);
  assert.deepEqual(calls, [
    ['/v1/shop', 'GET', null, true],
    ['/v1/shop/purchases', 'POST', { itemCode: 'bubble', expectedPrice: 2 }, true],
    ['/v1/shop/equipped', 'PUT', { itemCode: null }, true],
  ]);
  const wallet = await api.getWallet();
  assert.equal(wallet.balance, 8);
  assert.equal(wallet.transactions[0].label, '상점 · 프로필 아이콘 구매');
});

test('상점: 오염된 가격·보유 상태·선택값을 그대로 보여 주지 않는다', () => {
  for (const bad of [
    { ...initial, coinBalance: -1 }, { ...initial, equippedCode: 'bubble' },
    { ...initial, items: [bubble, bubble] }, { ...initial, items: [{ ...bubble, code: 'unknown' }] },
    { ...initial, items: [{ ...bubble, price: 0 }] }, { ...initial, items: [{ ...bubble, price: 0.5 }] },
    { ...initial, items: [{ ...bubble, owned: 1 }] },
  ]) assert.throws(() => parseShop({ data: bad }), { code: 'INVALID_RESPONSE' });
});

test('상점: 구매 실패와 세션 변경을 성공으로 처리하지 않는다', async () => {
  process.env.EXPO_PUBLIC_API_BASE_URL = 'https://api.example.test';
  const api = createHttpGateway();
  globalThis.fetch = async () => Response.json({ data: user });
  await api.signInBasic!({ memberId: '42', password: 'unit-only' });
  globalThis.fetch = async () => Response.json({ error: { code: 'INSUFFICIENT_COINS', message: 'No coins' } }, { status: 409 });
  await assert.rejects(api.purchaseIcon('bubble', 2), { code: 'INSUFFICIENT_COINS', message: '코인이 부족해요.' });
  globalThis.fetch = async () => Response.json({ data: initial });
  await assert.rejects(api.purchaseIcon('bubble', 2), { code: 'INVALID_RESPONSE' });
  await assert.rejects(api.equipIcon('bubble'), { code: 'INVALID_RESPONSE' });
  globalThis.fetch = async () => { clearBasicAuth(); return Response.json({ data: purchased }); };
  await assert.rejects(api.purchaseIcon('bubble', 2), { code: 'SESSION_CHANGED' });
});

test('상점: 데모도 보유 여부·중복 요청·부족한 잔액·무료 변경을 구분한다', async () => {
  const gateway = createMockGateway();
  await assert.rejects(gateway.getShop(), { code: 'AUTH_REQUIRED' });
  await gateway.signInDemo();
  const shop = await gateway.getShop();
  assert.equal(shop.coinBalance, 10);
  shop.items[0].owned = true;
  await assert.rejects(gateway.equipIcon('bubble'), { code: 'ITEM_NOT_OWNED' });
  await assert.rejects(gateway.purchaseIcon('bubble', 1), { code: 'PRICE_CHANGED' });
  await Promise.all([gateway.purchaseIcon('bubble', 2), gateway.purchaseIcon('bubble', 2)]);
  assert.equal((await gateway.getShop()).coinBalance, 8);
  assert.equal((await gateway.purchaseIcon('bulb', 3)).equippedCode, 'bulb');
  assert.equal((await gateway.purchaseIcon('bubble', 2)).equippedCode, 'bulb');
  await assert.rejects(gateway.purchaseIcon('stall', 6), { code: 'INSUFFICIENT_COINS' });
  assert.equal((await gateway.equipIcon('bubble')).equippedCode, 'bubble');
  assert.equal((await gateway.equipIcon(null)).equippedCode, null);
  assert.deepEqual((await gateway.getWallet()).transactions.map((entry) => entry.amount), [-3, -2, 10]);
  assert.equal((await gateway.getSession())?.coins, 5);
  await gateway.signOut();
  await assert.rejects(gateway.purchaseIcon('bubble', 2), { code: 'AUTH_REQUIRED' });
});
