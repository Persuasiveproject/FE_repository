import { checkedState } from '@/components/ui/choice-state';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { ErrorNotice, Heading, Notice, Row } from '@/components/ui/content-blocks';
import { FormField } from '@/components/ui/form-field';
import { AppColors, AppSpacing, AppTypography } from '@/constants/theme';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { useMutation } from '@/hooks/use-mutation';
import { gateway } from '@/services/gateway';
import type { Demographic } from '@/types/core';

const GENDERS = [['F', '여성'], ['M', '남성'], ['OTHER', '기타']] as const;
// 서버(accounts/demographics.py REGIONS)와 같은 17개 시·도. 짧은 이름으로 보내면 서버가 정식 이름으로 저장한다.
const REGIONS = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주'];
const FULL: Record<string, string> = { 서울: '서울특별시', 부산: '부산광역시', 대구: '대구광역시', 인천: '인천광역시', 광주: '광주광역시', 대전: '대전광역시',
  울산: '울산광역시', 세종: '세종특별자치시', 경기: '경기도', 강원: '강원특별자치도', 충북: '충청북도', 충남: '충청남도', 전북: '전북특별자치도',
  전남: '전라남도', 경북: '경상북도', 경남: '경상남도', 제주: '제주특별자치도' };
const short = (region: string | null) => region === null ? null : REGIONS.find((key) => key === region || FULL[key] === region) ?? null;

export function DemographicSection() {
  const loader = useCallback(() => gateway.getDemographic!(), []);
  const { resource, reload } = useFocusResource(loader);
  if (!gateway.getDemographic || !gateway.saveDemographic) return null;
  return <ResourceContent resource={resource} reload={reload}>{(data) => <DemographicForm initial={data} />}</ResourceContent>;
}

function DemographicForm({ initial }: { initial: Demographic }) {
  const [gender, setGender] = useState(initial.gender);
  const [year, setYear] = useState(initial.birthYear === null ? '' : String(initial.birthYear));
  const [region, setRegion] = useState(short(initial.region));
  const [consent, setConsent] = useState(initial.statisticsConsent);
  const [saved, setSaved] = useState(false);
  const mutation = useMutation();
  const thisYear = new Date().getFullYear();
  const birthYear = year.trim() ? Number(year) : null;
  const yearError = birthYear !== null && (!Number.isInteger(birthYear) || birthYear < 1900 || birthYear > thisYear) ? `1900~${thisYear} 사이로 적어 주세요.` : undefined;
  const change = <T,>(set: (value: T) => void) => (value: T) => { set(value); setSaved(false); };
  return <View style={styles.box}>
    <Heading>토론 결과 통계</Heading>
    <Text style={styles.label}>성별</Text>
    <Row>{GENDERS.map(([value, label]) => <AppButton key={value} label={label} selected={gender === value} onPress={() => change(setGender)(gender === value ? null : value)} />)}</Row>
    <FormField label="출생 연도" value={year} onChangeText={change(setYear)} keyboardType="number-pad" maxLength={4} placeholder="예: 2003" error={yearError} />
    <Text style={styles.label}>사는 곳</Text>
    <Row>{REGIONS.map((value) => <AppButton key={value} label={value} selected={region === value} onPress={() => change(setRegion)(region === value ? null : value)} />)}</Row>
    <Pressable accessibilityRole="switch" {...checkedState(consent)} onPress={() => change(setConsent)(!consent)} style={styles.consent}>
      <View style={[styles.box2, consent && styles.box2On]}>{consent && <Text style={styles.check}>✓</Text>}</View>
      <Text style={styles.consentText}>결과 통계에 내 정보를 넣는 데 동의해요</Text>
    </Pressable>
    <ErrorNotice message={mutation.error} />
    {saved && <Notice>저장했어요.</Notice>}
    <AppButton label="통계 정보 저장" variant="primary" disabled={!!yearError} loading={mutation.pending}
      onPress={() => void mutation.run(() => gateway.saveDemographic!({ gender, birthYear, region, statisticsConsent: consent }), () => setSaved(true))} />
  </View>;
}

const styles = StyleSheet.create({
  box: { gap: AppSpacing.md, marginTop: AppSpacing.lg },
  label: { ...AppTypography.label, fontWeight: '700', color: AppColors.text },
  consent: { flexDirection: 'row', alignItems: 'center', gap: AppSpacing.sm, minHeight: 44 },
  box2: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: AppColors.border, alignItems: 'center', justifyContent: 'center' },
  box2On: { backgroundColor: AppColors.primary, borderColor: AppColors.primary },
  check: { color: AppColors.onPrimary, fontSize: 13, fontWeight: '700' },
  consentText: { ...AppTypography.body, color: AppColors.text, flex: 1 },
});
