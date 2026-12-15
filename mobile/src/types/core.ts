import type { Discussion } from './discussion';

// 화면에서 사용하는 모델입니다. 아직 미확정인 API DTO로 간주하지 않습니다.
export type Stance = 'PRO' | 'CON' | 'NEUTRAL';
export type DebateKind = 'QUICK' | 'ENDLESS';
export type RoomDebateKind = DebateKind | 'CUSTOM';
export type GroupIdentity = 'ANONYMOUS' | 'REAL_NAME';
export type GroupResultVisibility = 'ALL_MEMBERS' | 'MANAGERS_ONLY';
export type Profile = { id: string; nickname: string; interests: string[]; coins: number | null; credit: number | string; badge: string };
export type Membership = { initialStance: Stance; currentStance: Stance; version: number; anonymousNo?: number; participantId?: string };
export type Debate = Discussion & {
  id: string;
  status: 'OPEN' | 'CLOSED';
  type: RoomDebateKind;
  identityMode?: GroupIdentity;
  creatorId?: string;
  endsAt: string | null;
  createdAt: string;
  membership: Membership | null;
};
export type Opinion = {
  id: string;
  debateId: string;
  authorId?: string;
  anonymousNo?: number;
  authorName: string;
  namedAuthor?: boolean;
  stance: Stance;
  content: string;
  parentId: string | null;
  createdAt: string;
  upvotes: number;
  downvotes: number;
  myVote?: 'UP' | 'DOWN' | null;
  replyCount: number;
};
export type CreateDebateInput = { category: string; kind: DebateKind; durationMinutes: number; title: string; content: string };
// 공개 API에는 실제 작성자 ID와 내 투표 상태가 없습니다. 카드 표시용 계약을 따로 둡니다.
export type OpinionCardData = Pick<Opinion, 'id' | 'authorName' | 'namedAuthor' | 'stance' | 'content' | 'createdAt' | 'upvotes' | 'downvotes' | 'replyCount'> & { myVote?: Opinion['myVote']; hidden?: 'FILTERED' | 'DELETED'; references?: OpinionReference[] };
// 내 글 목록(MY-100). 토론 제목은 응답에 없어 토론 ID로 이동만 한다.
export type MyPost = { id: string; debateId: string; parentId: string | null; stance: Stance; content: string; createdAt: string; upvotes: number; replyCount: number; hidden: boolean; anonymousNo: number | null };
export type CreateOpinionInput = { debateId: string; parentId?: string; content: string; references?: string[] };
// 근거 링크(#67). url은 안전 확인(SAFE)을 마친 링크에만 온다.
export type OpinionReference = { id: string; status: 'PENDING' | 'SAFE' | 'UNSAFE'; url: string | null };
export type ChangeStanceInput = { debateId: string; stance: Stance; opinionId?: string; version: number };
// 가입·로그인(AU-100·110): 카카오 또는 휴대폰 번호 중 하나로 가입한다.
export type AuthTerm = { id: string; type: 'SERVICE' | 'PRIVACY' | 'MARKETING' | string; version: string; isRequired: boolean; content: string };
export type PhoneCodeResult = { expiresInSeconds: number; resendAfterSeconds: number; devCode: string | null };
export type AuthResult = { status: 'LOGGED_IN'; profile: Profile } | { status: 'SIGNUP_REQUIRED'; signupToken: string; method: 'PHONE' | 'KAKAO' };
export type CompleteSignupInput = { signupToken: string; nickname: string; agreedTermIds: string[]; interests: string[] };
export type SignUpInput = { nickname: string; interests: string[]; termsAccepted: boolean; privacyAccepted: boolean };
export type Transition = { from: Stance; to: Stance; count: number };
export type DebateResults = {
  debateId: string;
  total: number;
  opinionCount: number;
  replyCount: number;
  final: Record<Stance, number>;
  changed: number | null;
  kept: number | null;
  transitions: Transition[];
  computedAt: string;
  demographics: ResultDemographics | null;
};
export type Distribution = { label: string; count: number; percentage: number }[];
// 통계 공개에 동의한 참여자가 20명 이상일 때만 서버가 분포를 준다.
export type ResultDemographics = { gender: Distribution | null; age: Distribution | null; region: Distribution | null };
export type Badge = { id: string; name: string; iconUrl: string | null; acquiredAt: string; representative: boolean };
export type Demographic = { gender: 'M' | 'F' | 'OTHER' | null; birthYear: number | null; region: string | null; statisticsConsent: boolean };
export type TrendPoint = { at: string; joined: number };
export type SimilarDebate = { id: string; title: string; participants: number; status: 'OPEN' | 'CLOSED' };
// items: 줄마다 근거 의견이 따로 붙은 요약(BE PR #58 이후). 없으면 text를 줄 단위로 나눠 보여 준다.
// quotes: 서버가 근거 글의 입장과 앞부분을 같이 줄 때만 있다(없으면 화면이 목록에서 찾는다).
export type SourceQuote = { id: string; stance: Stance; excerpt: string };
export type SummaryItem = { text: string; opinionIds: string[]; quotes?: SourceQuote[] };
// 토론 중 쟁점 정리. awaiting은 한쪽만 이야기한 쟁점에서 아직 답하지 않은 쪽이다.
export type IssueSide = { text: string; opinionIds: string[]; quotes?: SourceQuote[] };
export type Issue = { title: string; pro: IssueSide | null; con: IssueSide | null; awaiting: 'PRO' | 'CON' | null };
export type IssueMap = { createdAt: string | null; issues: Issue[] };
// 올리기 전 작성 코치. UNAVAILABLE이면 화면은 그대로 올린다.
export type CoachReason = 'ATTACK' | 'MOCKING' | 'GENERALIZING' | 'HOSTILE';
export type CoachResult = { verdict: 'OK' | 'SUGGEST' | 'UNAVAILABLE'; reasons: CoachReason[]; suggestion: string | null };
export type Summary = { generatedAt: string | null; sections: { title: string; text: string; opinionIds: string[]; generatedAt?: string; items?: SummaryItem[] }[] };
export type SavedDraft = { id: string; categoryId: string; input: CreateDebateInput; createdAt: string };
export type Wallet = { balance: number; transactions: { id: string; label: string; amount: number; createdAt: string }[] };
export type JoinedDebateCard = Discussion & { id: string; membership?: Membership | null };
export function creditLabel(value: Profile['credit'] | undefined): string { return typeof value === 'number' ? value.toFixed(1) : value ?? '확인 전'; }

// 크레딧 변동 내역(MY-110-003). amount는 소수 문자열, reason은 서버 코드.
export type CreditEntry = { id: string; label: string; amount: number; createdAt: string };
