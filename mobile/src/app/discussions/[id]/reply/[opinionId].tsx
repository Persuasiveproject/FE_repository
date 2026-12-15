import { Redirect, useLocalSearchParams } from 'expo-router';
// 답글 쓰기는 토론 화면의 의견 바로 아래에서 한다. 예전 주소로 오면 그 의견 아래 답글 칸을 연 토론 화면으로 보낸다.
export default function ReplyRoute() {
  const { id, opinionId } = useLocalSearchParams<{ id: string; opinionId: string }>();
  return <Redirect href={{ pathname: '/discussions/[id]', params: { id, open: opinionId, reply: '1' } }} />;
}
