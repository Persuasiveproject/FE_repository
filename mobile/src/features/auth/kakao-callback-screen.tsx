import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text } from 'react-native';
import { Page } from '@/components/page';
import { ResourceState } from '@/components/resource-state';
import { AppButton } from '@/components/ui/app-button';
import { AppColors, AppTypography } from '@/constants/theme';
import { useSession } from '@/features/session/session-provider';
import { gateway } from '@/services/gateway';
import { finishAuth, kakaoRedirectUri, takeKakaoState } from './auth-flow';

// 카카오 로그인 후 돌아오는 주소(/auth/kakao). 인가 코드를 서버에 넘겨 로그인하거나 가입 화면으로 보낸다.
export default function KakaoCallbackScreen() {
  const { code, state, error } = useLocalSearchParams<{ code?: string; state?: string; error?: string }>();
  const { refresh } = useSession();
  const [message, setFailure] = useState('');
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    async function complete() {
      if (typeof state === 'string' && state.startsWith('android.') && Platform.OS === 'web'
          && window.location?.protocol === 'https:') {
        window.location.replace('/android-kakao.html#' + window.location.search.slice(1));
        return;
      }
      const expected = await takeKakaoState();
      if (!state || state !== expected) throw new Error('로그인 요청이 만료되었어요. 다시 시도해 주세요.');
      if (error === 'access_denied') throw new Error('카카오 로그인을 취소했어요.');
      if (error || typeof code !== 'string' || !code) throw new Error('카카오 로그인에 실패했어요.');
      const result = await gateway.signInKakao!(code, kakaoRedirectUri());
      await finishAuth(result, refresh);
    }
    void complete().catch((caught: unknown) => setFailure(caught instanceof Error ? caught.message : '카카오 로그인에 실패했어요.'));
  }, [code, state, error, refresh]);
  return <Page title="카카오 로그인" back={false} demo={false}>
    {!message && <ResourceState kind="loading" />}
    {!!message && <>
      <Text style={styles.message}>{message}</Text>
      <AppButton label="로그인 화면으로" variant="primary" onPress={() => router.replace('/auth/login')} />
    </>}
  </Page>;
}
const styles = StyleSheet.create({ message: { ...AppTypography.body, color: AppColors.text } });
