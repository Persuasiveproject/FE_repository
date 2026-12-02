import { Redirect, useLocalSearchParams } from 'expo-router';
// 입장 변경은 토론 화면의 팝업(근거 없이)과 의견 아래 말풍선(영업)으로 옮겼다. 예전 주소로 오면 토론 화면에서 팝업을 연다.
export default function VoteRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={{ pathname: '/discussions/[id]', params: { id, stance: '1' } }} />;
}
