import type { IconCode, Shop } from './shop';
import type { AuthResult, AuthTerm, ChangeStanceInput, CoachResult, CompleteSignupInput, PhoneCodeResult, CreateDebateInput, CreateOpinionInput, Debate, IssueMap, DebateResults, JoinedDebateCard, Membership, Opinion, Profile, SavedDraft, SignUpInput, Stance, Summary, Wallet, Badge, CreditEntry, OpinionReference, Demographic, MyPost, SimilarDebate, TrendPoint } from '../types/core';
import type { BasicCredentials } from './basic-auth';

// 화면용 계약입니다. mock/http 구현은 gateway.ts 한 곳에서 선택합니다.
export interface AppGateway {
  getSession(): Promise<Profile | null>;
  signInDemo(): Promise<Profile>;
  signInBasic?(credentials: BasicCredentials): Promise<Profile>;
  signUpDemo(input: SignUpInput): Promise<Profile>;
  signOut(): Promise<void>;
  requestPhoneCode?(phoneNumber: string): Promise<PhoneCodeResult>;
  verifyPhoneCode?(phoneNumber: string, code: string): Promise<AuthResult>;
  signInKakao?(code: string, redirectUri: string): Promise<AuthResult>;
  getTerms?(): Promise<AuthTerm[]>;
  completeSignup?(input: CompleteSignupInput): Promise<Profile>;
  updateProfile(input: Pick<Profile, 'nickname' | 'interests'>): Promise<Profile>;
  listDebates(): Promise<Debate[]>;
  getDebate(id: string): Promise<Debate>;
  listJoined(status: 'OPEN' | 'CLOSED'): Promise<JoinedDebateCard[]>;
  createDebate(input: CreateDebateInput, requestId: string): Promise<Debate>;
  saveDraft?(input: CreateDebateInput, requestId: string, draftId?: string): Promise<SavedDraft>;
  getDraft?(draftId: string): Promise<SavedDraft>;
  getSavedDrafts?(): SavedDraft[];
  listSavedDrafts?(): Promise<{ id: string; title: string; category: string; createdAt: string }[]>;
  publishDraft?(draftId: string, input: CreateDebateInput): Promise<Debate>;
  joinDebate(id: string, stance: Stance): Promise<Membership>;
  listOpinions(debateId: string, parentId?: string): Promise<Opinion[]>;
  getOpinion(debateId: string, opinionId: string): Promise<Opinion>;
  postOpinion(input: CreateOpinionInput, requestId: string): Promise<Opinion>;
  voteOpinion(debateId: string, opinionId: string, vote: 'UP' | 'DOWN'): Promise<Opinion>;
  changeStance(input: ChangeStanceInput): Promise<Membership>;
  getResults(id: string): Promise<DebateResults>;
  getSummary(id: string): Promise<Summary>;
  getIssues?(id: string): Promise<IssueMap>;
  coachOpinion?(input: CreateOpinionInput): Promise<CoachResult>;
  getWallet(): Promise<Wallet>;
  getShop(): Promise<Shop>;
  purchaseIcon(itemCode: IconCode, expectedPrice: number): Promise<Shop>;
  equipIcon(itemCode: IconCode | null): Promise<Shop>;
  reportOpinion?(opinionId: string, reason: string): Promise<void>;
  getCreditHistory?(): Promise<CreditEntry[]>;
  deletePost?(postId: string): Promise<void>;
  listMyPosts?(): Promise<MyPost[]>;
  challengeReference?(referenceId: string, reason: string): Promise<void>;
  saveReference?(postId: string, url: string, referenceId?: string): Promise<OpinionReference>;
  deleteReference?(referenceId: string): Promise<void>;
  setBookmark?(postId: string, on: boolean): Promise<void>;
  listBookmarks?(): Promise<MyPost[]>;
  markNotificationRead?(notificationId: string): Promise<void>;
  markAllNotificationsRead?(): Promise<void>;
  listBadges?(): Promise<Badge[]>;
  getTrend?(debateId: string): Promise<TrendPoint[]>;
  findSimilarDebates?(title: string): Promise<SimilarDebate[]>;
  getDemographic?(): Promise<Demographic>;
  saveDemographic?(input: Demographic): Promise<Demographic>;
  /** 결과 통계 동의 철회(DELETE /v1/me/demographic/consent). */
  withdrawStatisticsConsent?(): Promise<void>;
  /** 회원 탈퇴(DELETE /v1/me). 성공하면 이 기기에서도 로그아웃한다. */
  deleteAccount?(): Promise<void>;
}
export class DomainError extends Error {
  readonly code: string;
  constructor(code: string, message: string) { super(message); this.name = 'DomainError'; this.code = code; }
}
