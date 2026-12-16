import { router } from 'expo-router';
import { useCallback } from 'react';
import { Page } from '@/components/page';
import { AppButton } from '@/components/ui/app-button';
import { RequireSession } from '@/components/require-session';
import { ResourceContent } from '@/components/resource-content';
import { StyleSheet, Text, View } from 'react-native';
import { Body, Caption, Heading, Panel } from '@/components/ui/content-blocks';
import { AppColors, AppTypography } from '@/constants/theme';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { gateway } from '@/services/gateway';

const EARN_RULES: [string, string][] = [
  ['가입 축하', '+10'],
  ['매주 월요일 0시, 3개보다 적으면 3개까지 채움', '최대 3'],
  ['내가 연 토론이 손님 20명 이상으로 끝나면', '+1'],
  ['토론을 열 때', '-1'],
];

export default function CoinsScreen() {
  const loader = useCallback(() => gateway.getWallet(), []);
  const { resource, reload } = useFocusResource(loader);
  return <Page title="코인 관리"><RequireSession>
    <ResourceContent resource={resource} reload={reload}>{(wallet) => <>
      <Panel><Heading>{wallet.balance} 코인</Heading></Panel>
      <AppButton label="코인 상점" onPress={() => router.navigate('/account/shop')} />
      <Heading>코인 받는 방법</Heading>
      {/* 서버 규칙과 같다: accounts/registration.py SIGNUP_COINS, economy/weekly_refill.py WEEKLY_BALANCE(월 0시 타이머), debates/rewards.py, debates/publish.py PUBLISH_COST */}
      <Panel>
        {EARN_RULES.map(([label, value]) => <View key={label} style={styles.rule}><Body>{label}</Body><Text style={styles.value}>{value}</Text></View>)}
      </Panel>
      <Heading>사용 내역</Heading>
      {!wallet.transactions.length && <Caption>아직 내역이 없어요.</Caption>}
      {wallet.transactions.map((entry) => <Panel key={entry.id}><Body>{entry.label}</Body>
        <Body>{entry.amount > 0 ? '+' : ''}{entry.amount} 코인</Body><Caption>{new Date(entry.createdAt).toLocaleString('ko-KR')}</Caption></Panel>)}
    </>}</ResourceContent>
  </RequireSession></Page>;
}

const styles = StyleSheet.create({
  rule: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 36 },
  value: { ...AppTypography.label, color: AppColors.text, fontVariant: ['tabular-nums'] },
});
