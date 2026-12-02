import { useCallback } from 'react';
import { Page } from '@/components/page';
import { RequireSession } from '@/components/require-session';
import { Body, Caption, Heading, Panel } from '@/components/ui/content-blocks';
import { ResourceContent } from '@/components/resource-content';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { useSession } from '@/features/session/session-provider';
import { gateway } from '@/services/gateway';
import { creditLabel } from '@/types/core';

export default function CreditsScreen() {
  const { profile } = useSession();
  return <Page title="크레딧과 배지"><RequireSession>
    <Panel><Heading>현재 크레딧 {creditLabel(profile?.credit)}</Heading><Body>현재 배지 · {profile?.badge}</Body></Panel>
    {gateway.getCreditHistory && <CreditHistory />}
  </RequireSession></Page>;
}

function CreditHistory() {
  const loader = useCallback(() => gateway.getCreditHistory!(), []);
  const { resource, reload } = useFocusResource(loader);
  return <ResourceContent resource={resource} reload={reload}>{(entries) => <>
    <Heading>변동 내역</Heading>
    {!entries.length && <Caption>아직 내역이 없어요.</Caption>}
    {entries.map((entry) => <Panel key={entry.id}>
      <Body>{entry.label}</Body>
      <Body>{entry.amount > 0 ? '+' : ''}{entry.amount.toFixed(1)} 크레딧</Body>
      <Caption>{new Date(entry.createdAt).toLocaleString('ko-KR')}</Caption>
    </Panel>)}
  </>}</ResourceContent>;
}
