import type { GroupIdentity, GroupResultVisibility, Membership, RoomDebateKind } from './core';

export type ApiErrorBody = { error: { code: string; message: string; details?: unknown } };

// BE develop e72c8a4의 JoinedDebateSerializer 기준입니다. UI Discussion과 구분합니다.
export type JoinedDebateDto = {
  id: string;
  kind: RoomDebateKind;
  spaceId?: string;
  title: string;
  status: 'OPEN' | 'CLOSED';
  createdAt: string;
  categoryId: string;
  participantCount: number;
  opinionCount: number;
  viewCount: number;
  startedAt: string | null;
  endsAt: string | null;
  closedAt: string | null;
  canceledAt: string | null;
};
export type JoinedDebatesQuery = { status?: 'OPEN' | 'CLOSED'; cursor?: string };
export type JoinedDebatesResponse = { data: { debates: JoinedDebateDto[] }; meta: { nextCursor: string | null } };

// 공개 목록 #15도 같은 DebateListItem DTO를 사용합니다. 화면용 Discussion과는 다릅니다.
// todayParticipantCount·topOpinions: 홈·공개 목록이 함께 줄 때만 있다(옛 서버는 없음).
export type TopOpinionDto = { postId: string; content: string; upvoteCount: number };
export type PublicDebateDto = JoinedDebateDto & { kind: 'QUICK' | 'ENDLESS'; todayParticipantCount?: number; topOpinions?: { PRO: TopOpinionDto | null; CON: TopOpinionDto | null } };
export type PublicDebatesQuery = { query?: string; categoryId?: string; status?: 'OPEN' | 'CLOSED'; kind?: 'QUICK' | 'ENDLESS'; cursor?: string };
export type PublicDebatesResponse = { data: { debates: PublicDebateDto[] }; meta: { nextCursor: string | null } };
export type CategoryDto = { id: string; name: string; sortOrder: number };
export type CategoriesResponse = { data: { categories: CategoryDto[] } };

export type PublicHomeDto = { popularDebates: PublicDebateDto[]; recommendedDebates: PublicDebateDto[] };
// 화면에서 사용하는 공개 상세 정보만 정의합니다. 이미지/인증 정보는 후속 연동 범위입니다.
export type PublicDetailDto = {
  id: string; kind: RoomDebateKind; title: string; content: string; status: 'OPEN' | 'CLOSED';
  category: CategoryDto; createdAt: string; startedAt: string | null; endsAt: string | null;
  closedAt: string | null; canceledAt: string | null; participantCount: number;
  durationMinutes: number | null;
  myParticipation: Membership | null;
  spaceId?: string; identityMode?: GroupIdentity; resultVisibility?: GroupResultVisibility;
};
export type PublicPostDto = {
  postId: string; debateId: string; parentId: string | null; rootId: string | null;
  stanceAtWrite: 'PRO' | 'CON' | 'NEUTRAL'; status: 'VISIBLE' | 'FILTERED' | 'DELETED'; anonymousNo: number | null;
  authorDisplayName?: string; isAuthor?: boolean;
  content: string; createdAt: string; updatedAt: string;
  upvoteCount: number; downvoteCount: number; persuasionCount: number; replyCount: number;
  references: import('./core').OpinionReference[];
};
export type PublicPostQuery = { stance?: 'PRO' | 'CON' | 'NEUTRAL'; sort?: 'latest' | 'upvotes' | 'persuasion'; cursor?: string };
export type PublicPostPage = { items: PublicPostDto[]; nextCursor: string | null };
