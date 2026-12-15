import { apiRequest, ApiError } from './api-client.ts';
import { count, invalidResponse, record, string } from './api-values.ts';

// Each code identifies bundled artwork; the API owns names, prices and ownership.
export type IconCode = 'bubble' | 'bulb' | 'stall';
export type ShopItem = { code: IconCode; name: string; price: number; owned: boolean };
export type Shop = { coinBalance: number; equippedCode: IconCode | null; items: ShopItem[] };

function iconCode(value: unknown): IconCode {
  if (value !== 'bubble' && value !== 'bulb' && value !== 'stall') invalidResponse();
  return value;
}

export function parseShop(value: unknown): Shop {
  const data = record(record(value).data);
  const equippedCode = data.equippedCode === null ? null : iconCode(data.equippedCode);
  if (!Array.isArray(data.items)) invalidResponse();
  const seen = new Set<IconCode>();
  const items = data.items.map((entry): ShopItem => {
    const item = record(entry);
    const code = iconCode(item.code);
    const name = string(item.name).trim();
    const price = count(item.price);
    if (seen.has(code) || !name || !price || typeof item.owned !== 'boolean') invalidResponse();
    seen.add(code);
    return { code, name, price, owned: item.owned };
  });
  if (equippedCode !== null && !items.some((item) => item.code === equippedCode && item.owned)) invalidResponse();
  return { coinBalance: count(data.coinBalance), equippedCode, items };
}

// Never strand the confirmation flow on a hanging connection. A timed-out purchase may
// already be committed, so the screen reloads ownership rather than spending again.
export async function requestShop(path: string, method: 'GET' | 'POST' | 'PUT' = 'GET', body?: unknown): Promise<Shop> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    return parseShop(await apiRequest<unknown>(path, { auth: 'required', method, body, signal: controller.signal }));
  } catch (error) {
    if (controller.signal.aborted) {
      throw new ApiError(0, 'SHOP_TIMEOUT', '응답이 늦어지고 있어요. 보유 아이콘과 잔액을 확인해 주세요.');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
