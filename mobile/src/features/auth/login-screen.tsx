import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Page } from '@/components/page';
import { AppButton } from '@/components/ui/app-button';
import { ErrorNotice } from '@/components/ui/content-blocks';
import { FormField } from '@/components/ui/form-field';
import { AppColors, AppSpacing, AppTypography } from '@/constants/theme';
import { useSession } from '@/features/session/session-provider';
import { useMutation } from '@/hooks/use-mutation';
import { dataSource, gateway } from '@/services/gateway';
import { finishAuth, kakaoAvailable, startKakaoLogin } from './auth-flow';

// 로그인 = 가입 시작점. 카카오 또는 휴대폰 번호 중 하나로 확인하고, 처음이면 가입 화면으로 이어진다.
export default function LoginScreen() {
  const { refresh } = useSession();
  const mutation = useMutation();
  const [showDemo, setShowDemo] = useState(false);
  const [memberId, setMemberId] = useState('');
  const [password, setPassword] = useState('');
  const kakaoReady = dataSource === 'mock' || kakaoAvailable();

  function kakao() {
    if (dataSource === 'mock') {
      // 데모: 카카오에 다녀온 것처럼 가입 화면으로 바로 간다.
      void mutation.run(() => gateway.signInKakao!('demo', ''), (result) => void finishAuth(result, refresh));
      return;
    }
    startKakaoLogin();
  }
  function basicLogin() {
    void mutation.run(async () => {
      try {
        if (!gateway.signInBasic) throw new Error('시연 계정 로그인을 사용할 수 없습니다.');
        await gateway.signInBasic({ memberId: memberId.trim(), password }); await refresh();
      } finally { setPassword(''); }
    }, () => router.replace('/'));
  }
  function demoLogin() {
    void mutation.run(async () => { await gateway.signInDemo(); await refresh(); }, () => router.replace('/'));
  }

  return <Page title="로그인" demo={false}>
    <View style={styles.layout}>
      <View style={styles.hero}>
        <View pointerEvents="none" style={styles.heroShape} />
        <Text accessibilityRole="header" style={styles.title}>오늘은 누구의{ '\n' }생각을 바꿔볼까요?</Text>
        <Text style={styles.body}>3초 가입으로 내 생각을 영업하세요</Text>
      </View>

      <View style={styles.bottom}>
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" accessibilityLabel="카카오로 시작하기" disabled={!kakaoReady || mutation.pending} onPress={kakao}
            style={({ pressed }) => [styles.kakao, (!kakaoReady || mutation.pending) && styles.disabled, pressed && styles.pressed]}>
            <View pointerEvents="none" style={styles.buttonIcon}><KakaoIcon /></View>
            <Text style={styles.kakaoText}>카카오로 시작하기</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="휴대폰 번호로 시작하기" disabled={mutation.pending} onPress={() => router.navigate('/auth/phone')}
            style={({ pressed }) => [styles.phone, mutation.pending && styles.disabled, pressed && styles.pressed]}>
            <View pointerEvents="none" style={styles.buttonIcon}><PhoneIcon /></View>
            <Text style={styles.phoneText}>휴대폰 번호로 시작하기</Text>
          </Pressable>
        </View>

        <ErrorNotice message={mutation.error} />

        <View style={styles.more}>
          {dataSource === 'mock' && <AppButton label="데모 계정으로 바로 둘러보기" disabled={mutation.pending} onPress={demoLogin} />}
          {dataSource === 'api' && <Pressable accessibilityRole="button" onPress={() => setShowDemo((v) => !v)} style={styles.link}>
            <Text style={styles.linkText}>{showDemo ? '시연 계정 로그인 닫기' : '시연 계정으로 로그인'}</Text>
          </Pressable>}
          {dataSource === 'api' && showDemo && <View style={styles.demo}>
            <FormField label="회원 ID" value={memberId} onChangeText={setMemberId} keyboardType="number-pad" autoCapitalize="none" autoCorrect={false} autoComplete="off" />
            <FormField label="비밀번호" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="off" textContentType="none" />
            <AppButton label="시연 계정으로 로그인" disabled={!memberId.trim() || !password} loading={mutation.pending} onPress={basicLogin} />
          </View>}
          <Pressable accessibilityRole="button" onPress={() => router.replace('/')} style={styles.link}>
            <Text style={styles.linkText}>로그인 없이 둘러보기</Text>
          </Pressable>
        </View>
      </View>
    </View>
  </Page>;
}

function KakaoIcon() {
  return <Svg width={22} height={22} viewBox="0 0 24 24" accessibilityElementsHidden>
    <Path fill="#16181C" d="M12 3.5c-5.2 0-9.4 3.3-9.4 7.4 0 2.6 1.7 4.9 4.3 6.2l-.9 3.4a.5.5 0 0 0 .8.5l4.1-2.6h1.1c5.2 0 9.4-3.3 9.4-7.4S17.2 3.5 12 3.5Z" />
  </Svg>;
}

function PhoneIcon() {
  return <Svg width={22} height={22} viewBox="0 0 24 24" accessibilityElementsHidden>
    <Path d="M7 3.5h10a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5Z" fill="none" stroke="#FFFFFF" strokeWidth={1.8} />
    <Path d="M10 6h4M11 17.5h2" fill="none" stroke="#FFFFFF" strokeWidth={1.8} strokeLinecap="round" />
  </Svg>;
}

const styles = StyleSheet.create({
  layout: { flex: 1, justifyContent: 'space-between' },
  hero: { position: 'relative', gap: AppSpacing.sm, paddingTop: AppSpacing.xl, paddingBottom: AppSpacing.xl, overflow: 'visible' },
  heroShape: { position: 'absolute', top: -70, left: -60, width: 440, height: 340, borderBottomRightRadius: 230, borderBottomLeftRadius: 120, backgroundColor: '#F5F6F8' },
  title: { ...AppTypography.display, fontSize: 30, lineHeight: 40, color: AppColors.text },
  body: { ...AppTypography.body, color: AppColors.textSecondary, marginTop: AppSpacing.xs },
  bottom: { gap: AppSpacing.md, paddingBottom: AppSpacing.md },
  actions: { gap: AppSpacing.md },
  // 카카오 로그인 버튼 색(#FEE500)과 글자색은 카카오 디자인 가이드를 따른다.
  kakao: { minHeight: 52, borderRadius: 12, backgroundColor: '#FEE500', alignItems: 'center', justifyContent: 'center', position: 'relative' },
  kakaoText: { ...AppTypography.label, fontSize: 16, fontWeight: '700', color: '#16181C', textAlign: 'center' },
  phone: { minHeight: 52, borderRadius: 12, backgroundColor: '#16181C', alignItems: 'center', justifyContent: 'center', position: 'relative' },
  phoneText: { ...AppTypography.label, fontSize: 16, fontWeight: '700', color: '#FFFFFF', textAlign: 'center' },
  buttonIcon: { position: 'absolute', left: AppSpacing.lg },
  more: { gap: AppSpacing.sm, paddingTop: AppSpacing.lg, borderTopWidth: 1, borderTopColor: AppColors.border },
  demo: { gap: AppSpacing.md },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  linkText: { ...AppTypography.caption, fontSize: 14, fontWeight: '600', color: AppColors.textSecondary, textDecorationLine: 'underline' },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.8 },
});
