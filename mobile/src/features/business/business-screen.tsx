import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Page } from '@/components/page';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { Caption, ErrorNotice, Heading, Panel } from '@/components/ui/content-blocks';
import { FormField } from '@/components/ui/form-field';
import { Segmented } from '@/components/ui/segmented';
import { AppColors, AppSpacing, AppTypography } from '@/constants/theme';
import type { ScreenResource } from '@/hooks/use-focus-resource';
import { useMutation } from '@/hooks/use-mutation';
import {
  dataset, getCatalog, getDigest, getMe, listDigests, listOrders, orderReport, placeOrder, savedKey, signIn, signOut, subscriptionReport,
  type CatalogDebate, type ClientInfo, type DataFile, type Digest, type DataOrder, type FileOutput, type OrderKind, type OrderStatus, type Plan,
} from '@/services/data-sales';
import { saveFile } from '@/services/save-file';

const STATUS_LABEL: Record<OrderStatus, string> = {
  REQUESTED: '접수', AWAITING_PAYMENT: '결제 대기', PAID: '결제 완료', DELIVERED: '제공 완료', CANCELED: '취소',
};
const KIND_LABEL: Record<OrderKind, string> = { SINGLE: '단건 리포트', REQUEST: '의뢰형 토론', SUBSCRIPTION: '정기 구독' };
const PLAN_LABEL: Record<Plan, string> = { MONTHLY: '월 구독', YEARLY: '연 구독' };
type Tab = 'catalog' | 'orders' | 'request' | 'dataset';

const day = (iso: string | null) => iso ? new Date(iso).toLocaleDateString('ko-KR') : '-';
const won = (value: number | null) => value === null ? '견적 대기' : value.toLocaleString('ko-KR') + '원';

export default function BusinessScreen() {
  const [client, setClient] = useState<ClientInfo | null>(null);
  const [checking, setChecking] = useState(!!savedKey());
  // 새로고침해도 같은 탭이면 저장한 키로 다시 들어간다.
  useEffect(() => {
    if (!savedKey()) return;
    getMe().then(setClient, () => signOut()).finally(() => setChecking(false));
  }, []);
  return <View role="main" style={styles.screen}>
    <Page title="기업 데이터 서비스">
      {checking ? null : client
        ? <Portal client={client} onClient={setClient} onSignOut={() => { signOut(); setClient(null); }} />
        : <KeyForm onSignedIn={setClient} />}
    </Page>
  </View>;
}

function KeyForm({ onSignedIn }: { onSignedIn: (client: ClientInfo) => void }) {
  const [key, setKey] = useState('');
  const mutation = useMutation();
  return <View style={styles.stack}>
    <FormField label="API 키" value={key} onChangeText={setKey} secureTextEntry autoCapitalize="none" autoCorrect={false}
      placeholder="yd_" onSubmitEditing={() => key.trim() && mutation.run(() => signIn(key), onSignedIn)} />
    <ErrorNotice message={mutation.error} />
    <AppButton label="접속" variant="primary" loading={mutation.pending} disabled={!key.trim()}
      onPress={() => mutation.run(() => signIn(key), onSignedIn)} />
  </View>;
}

function Portal({ client, onClient, onSignOut }: { client: ClientInfo; onClient: (c: ClientInfo) => void; onSignOut: () => void }) {
  const [tab, setTab] = useState<Tab>('catalog');
  const [message, setMessage] = useState('');
  const refreshClient = useCallback(() => { getMe().then(onClient, () => undefined); }, [onClient]);
  return <View style={styles.stack}>
    <Panel>
      <View style={styles.between}>
        <View style={styles.grow}>
          <Text style={styles.name}>{client.name}</Text>
          <Caption>{client.subscribed && client.plan !== 'NONE' ? `${PLAN_LABEL[client.plan]} · ${day(client.until)}까지` : '구독 없음'}</Caption>
        </View>
        <AppButton label="키 지우기" onPress={onSignOut} />
      </View>
    </Panel>
    <Segmented<Tab> value={tab} onChange={(next) => { setTab(next); setMessage(''); }} options={[
      { value: 'catalog', label: '토론 리포트' }, { value: 'orders', label: '주문 내역' },
      { value: 'request', label: '의뢰·구독' }, { value: 'dataset', label: '구독 자료' },
    ]} />
    {!!message && <Text accessibilityLiveRegion="polite" style={styles.done}>{message}</Text>}
    {tab === 'catalog' && <CatalogTab subscribed={client.subscribed} onMessage={setMessage} />}
    {tab === 'orders' && <OrdersTab />}
    {tab === 'request' && <RequestTab onMessage={(text) => { setMessage(text); refreshClient(); }} />}
    {tab === 'dataset' && <DatasetTab subscribed={client.subscribed} />}
  </View>;
}

function useLoad<T>(loader: () => Promise<T>) {
  const [resource, setResource] = useState<ScreenResource<T>>({ status: 'loading' });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    loader().then((data) => { if (active) setResource({ status: 'success', data }); },
      (error: Error) => { if (active) setResource({ status: 'error', error }); });
    return () => { active = false; };
  }, [loader, revision]);
  return { resource, reload: () => setRevision((value) => value + 1) };
}

function Downloads({ fetchFile }: { fetchFile: (output: FileOutput) => Promise<DataFile> }) {
  const mutation = useMutation();
  return <View style={styles.stack}>
    <View style={styles.row}>
      <AppButton flex label="Markdown 받기" loading={mutation.pending} onPress={() => mutation.run(async () => saveFile(await fetchFile('md')))} />
      <AppButton flex label="JSON 받기" loading={mutation.pending} onPress={() => mutation.run(async () => saveFile(await fetchFile('json')))} />
    </View>
    <ErrorNotice message={mutation.error} />
  </View>;
}

function CatalogTab({ subscribed, onMessage }: { subscribed: boolean; onMessage: (text: string) => void }) {
  // 첫 쪽은 불러오기 결과에서, 더 본 쪽은 따로 쌓는다.
  const [extra, setExtra] = useState<{ items: CatalogDebate[]; page: number; hasNext: boolean } | null>(null);
  const loader = useCallback(() => getCatalog(1), []);
  const { resource, reload } = useLoad(loader);
  const more = useMutation();
  return <ResourceContent resource={resource} reload={() => { setExtra(null); reload(); }}>{(first) => {
    const items = [...first.debates, ...(extra?.items ?? [])];
    const page = extra?.page ?? first.page;
    const hasNext = extra ? extra.hasNext : first.hasNext;
    return <View style={styles.stack}>
      {!items.length && <Caption>종료된 토론이 없어요.</Caption>}
      {items.map((debate) => <DebateItem key={debate.debateId} debate={debate} subscribed={subscribed} onMessage={onMessage} />)}
      {hasNext && <AppButton label="더 보기" loading={more.pending} onPress={() => more.run(() => getCatalog(page + 1), (next) =>
        setExtra((prev) => ({ items: [...(prev?.items ?? []), ...next.debates], page: next.page, hasNext: next.hasNext })))} />}
      <ErrorNotice message={more.error} />
    </View>;
  }}</ResourceContent>;
}

function DebateItem({ debate, subscribed, onMessage }: { debate: CatalogDebate; subscribed: boolean; onMessage: (text: string) => void }) {
  const order = useMutation();
  return <Panel>
    <Caption>{debate.category} · {debate.type === 'ENDLESS' ? '끝장토론' : '간단토론'} · {day(debate.closedAt)} 종료</Caption>
    <Text style={styles.title}>{debate.title}</Text>
    <Caption>참여 {debate.participants.toLocaleString('ko-KR')}명{debate.detailed ? ' · 상세 통계 포함' : ''}</Caption>
    {subscribed
      ? <Downloads fetchFile={(output) => subscriptionReport(debate.debateId, output)} />
      : <>
        <AppButton label="리포트 주문" loading={order.pending} onPress={() => order.run(
          () => placeOrder({ kind: 'SINGLE', debateId: debate.debateId }),
          (placed) => onMessage(placed.status === 'REQUESTED' ? `'${debate.title}' 리포트를 주문했어요.` : `이미 주문한 리포트예요 (${STATUS_LABEL[placed.status]}).`),
        )} />
        <ErrorNotice message={order.error} />
      </>}
  </Panel>;
}

function OrdersTab() {
  const loader = useCallback(() => listOrders(), []);
  const { resource, reload } = useLoad(loader);
  return <ResourceContent resource={resource} reload={reload}>{(orders) => <View style={styles.stack}>
    {!orders.length && <Caption>주문 내역이 없어요.</Caption>}
    {orders.map((order) => <OrderItem key={order.id} order={order} />)}
    {!!orders.length && <AppButton label="새로고침" onPress={reload} />}
  </View>}</ResourceContent>;
}

function OrderItem({ order }: { order: DataOrder }) {
  const subject = order.debateTitle ?? order.topic ?? (order.plan ? PLAN_LABEL[order.plan] : '');
  return <Panel>
    <View style={styles.between}>
      <Caption>{KIND_LABEL[order.kind]} · {day(order.createdAt)}</Caption>
      <Text style={[styles.badge, order.status === 'DELIVERED' && styles.badgeDone, order.status === 'CANCELED' && styles.badgeOff]}>{STATUS_LABEL[order.status]}</Text>
    </View>
    {!!subject && <Text style={styles.title}>{subject}</Text>}
    <Caption>{won(order.priceKrw)}{order.paidAt ? ` · ${day(order.paidAt)} 결제` : ''}</Caption>
    {order.reportReady && <Downloads fetchFile={(output) => orderReport(order, output)} />}
  </Panel>;
}

function RequestTab({ onMessage }: { onMessage: (text: string) => void }) {
  const [topic, setTopic] = useState('');
  const [note, setNote] = useState('');
  const [plan, setPlan] = useState<Plan>('MONTHLY');
  const request = useMutation();
  const subscribe = useMutation();
  return <View style={styles.stack}>
    <Heading>의뢰형 토론</Heading>
    <FormField label="주제" value={topic} onChangeText={setTopic} maxLength={200} counter />
    <FormField label="요청 내용" value={note} onChangeText={setNote} maxLength={2000} counter multiline />
    <ErrorNotice message={request.error} />
    <AppButton label="의뢰하기" variant="primary" loading={request.pending} disabled={topic.trim().length < 2}
      onPress={() => request.run(() => placeOrder({ kind: 'REQUEST', topic: topic.trim(), note: note.trim() }), () => {
        setTopic(''); setNote(''); onMessage('의뢰를 접수했어요.');
      })} />
    <Heading>정기 구독</Heading>
    <Segmented<Plan> value={plan} onChange={setPlan} options={[{ value: 'MONTHLY', label: '월 구독' }, { value: 'YEARLY', label: '연 구독' }]} />
    <ErrorNotice message={subscribe.error} />
    <AppButton label="구독 신청" loading={subscribe.pending}
      onPress={() => subscribe.run(() => placeOrder({ kind: 'SUBSCRIPTION', plan }), () => onMessage(`${PLAN_LABEL[plan]}을 신청했어요.`))} />
  </View>;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
function DatasetTab({ subscribed }: { subscribed: boolean }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [category, setCategory] = useState('');
  const mutation = useMutation();
  if (!subscribed) return <Caption>구독 고객만 받을 수 있어요.</Caption>;
  const bad = (value: string) => !!value && !DATE.test(value);
  return <View style={styles.stack}>
    <Heading>기간 동향 요약</Heading>
    <Digests />
    <Heading>기간 데이터셋</Heading>
    <View style={styles.row}>
      <View style={styles.grow}><FormField label="시작일" value={from} onChangeText={setFrom} placeholder="2026-12-01"
        error={bad(from) ? 'YYYY-MM-DD' : undefined} /></View>
      <View style={styles.grow}><FormField label="종료일" value={to} onChangeText={setTo} placeholder="2026-12-31"
        error={bad(to) ? 'YYYY-MM-DD' : undefined} /></View>
    </View>
    <FormField label="분야" value={category} onChangeText={setCategory} placeholder="전체" />
    <ErrorNotice message={mutation.error} />
    <AppButton label="JSONL 받기" variant="primary" loading={mutation.pending} disabled={bad(from) || bad(to)}
      onPress={() => mutation.run(async () => saveFile(await dataset(from, to, category.trim() || undefined)))} />
  </View>;
}

function Digests() {
  const loader = useCallback(() => listDigests(), []);
  const { resource, reload } = useLoad(loader);
  return <ResourceContent resource={resource} reload={reload}>{(digests) => <View style={styles.stack}>
    {!digests.length && <Caption>아직 받은 동향 요약이 없어요.</Caption>}
    {digests.map((digest) => <DigestItem key={digest.id} digest={digest} />)}
  </View>}</ResourceContent>;
}

function DigestItem({ digest }: { digest: Digest }) {
  const [full, setFull] = useState<Digest | null>(null);
  const open = useMutation();
  const rate = digest.averageChangeRate === null ? null : Math.round(digest.averageChangeRate * 100);
  return <Panel>
    <Caption>{digest.periodStart} ~ {digest.periodEnd} · {digest.category ?? '전체 분야'}</Caption>
    <Text style={styles.title}>끝난 토론 {digest.debates}개 · 참여 {digest.participants.toLocaleString('ko-KR')}명</Text>
    <Caption>영업 기록 {digest.persuasions.toLocaleString('ko-KR')}건{rate !== null ? ` · 평균 입장 변경 ${rate}%` : ''}</Caption>
    {full?.summary
      ? full.summary.split(/\n+/).filter(Boolean).map((para, i) => <Text key={i} style={styles.para}>{para}</Text>)
      : <AppButton label="요약 읽기" loading={open.pending} onPress={() => open.run(() => getDigest(digest.id), setFull)} />}
    <ErrorNotice message={open.error} />
  </Panel>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  para: { ...AppTypography.body, color: AppColors.text, lineHeight: 25 },
  stack: { gap: AppSpacing.md },
  row: { flexDirection: 'row', gap: AppSpacing.sm },
  grow: { flex: 1, minWidth: 0 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: AppSpacing.md },
  name: { ...AppTypography.heading, color: AppColors.text },
  title: { ...AppTypography.rowTitle, color: AppColors.text },
  done: { ...AppTypography.label, color: AppColors.text },
  badge: { ...AppTypography.caption, fontWeight: '700', color: AppColors.textSecondary, backgroundColor: AppColors.soft,
    paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10, overflow: 'hidden' },
  badgeDone: { color: AppColors.surface, backgroundColor: AppColors.primary },
  badgeOff: { color: AppColors.textFaint },
});
