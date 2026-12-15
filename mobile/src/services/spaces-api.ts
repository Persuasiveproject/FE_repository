import { apiRequest, ApiError } from './api-client.ts';
import { count, groupIdentity, id, invalidResponse, nullableTime, record, resultVisibility, roomKind, string } from './api-values.ts';
import type { GroupIdentity, GroupResultVisibility, RoomDebateKind } from '../types/core';

type Role = 'OWNER' | 'MANAGER' | 'MEMBER';
export type Space = { id: string; name: string; description: string; role: Role; archived: boolean; identityMode: GroupIdentity; activeMemberCount: number };
export type SpaceDebate = { id: string; title: string; kind: RoomDebateKind; status: 'OPEN' | 'CLOSED' | 'DRAFT' };
export type GroupDraftInput = { kind: RoomDebateKind; title: string; content: string; categoryId: string; durationMinutes: number | null; identityMode: GroupIdentity; resultVisibility: GroupResultVisibility };
export type GroupDraft = GroupDraftInput & { id: string };
export type SpaceInvite = { id: string; code: string; expiresAt: string | null; maxUses: number | null; useCount: number; active: boolean };

export const canManageSpace = (space: Space) => space.role === 'OWNER' || space.role === 'MANAGER';
export const isGroupId = (value: unknown): value is string => typeof value === 'string' &&
  /^[1-9]\d{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n;
const envelope = (value: unknown) => record(record(value).data);
function spacePath(spaceId: string) {
  if (!isGroupId(spaceId)) throw new ApiError(0, 'INVALID_ID', '올바른 그룹 주소인지 확인해 주세요.');
  return `/v1/spaces/${spaceId}`;
}
function readItems<T>(items: unknown, parse: (value: unknown) => T): T[] {
  if (!Array.isArray(items)) invalidResponse();
  return items.map(parse);
}
function parseSpace(value: unknown, expectedId?: string): Space {
  const row = record(value);
  const key = id(row.spaceId);
  if ((expectedId !== undefined && expectedId !== key) || (row.status !== 'ACTIVE' && row.status !== 'ARCHIVED')) invalidResponse();
  if (row.myRole !== 'OWNER' && row.myRole !== 'MANAGER' && row.myRole !== 'MEMBER') invalidResponse();
  return { id: key, name: string(row.name), description: string(row.description), role: row.myRole,
    archived: row.status === 'ARCHIVED', identityMode: groupIdentity(row.defaultIdentityMode), activeMemberCount: count(row.activeMemberCount) };
}

export async function listSpaces() {
  return readItems(envelope(await apiRequest('/v1/spaces', { auth: 'required' })).spaces, parseSpaceItem);
}
const parseSpaceItem = (value: unknown) => parseSpace(value);
export async function getSpace(spaceId: string) {
  return parseSpace(envelope(await apiRequest(spacePath(spaceId), { auth: 'required' })), spaceId);
}
export async function createSpace(name: string, description: string) {
  return parseSpace(envelope(await apiRequest('/v1/spaces', { auth: 'required', method: 'POST', body: { name, description } })));
}
export async function joinSpace(code: string, displayName: string) {
  return parseSpace(envelope(await apiRequest('/v1/spaces/join', { auth: 'required', method: 'POST', body: { code, displayName } })).space);
}
export async function leaveSpace(spaceId: string) {
  await apiRequest(`${spacePath(spaceId)}/members/me`, { auth: 'required', method: 'PATCH', body: { status: 'LEFT' } });
}
export async function listSpaceDebates(spaceId: string, includeDrafts = false): Promise<SpaceDebate[]> {
  const path = `${spacePath(spaceId)}/debates${includeDrafts ? '?includeDrafts=true' : ''}`;
  return readItems(envelope(await apiRequest(path, { auth: 'required' })).debates, (value) => {
    const row = record(value);
    if (row.spaceId !== spaceId || (row.status !== 'OPEN' && row.status !== 'CLOSED' && !(includeDrafts && row.status === 'DRAFT'))) invalidResponse();
    return { id: id(row.id), title: string(row.title), kind: roomKind(row.kind), status: row.status };
  });
}
export async function getSpaceReport(spaceId: string, debateId: string) {
  const report = envelope(await apiRequest(`${spacePath(spaceId)}/debates/${id(debateId)}/report`, { auth: 'required' }));
  const item = record(report.debate);
  if (item.spaceId !== spaceId || item.id !== debateId) invalidResponse();
  const stats = record(report.participation);
  const members = count(stats.activeMemberCount);
  const participants = count(stats.activeParticipantCount);
  const remaining = count(stats.nonParticipantCount);
  const rate = stats.participationRate;
  if (participants + remaining !== members || typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0 || rate > 1 ||
      Math.abs(rate - (members ? participants / members : 0)) > 0.0001) invalidResponse();
  return { title: string(item.title), members, participants, remaining, percent: Math.round(rate * 100) };
}
function parseInvite(value: unknown, spaceId: string): SpaceInvite {
  const row = record(value);
  if (row.spaceId !== spaceId || typeof row.isActive !== 'boolean') invalidResponse();
  return { id: id(row.inviteId), code: string(row.code), expiresAt: nullableTime(row.expiresAt),
    maxUses: row.maxUses === null ? null : count(row.maxUses), useCount: count(row.useCount), active: row.isActive };
}
export async function listSpaceInvites(spaceId: string) {
  const data = envelope(await apiRequest(`${spacePath(spaceId)}/invites`, { auth: 'required' }));
  return readItems(data.invites, (value) => parseInvite(value, spaceId));
}
export async function issueSpaceInvite(spaceId: string, maxUses: number) {
  const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();
  const data = envelope(await apiRequest(`${spacePath(spaceId)}/invites`, { auth: 'required', method: 'POST', body: { maxUses, expiresAt } }));
  return parseInvite(data, spaceId);
}
export async function revokeSpaceInvite(spaceId: string, inviteId: string) {
  await apiRequest(`${spacePath(spaceId)}/invites/${id(inviteId)}`, { auth: 'required', method: 'DELETE' });
}
function parseGroupDraft(value: unknown, spaceId: string): GroupDraft {
  const row = record(value);
  if (row.status !== 'DRAFT' || row.spaceId !== spaceId) invalidResponse();
  return { id: id(row.debateId), kind: roomKind(row.kind), title: string(row.title), content: string(row.content),
    categoryId: id(row.categoryId), durationMinutes: row.durationMinutes === null ? null : count(row.durationMinutes),
    identityMode: groupIdentity(row.identityMode), resultVisibility: resultVisibility(row.resultVisibility) };
}
export async function getGroupDraft(spaceId: string, draftId: string) {
  const row = record(envelope(await apiRequest(`/v1/debates/${id(draftId)}`, { auth: 'required' })).debate);
  if (row.id !== draftId || row.spaceId !== spaceId) invalidResponse();
  return parseGroupDraft({ ...row, debateId: row.id, categoryId: record(row.category).id }, spaceId);
}
export async function saveGroupDraft(spaceId: string, input: GroupDraftInput, draftId?: string) {
  if (draftId) {
    const data = envelope(await apiRequest(`/v1/debates/${id(draftId)}`, { auth: 'required', method: 'PATCH', body: input }));
    const draft = parseGroupDraft(data.draft, spaceId);
    if (draft.id !== draftId) invalidResponse();
    return draft;
  }
  return parseGroupDraft(envelope(await apiRequest(`${spacePath(spaceId)}/debates`, { auth: 'required', method: 'POST', body: input })), spaceId);
}
export async function publishGroupDraft(draftId: string, idempotencyKey: string) {
  const data = envelope(await apiRequest(`/v1/debates/${id(draftId)}/publish`, { auth: 'required', method: 'POST', idempotencyKey }));
  if (data.debateId !== draftId || data.status !== 'OPEN') invalidResponse();
}
export async function closeGroupDebate(spaceId: string, debateId: string) {
  const data = envelope(await apiRequest(`${spacePath(spaceId)}/debates/${id(debateId)}/close`, { auth: 'required', method: 'POST' }));
  if (data.debateId !== debateId || data.spaceId !== spaceId || data.status !== 'CLOSED') invalidResponse();
}
