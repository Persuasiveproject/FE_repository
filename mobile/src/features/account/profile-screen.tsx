import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { ChipGrid } from '@/components/ui/chip-grid';
import { haptic } from '@/components/ui/haptics';
import { PressScale } from '@/components/ui/press-scale';
import { Segmented } from '@/components/ui/segmented';
import { Sheet } from '@/components/ui/sheet';
import { Page } from '@/components/page';
import { RequireSession } from '@/components/require-session';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { ErrorNotice, Notice } from '@/components/ui/content-blocks';
import { FormField } from '@/components/ui/form-field';
import { Icon } from '@/components/ui/icon';
import { AppColors, AppControl, AppSpacing, AppTypography } from '@/constants/theme';
import { CREATE_CATEGORIES, validateProfile } from '@/features/core/rules';
import { useSession } from '@/features/session/session-provider';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { useMutation } from '@/hooks/use-mutation';
import { dataSource, gateway } from '@/services/gateway';
import { getPublicCategories } from '@/services/public-api';
import type { Demographic } from '@/types/core';

const MAX_INTERESTS = 5;
const GENDERS = [['F', '여성'], ['M', '남성'], ['OTHER', '기타']] as const;
// 서버(accounts/demographics.py REGIONS)와 같은 17개 시·도. 짧은 이름으로 보내면 서버가 정식 이름으로 저장한다.
const REGIONS = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주'];
const FULL: Record<string, string> = { 서울: '서울특별시', 부산: '부산광역시', 대구: '대구광역시', 인천: '인천광역시', 광주: '광주광역시', 대전: '대전광역시',
  울산: '울산광역시', 세종: '세종특별자치시', 경기: '경기도', 강원: '강원특별자치도', 충북: '충청북도', 충남: '충청남도', 전북: '전북특별자치도',
  전남: '전라남도', 경북: '경상북도', 경남: '경상남도', 제주: '제주특별자치도' };
const short = (region: string | null) => region === null ? null : REGIONS.find((key) => key === region || FULL[key] === region) ?? null;
const EMPTY_DEMOGRAPHIC: Demographic = { gender: null, birthYear: null, region: null, statisticsConsent: false };

export default function ProfileScreen() {
  // 서버 주제 목록으로 고른다. 예전 고정 목록을 쓰면 이미 고른 주제가 안 보인 채 5개 한도를 차지하고 저장 검사도 실패했다.
  const loader = useCallback(async () => {
    const [categories, demographic] = await Promise.all([
      dataSource === 'api' ? getPublicCategories().then((items) => items.map((item) => item.name)) : Promise.resolve([...CREATE_CATEGORIES]),
      gateway.getDemographic ? gateway.getDemographic().catch(() => EMPTY_DEMOGRAPHIC) : Promise.resolve(null),
    ]);
    return { categories, demographic };
  }, []);
  const { resource, reload } = useFocusResource(loader);
  return <RequireSession><ResourceContent resource={resource} reload={reload}>{(data) => <ProfileForm {...data} />}</ResourceContent></RequireSession>;
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return <View style={styles.card}><Text accessibilityRole="header" style={styles.cardTitle}>{title}</Text>{children}</View>;
}

function ProfileForm({ categories, demographic }: { categories: string[]; demographic: Demographic | null }) {
  const { profile, refresh } = useSession();
  const [nickname, setNickname] = useState(profile?.nickname ?? '');
  const [interests, setInterests] = useState((profile?.interests ?? []).filter((item) => categories.includes(item)));
  const [stats, setStats] = useState(demographic ? { ...demographic, region: short(demographic.region) } : null);
  const [sheet, setSheet] = useState<'year' | 'region' | null>(null);
  const [saved, setSaved] = useState(false);
  const mutation = useMutation();
  const invalid = validateProfile({ nickname, interests, termsAccepted: true, privacyAccepted: true }, categories);
  const touch = () => setSaved(false);
  const toggle = (category: string) => { touch(); setInterests((current) => current.includes(category) ? current.filter((item) => item !== category) : current.length < MAX_INTERESTS ? [...current, category] : current); };
  const patchStats = (next: Partial<Demographic>) => { touch(); setStats((current) => current ? { ...current, ...next } : current); };
  // 저장 버튼은 하나: 기본 정보와 통계 정보를 함께 저장한다.
  const save = () => void mutation.run(async () => {
    await gateway.updateProfile({ nickname, interests });
    if (stats && gateway.saveDemographic) await gateway.saveDemographic(stats);
    await refresh();
  }, () => setSaved(true));
  const footer = <>
    <ErrorNotice message={mutation.error || (nickname.trim() ? invalid ?? '' : '')} />
    {saved && <Notice>저장했어요.</Notice>}
    <AppButton label="변경 내용 저장" variant="primary" disabled={!!invalid} loading={mutation.pending} onPress={save} />
  </>;
  return <Page title="프로필 수정" footer={footer}>
    <Card title="기본 정보">
      <FormField label="닉네임" value={nickname} onChangeText={(value) => { setNickname(value); touch(); }} maxLength={20} counter />
    </Card>
    <Card title={`관심 주제 ${interests.length}/${MAX_INTERESTS}`}>
      <ChipGrid items={categories} selected={interests} onToggle={toggle} isDisabled={() => interests.length >= MAX_INTERESTS} />
    </Card>
    {stats && <Card title="토론 결과 통계">
      <Segmented value={stats.gender ?? 'NONE'} onChange={(value) => patchStats({ gender: value === 'NONE' ? null : value as Demographic['gender'] })}
        options={[{ value: 'NONE', label: '선택 안 함' }, ...GENDERS.map(([value, label]) => ({ value, label }))]} />
      <SelectRow label="출생 연도" value={stats.birthYear ? `${stats.birthYear}년` : '선택 안 함'} onPress={() => setSheet('year')} />
      <SelectRow label="사는 곳" value={stats.region ?? '선택 안 함'} onPress={() => setSheet('region')} />
      <Pressable accessibilityRole="switch" accessibilityState={{ checked: stats.statisticsConsent }} onPress={() => patchStats({ statisticsConsent: !stats.statisticsConsent })} style={styles.consent}>
        <View style={[styles.box, stats.statisticsConsent && styles.boxOn]}>{stats.statisticsConsent && <Icon name="check" size={14} color="#FFFFFF" strokeWidth={3} />}</View>
        <Text style={styles.consentText}>결과 통계에 내 정보를 넣는 데 동의해요</Text>
      </Pressable>
    </Card>}
    {stats && <YearSheet visible={sheet === 'year'} value={stats.birthYear} onClose={() => setSheet(null)} onPick={(year) => { patchStats({ birthYear: year }); setSheet(null); }} />}
    {stats && <Sheet visible={sheet === 'region'} title="사는 곳" onClose={() => setSheet(null)}>
      <View style={styles.list}>
        {[null, ...REGIONS].map((region) => { const on = stats.region === region;
          return <Pressable key={region ?? 'none'} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => { patchStats({ region }); setSheet(null); }} style={styles.listRow}>
            <Text style={[styles.listText, on && styles.listTextOn]}>{region ? FULL[region] : '선택 안 함'}</Text>
            {on && <Icon name="check" size={20} color={AppColors.text} strokeWidth={2.4} />}
          </Pressable>; })}
      </View>
    </Sheet>}
  </Page>;
}

function SelectRow({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  return <PressScale accessibilityRole="button" accessibilityLabel={`${label}, ${value}`} onPress={onPress} style={styles.select}>
    <Text style={styles.selectLabel}>{label}</Text><Text style={styles.selectValue}>{value}</Text><Icon name="down" size={18} color={AppColors.textSecondary} />
  </PressScale>;
}

// 출생 연도: 위아래로 굴리는 휠. 가운데 줄이 고른 값이고, 처음에는 고른 해(없으면 2000년)에 맞춰 연다.
const ROW = 48;
function YearSheet({ visible, value, onClose, onPick }: { visible: boolean; value: number | null; onClose: () => void; onPick: (year: number | null) => void }) {
  const thisYear = new Date().getFullYear();
  const years: (number | null)[] = [null, ...Array.from({ length: thisYear - 10 - 1940 + 1 }, (_, i) => thisYear - 10 - i)];
  const startIndex = Math.max(0, years.indexOf(value ?? 2000));
  const [index, setIndex] = useState(startIndex);
  const ref = useRef<ScrollViewInstance>(null);
  return <Sheet visible={visible} title="출생 연도" onClose={onClose}
    footer={<AppButton label="확인" variant="primary" onPress={() => onPick(years[index] ?? null)} />}>
    <View style={styles.wheel}>
      <View pointerEvents="none" style={styles.wheelBand} />
      <ScrollView ref={ref} showsVerticalScrollIndicator={false} snapToInterval={ROW} decelerationRate="fast" nestedScrollEnabled
        onLayout={() => ref.current?.scrollTo({ y: startIndex * ROW, animated: false })}
        onScroll={(event) => { const next = Math.min(years.length - 1, Math.max(0, Math.round(event.nativeEvent.contentOffset.y / ROW))); if (next !== index) { haptic.select(); setIndex(next); } }}
        scrollEventThrottle={16} contentContainerStyle={{ paddingVertical: ROW * 2 }} style={Platform.OS === 'web' ? styles.wheelWeb : undefined}>
        {years.map((year, i) => <Pressable key={year ?? 'none'} onPress={() => ref.current?.scrollTo({ y: i * ROW, animated: true })} style={[styles.wheelRow, Platform.OS === 'web' && styles.wheelSnap]}>
          <Text style={[styles.wheelText, i === index && styles.wheelTextOn, Math.abs(i - index) >= 2 && styles.wheelFar]}>{year ? `${year}년` : '선택 안 함'}</Text>
        </Pressable>)}
      </ScrollView>
    </View>
  </Sheet>;
}

const styles = StyleSheet.create({
  card: { gap: AppSpacing.md, padding: AppSpacing.lg, borderRadius: 18, borderWidth: 1, borderColor: AppColors.border },
  cardTitle: { ...AppTypography.heading, fontSize: 17, color: AppColors.text },
  select: { flexDirection: 'row', alignItems: 'center', gap: AppSpacing.sm, minHeight: AppControl.height, paddingHorizontal: AppSpacing.lg, borderRadius: AppControl.radius, backgroundColor: AppColors.soft },
  selectLabel: { ...AppTypography.label, fontSize: 14, color: AppColors.text, flex: 1 },
  selectValue: { ...AppTypography.body, fontSize: 14, color: AppColors.textSecondary },
  consent: { flexDirection: 'row', alignItems: 'center', gap: AppSpacing.sm, minHeight: 44 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: AppColors.textFaint, alignItems: 'center', justifyContent: 'center', backgroundColor: AppColors.surface },
  boxOn: { backgroundColor: AppColors.primary, borderColor: AppColors.primary },
  consentText: { ...AppTypography.body, fontSize: 14, color: AppColors.text, flex: 1 },
  list: { gap: 0 },
  listRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, borderBottomWidth: 1, borderBottomColor: AppColors.border },
  listText: { ...AppTypography.body, color: AppColors.textSecondary },
  listTextOn: { color: AppColors.text, fontWeight: '800' },
  wheel: { height: ROW * 5, overflow: 'hidden' },
  wheelBand: { position: 'absolute', left: 0, right: 0, top: ROW * 2, height: ROW, borderRadius: AppControl.radius, backgroundColor: AppColors.soft },
  wheelWeb: { scrollSnapType: 'y mandatory' } as object,
  wheelSnap: { scrollSnapAlign: 'center' } as object,
  wheelRow: { height: ROW, alignItems: 'center', justifyContent: 'center' },
  wheelText: { ...AppTypography.body, fontSize: 18, color: AppColors.textSecondary },
  wheelTextOn: { fontSize: 22, fontWeight: '800', color: AppColors.text },
  wheelFar: { opacity: 0.4 },
});
