import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Page } from '@/components/page';
import { AppButton } from '@/components/ui/app-button';
import { ErrorNotice } from '@/components/ui/content-blocks';
import { FormField } from '@/components/ui/form-field';
import { Icon } from '@/components/ui/icon';
import { PressScale } from '@/components/ui/press-scale';
import { AppColors, AppControl, AppSpacing, AppTypography } from '@/constants/theme';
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
    void mutation.run(startKakaoLogin);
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

  // 팀이 처음 만든 로그인 화면 그대로: 위쪽 둥근 회색 면 + 두 줄 제목, 아래쪽에 시작 버튼.
  return <Page title="로그인" demo={false}>
    <View style={styles.hero}>
      <Text accessibilityRole="header" style={styles.title}>오늘은 누구의{'\n'}생각을 바꿔볼까요?</Text>
      <Text style={styles.sub}>3초 가입으로 내 생각을 영업하세요</Text>
    </View>
    <View style={styles.spacer} />

    <View style={styles.actions}>
      <PressScale accessibilityRole="button" accessibilityLabel="카카오로 시작하기" disabled={!kakaoReady || mutation.pending} onPress={kakao}
        style={[styles.start, styles.kakao, (!kakaoReady || mutation.pending) && styles.disabled]}>
        <View style={styles.startIcon}><Icon name="kakao" size={24} color="#191919" /></View>
        <Text style={styles.kakaoText}>카카오로 시작하기</Text>
      </PressScale>
      <PressScale accessibilityRole="button" accessibilityLabel="휴대폰 번호로 시작하기" disabled={mutation.pending} onPress={() => router.navigate('/auth/phone')}
        style={[styles.start, styles.phone, mutation.pending && styles.disabled]}>
        <View style={styles.startIcon}><Icon name="phone" size={22} color="#FFFFFF" /></View>
        <Text style={styles.phoneText}>휴대폰 번호로 시작하기</Text>
      </PressScale>
    </View>

    <ErrorNotice message={mutation.error} />

    <View style={styles.more}>
      {dataSource === 'mock' && <PressScale accessibilityRole="button" disabled={mutation.pending} onPress={demoLogin} style={styles.outline}>
        <Text style={styles.outlineText}>데모 계정으로 바로 둘러보기</Text>
      </PressScale>}
      {dataSource === 'api' && <PressScale accessibilityRole="button" accessibilityState={{ expanded: showDemo }} onPress={() => setShowDemo((v) => !v)} style={styles.outline}>
        <Text style={styles.outlineText}>{showDemo ? '시연 계정 로그인 닫기' : '시연 계정으로 둘러보기'}</Text>
      </PressScale>}
      {dataSource === 'api' && showDemo && <View style={styles.demo}>
        <FormField label="회원 ID" value={memberId} onChangeText={setMemberId} keyboardType="number-pad" autoCapitalize="none" autoCorrect={false} autoComplete="off" />
        <FormField label="비밀번호" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="off" textContentType="none" />
        <AppButton label="시연 계정으로 로그인" variant="primary" disabled={!memberId.trim() || !password} loading={mutation.pending} onPress={basicLogin} />
      </View>}
      <Pressable accessibilityRole="button" onPress={() => router.replace('/')} style={styles.link}>
        <Text style={styles.linkText}>로그인 없이 둘러보기</Text>
      </Pressable>
    </View>
  </Page>;
}

const styles = StyleSheet.create({
  hero: { marginHorizontal: -AppSpacing.xl, marginTop: -AppSpacing.xl, paddingHorizontal: AppSpacing.xl + 2, paddingTop: 64, paddingBottom: 170,
    gap: AppSpacing.lg, backgroundColor: AppColors.soft, borderBottomLeftRadius: 340 },
  title: { fontSize: 32, lineHeight: 42, fontWeight: '800', letterSpacing: -0.8, color: AppColors.text },
  sub: { ...AppTypography.body, fontSize: 16, color: AppColors.textSecondary },
  spacer: { flex: 1, minHeight: AppSpacing.xl },
  actions: { gap: AppSpacing.md },
  start: { minHeight: 56, borderRadius: AppControl.radius, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 56 },
  startIcon: { position: 'absolute', left: 20, top: 0, bottom: 0, justifyContent: 'center' },
  // 카카오 로그인 버튼 색(#FEE500)과 글자색은 카카오 디자인 가이드를 따른다.
  kakao: { backgroundColor: '#FEE500' },
  kakaoText: { ...AppTypography.label, fontSize: 17, fontWeight: '800', color: 'rgba(0,0,0,0.85)' },
  phone: { backgroundColor: AppColors.primary },
  phoneText: { ...AppTypography.label, fontSize: 17, fontWeight: '800', color: AppColors.onPrimary },
  more: { gap: AppSpacing.md, paddingTop: AppSpacing.lg, borderTopWidth: 1, borderTopColor: AppColors.border },
  outline: { minHeight: AppControl.height, borderRadius: AppControl.height / 2, borderWidth: 1.5, borderColor: AppColors.border, alignItems: 'center', justifyContent: 'center' },
  outlineText: { ...AppTypography.label, fontSize: 16, fontWeight: '700', color: AppColors.text },
  demo: { gap: AppSpacing.md },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  linkText: { ...AppTypography.caption, fontSize: 15, fontWeight: '600', color: AppColors.textSecondary, textDecorationLine: 'underline' },
  disabled: { opacity: 0.45 },
});
