import { Platform } from 'react-native';
import { apiOrigin, ApiError, koreanMessage } from './api-client.ts';
import { count, id, invalidResponse, nullableTime, record, string, timestamp } from './api-values.ts';

// 기업 고객용 데이터 API(/v1/data). 회원 로그인과 별개로 API 키(X-Api-Key)로 접속한다.
// 키는 웹에서는 탭을 닫으면 지워지는 sessionStorage에만, 앱에서는 메모리에만 둔다.

export type OrderKind = 'SINGLE' | 'REQUEST' | 'SUBSCRIPTION';
export type OrderStatus = 'REQUESTED' | 'AWAITING_PAYMENT' | 'PAID' | 'DELIVERED' | 'CANCELED';
export type Plan = 'MONTHLY' | 'YEARLY';
export type ClientInfo = { name: string; subscribed: boolean; plan: 'NONE' | Plan; until: string | null };
export type CatalogDebate = { debateId: string; title: string; category: string; type: 'ENDLESS' | 'QUICK'; closedAt: string | null; participants: number; detailed: boolean };
export type Catalog = { debates: CatalogDebate[]; page: number; hasNext: boolean };
export type DataOrder = { id: string; kind: OrderKind; status: OrderStatus; debateId: string | null; debateTitle: string | null; plan: Plan | null; topic: string | null; priceKrw: number | null; createdAt: string; paidAt: string | null; deliveredAt: string | null; reportReady: boolean };
export type FileOutput = 'md' | 'json';

const STORE = 'yeongeopjung.dataApiKey';
let memoryKey: string | null = null;

function webStore(): Storage | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try { return window.sessionStorage; } catch { return null; }
}
export function savedKey(): string | null {
  return memoryKey ?? webStore()?.getItem(STORE) ?? null;
}
export function rememberKey(key: string | null) {
  memoryKey = key;
  const store = webStore();
  if (!store) return;
  if (key) store.setItem(STORE, key); else store.removeItem(STORE);
}

async function call(path: string, init: { method?: 'GET' | 'POST'; body?: unknown; key?: string } = {}): Promise<Response> {
  const key = init.key ?? savedKey();
  if (!key) throw new ApiError(401, 'UNAUTHORIZED', 'API 키를 입력해 주세요.');
  let response: Response;
  try {
    response = await fetch(apiOrigin() + '/v1/data/' + path, {
      method: init.method ?? 'GET',
      headers: { 'X-Api-Key': key, Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', '서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.');
  }
  if (!response.ok) {
    let code = 'HTTP_' + response.status, message = '요청을 처리하지 못했어요.', details: unknown;
    try {
      const body = record(await response.json());
      const error = record(body.error);
      code = string(error.code); message = string(error.message); details = error.details;
    } catch { /* 형식이 다른 오류 응답은 기본 문구로 보여 준다. */ }
    throw new ApiError(response.status, code, koreanMessage(code, message, details), details);
  }
  return response;
}
async function json(path: string, init?: Parameters<typeof call>[1]): Promise<Record<string, unknown>> {
  return record(record(await (await call(path, init)).json()).data);
}

const PLANS = ['MONTHLY', 'YEARLY'] as const;
const KINDS = ['SINGLE', 'REQUEST', 'SUBSCRIPTION'] as const;
const STATUSES = ['REQUESTED', 'AWAITING_PAYMENT', 'PAID', 'DELIVERED', 'CANCELED'] as const;
function oneOf<T extends string>(value: unknown, list: readonly T[]): T {
  if (typeof value !== 'string' || !list.includes(value as T)) invalidResponse();
  return value as T;
}
const nullableId = (value: unknown) => value === null ? null : id(value);
const nullableText = (value: unknown) => value === null ? null : string(value);

export async function signIn(key: string): Promise<ClientInfo> {
  const info = await getMe(key.trim());
  rememberKey(key.trim());
  return info;
}
export function signOut() { rememberKey(null); }

export async function getMe(key?: string): Promise<ClientInfo> {
  const data = await json('me', { key });
  const sub = record(data.subscription);
  if (typeof sub.active !== 'boolean') invalidResponse();
  return { name: string(data.name), subscribed: sub.active, plan: sub.plan === 'NONE' ? 'NONE' : oneOf(sub.plan, PLANS), until: nullableTime(sub.until) };
}

export async function getCatalog(page = 1, category?: string): Promise<Catalog> {
  const query = new URLSearchParams({ page: String(page) });
  if (category) query.set('category', category);
  const data = await json('catalog?' + query.toString());
  if (!Array.isArray(data.debates) || typeof data.hasNext !== 'boolean') invalidResponse();
  return {
    page: count(data.page), hasNext: data.hasNext,
    debates: data.debates.map((entry) => {
      const d = record(entry);
      if (typeof d.detailedStatistics !== 'boolean') invalidResponse();
      return { debateId: id(d.debateId), title: string(d.title), category: string(d.category), type: oneOf(d.type, ['ENDLESS', 'QUICK'] as const),
        closedAt: nullableTime(d.closedAt), participants: count(d.participants), detailed: d.detailedStatistics };
    }),
  };
}

function parseOrder(value: unknown): DataOrder {
  const o = record(value);
  if (typeof o.reportReady !== 'boolean') invalidResponse();
  return { id: id(o.id), kind: oneOf(o.kind, KINDS), status: oneOf(o.status, STATUSES), debateId: nullableId(o.debateId),
    debateTitle: nullableText(o.debateTitle ?? null), plan: o.plan === null ? null : oneOf(o.plan, PLANS), topic: nullableText(o.topic),
    priceKrw: o.priceKrw === null ? null : count(o.priceKrw), createdAt: timestamp(o.createdAt), paidAt: nullableTime(o.paidAt),
    deliveredAt: nullableTime(o.deliveredAt), reportReady: o.reportReady };
}
export async function listOrders(): Promise<DataOrder[]> {
  const data = await json('orders');
  if (!Array.isArray(data.orders)) invalidResponse();
  return data.orders.map(parseOrder);
}
export async function placeOrder(body: { kind: 'SINGLE'; debateId: string } | { kind: 'REQUEST'; topic: string; note: string } | { kind: 'SUBSCRIPTION'; plan: Plan }): Promise<DataOrder> {
  return parseOrder(await json('orders', { method: 'POST', body }));
}

// 받은 파일: 웹은 바로 내려받기, 앱은 공유 시트로 넘긴다(화면 쪽에서 처리).
export type DataFile = { name: string; text: string; mime: string };
async function file(path: string, name: string, output: FileOutput | 'jsonl'): Promise<DataFile> {
  const response = await call(path);
  const text = await response.text();
  if (output === 'json') {
    const data = record(JSON.parse(text)).data;
    return { name: name + '.json', text: JSON.stringify(data, null, 2), mime: 'application/json' };
  }
  return output === 'md'
    ? { name: name + '.md', text, mime: 'text/markdown' }
    : { name: name + '.jsonl', text, mime: 'application/x-ndjson' };
}
export function orderReport(order: DataOrder, output: FileOutput) {
  return file(`orders/${order.id}/report?output=${output}`, `영업중-리포트-주문${order.id}`, output);
}
export function subscriptionReport(debateId: string, output: FileOutput) {
  return file(`reports/${debateId}?output=${output}`, `영업중-리포트-토론${debateId}`, output);
}
export function dataset(from: string, to: string, category?: string) {
  const query = new URLSearchParams();
  if (from) query.set('from', from);
  if (to) query.set('to', to);
  if (category) query.set('category', category);
  return file('dataset?' + query.toString(), `영업중-데이터셋-${from || '처음'}-${to || '오늘'}`, 'jsonl');
}

export type Digest = { id: string; periodStart: string; periodEnd: string; category: string | null; debates: number; participants: number;
  persuasions: number; averageChangeRate: number | null; summary?: string };
function parseDigest(value: unknown): Digest {
  const d = record(value);
  const rate = d.averageChangeRate;
  if (rate !== null && (typeof rate !== 'number' || rate < 0 || rate > 1)) invalidResponse();
  return { id: id(d.id), periodStart: string(d.periodStart), periodEnd: string(d.periodEnd), category: nullableText(d.category),
    debates: count(d.debates), participants: count(d.participants), persuasions: count(d.persuasions),
    averageChangeRate: rate as number | null, summary: d.summary === undefined ? undefined : string(d.summary) };
}
export async function listDigests(): Promise<Digest[]> {
  const data = await json('digests');
  if (!Array.isArray(data.digests)) invalidResponse();
  return data.digests.map(parseDigest);
}
export async function getDigest(digestId: string): Promise<Digest> {
  return parseDigest(await json(`digests/${digestId}`));
}
