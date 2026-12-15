import { Redirect, useLocalSearchParams } from 'expo-router';
// 답글은 토론 화면에서 그 자리에 펼쳐 본다. 예전 스레드 주소(알림·요약 근거 링크)로 오면 그 의견의 답글을 펼친 토론 화면으로 보낸다.
export default function ThreadRoute() {
  const { id, opinionId } = useLocalSearchParams<{ id: string; opinionId: string }>();
  return <Redirect href={{ pathname: '/discussions/[id]', params: { id, open: opinionId } }} />;
}
