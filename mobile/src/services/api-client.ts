import type { ApiErrorBody } from '../types/api';
import { clearBasicAuth, getAuthRevision, getBasicSession, makeBasicHeader, type BasicCredentials } from './basic-auth.ts';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type Options = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  idempotencyKey?: string;
} & ({ auth: 'login'; credentials: BasicCredentials } | { auth: 'public' | 'optional' | 'required'; credentials?: never });

// 서버가 영어 문구를 보내는 오류는 앱에서 한국어로 바꿔 보여 줍니다. 서버가 한국어로 보낸 문구는 그대로 둡니다.
const KO_MESSAGES: Record<string, string> = {
  IDENTITY_VERIFICATION_REQUIRED: '본인 확인을 마친 회원만 참여하고 글을 쓸 수 있어요.',
  NOT_PARTICIPANT: '토론에 참여한 뒤에 할 수 있어요.',
  ALREADY_PARTICIPATING: '이미 참여한 토론이에요.',
  OWN_POST_REACTION: '내 글에는 반응할 수 없어요.',
  POST_RATE_LIMITED: '글을 너무 자주 올렸어요. 1분 뒤에 다시 올려 주세요.',
  ALREADY_REPORTED: '이미 신고한 글이에요.',
  REPORT_INVALID: '신고 사유를 확인해 주세요.',
  REPORT_TARGET_NOT_FOUND: '신고할 글을 찾을 수 없어요.',
  NOT_POST_AUTHOR: '내가 쓴 글만 바꿀 수 있어요.',
  POST_NOT_FOUND: '글을 찾을 수 없어요.',
  DEBATE_NOT_FOUND: '토론을 찾을 수 없어요.',
  INSUFFICIENT_COINS: '코인이 부족해요.',
  REFERENCE_LIMIT_EXCEEDED: '근거 링크는 3개까지 넣을 수 있어요.',
  TITLE_INVALID: '제목을 확인해 주세요.',
  REASON_INVALID: '사유는 1~255자로 적어 주세요.',
  INTEREST_LIMIT_EXCEEDED: '관심 주제는 5개까지 고를 수 있어요.',
  RESULT_NOT_READY: '아직 결과를 볼 수 없어요.',
  ACCOUNT_UNAVAILABLE: '사용할 수 없는 계정이에요.',
  SPACE_NOT_FOUND: '이 그룹에 들어갈 수 없어요.',
  SPACE_MANAGER_REQUIRED: '그룹 운영진만 볼 수 있어요.',
  SPACE_OWNER_REQUIRED: '그룹을 만든 사람만 할 수 있어요.',
  SPACE_ARCHIVED: '보관된 그룹에는 새로운 토론이나 초대를 만들 수 없어요.',
  SPACE_MEMBER_REMOVED: '이 그룹에서는 초대 코드로 다시 가입할 수 없어요.',
  ALREADY_SPACE_MEMBER: '이미 가입한 그룹이에요. 내 그룹 목록을 확인해 주세요.',
  INVITE_NOT_FOUND: '초대 코드를 찾을 수 없어요.',
  INVITE_INACTIVE: '유효 기간이 지났거나 사용할 수 없는 초대 코드예요.',
  AUTHENTICATION_REQUIRED: '로그인이 필요한 토론이에요.',
  OAUTH_AUTHENTICATION_FAILED: '카카오 로그인을 확인하지 못했어요. 다시 시도해 주세요.',
  FORBIDDEN: '이 작업을 할 수 없는 계정이에요.',
  CURSOR_INVALID: '목록을 다시 불러와 주세요.',
  URL_INVALID: '열 수 있는 링크 주소를 넣어 주세요.',
  REFERENCE_HAS_REPORTS: '신고가 접수된 링크는 삭제할 수 없어요.',
  REFERENCE_NOT_FOUND: '링크를 찾을 수 없어요.',
  REFERENCE_UNSAFE: '안전하지 않은 링크로 확인됐어요.',
  REFERENCE_CHECK_PENDING: '아직 안전한 링크인지 확인 중이에요.',
};
export function koreanMessage(code: string, message: string, details?: unknown): string {
  if (/[가-힣]/.test(message)) return message;
  if (code === 'POST_RATE_LIMITED' && (details as { reason?: string } | undefined)?.reason === 'DUPLICATE') return '같은 내용을 방금 올렸어요. 10분 뒤에 다시 올릴 수 있어요.';
  return KO_MESSAGES[code] ?? message;
}

function isErrorBody(value: unknown): value is ApiErrorBody {
  if (!value || typeof value !== 'object' || !('error' in value)) return false;
  const error = value.error;
  return !!error && typeof error === 'object' && 'code' in error && typeof error.code === 'string' &&
    'message' in error && typeof error.message === 'string';
}

export function apiOrigin(): string {
  const base = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
  if (!base) throw new ApiError(0, 'API_NOT_CONFIGURED', 'API 서버 주소가 설정되지 않았습니다.');
  try {
    const url = new URL(base);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error();
    return url.origin;
  } catch { throw new ApiError(0, 'INVALID_API_URL', '서버 주소에는 origin만 입력해 주세요.'); }
}
// 인증: 시연 계정은 Basic, 휴대폰·카카오 로그인은 Bearer 토큰(세션의 authorization 값)을 보냅니다.
export async function apiRequest<T>(path: string, options: Options): Promise<T> {
  const snapshot = getAuthRevision();
  const session = getBasicSession();
  if (options.auth === 'required' && !session) throw new ApiError(401, 'AUTH_REQUIRED', '로그인이 필요합니다.');
  const baseUrl = apiOrigin();
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('://') || path.includes('\\') || path.includes('#')) {
    throw new ApiError(0, 'INVALID_API_URL', 'API 주소 설정을 확인해 주세요.');
  }
  if (session && options.auth !== 'public' && options.auth !== 'login' && session.origin !== baseUrl) throw new ApiError(0, 'AUTH_SERVER_CHANGED', '서버 주소가 변경되었습니다. 다시 로그인해 주세요.');
  const authorization = options.auth === 'login' ? makeBasicHeader(options.credentials) : options.auth === 'public' ? undefined : session?.authorization;
  if (options.auth === 'login' && (path !== '/v1/me' || (options.method ?? 'GET') !== 'GET')) throw new ApiError(0, 'INVALID_LOGIN_REQUEST', '로그인 요청 경로가 올바르지 않습니다.');
  if (authorization && !baseUrl.startsWith('https://') && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(baseUrl)) throw new ApiError(0, 'HTTPS_REQUIRED', '로그인 정보는 HTTPS 서버에만 보낼 수 있습니다.');
  let response: Response;
  try {
    response = await fetch(`${baseUrl.replace(/\/$/, '')}${path}`, {
      method: options.method ?? 'GET', signal: options.signal, credentials: 'omit', redirect: 'error',
      headers: { Accept: 'application/json', ...(authorization ? { Authorization: authorization } : {}),
        ...(options.idempotencyKey ? { 'Idempotency-Key': options.idempotencyKey } : {}),
        ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch (error) {
    if (options.signal?.aborted || (error instanceof Error && error.name === 'AbortError')) throw error;
    throw new ApiError(0, 'NETWORK_ERROR', '서버에 연결할 수 없습니다. 연결 상태를 확인해 주세요.');
  }
  if (options.auth !== 'public' && getAuthRevision() !== snapshot) throw new ApiError(0, 'SESSION_CHANGED', '로그인 계정이 바뀌었습니다. 화면을 다시 열어 주세요.');
  const text = await response.text();
  if (options.auth !== 'public' && getAuthRevision() !== snapshot) throw new ApiError(0, 'SESSION_CHANGED', '로그인 계정이 바뀌었습니다. 화면을 다시 열어 주세요.');
  if (response.status === 401 && authorization && options.auth !== 'login') clearBasicAuth(snapshot);
  let payload: unknown;
  try { payload = text ? JSON.parse(text) : undefined; }
  catch {
    throw new ApiError(response.status, 'INVALID_RESPONSE', '서버 응답 형식이 올바르지 않습니다.');
  }
  if (!response.ok) {
    if (isErrorBody(payload)) throw new ApiError(response.status, payload.error.code, koreanMessage(payload.error.code, payload.error.message, payload.error.details), payload.error.details);
    throw new ApiError(response.status, 'REQUEST_FAILED', '요청을 처리하지 못했습니다.');
  }
  return payload as T;
}
