/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

import { IS_DARK } from '@/features/settings/display-store';

export const Colors = {
  light: {
    text: '#000000',
    background: '#ffffff',
    backgroundElement: '#F0F0F3',
    backgroundSelected: '#E0E1E6',
    textSecondary: '#60646C',
  },
  dark: {
    text: '#ffffff',
    background: '#000000',
    backgroundElement: '#212225',
    backgroundSelected: '#2E3135',
    textSecondary: '#B0B4BA',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;


/**
 * 영업중 공통 UI 색상 (Figma 「영업중 UI 리디자인」 B안)
 * 색에는 뜻을 하나씩만 준다: 찬성 = 파랑 계열, 반대 = 붉은 계열, 유보 = 회색, 진행 중 = 초록.
 * 넓은 면에는 원색 대신 tint, 막대에는 bar, 글자에는 진한 색을 쓴다.
 * Expo 예제용 Colors/Spacing은 호환성을 위해 유지합니다.
 */
// 비교용: EXPO_PUBLIC_PALETTE=stall로 빌드하면 기본색을 아이콘의 남색으로, 작은 강조를 전구 노랑으로 바꾼다.
const STALL = process.env.EXPO_PUBLIC_PALETTE === 'stall';
const LIGHT = {
  primary: STALL ? '#1B2045' : '#16181C',
  onPrimary: '#FFFFFF',
  accent: STALL ? '#F4B41F' : '#16181C',
  accentSoft: STALL ? '#FFF3CC' : '#F4F5F7',
  background: '#FFFFFF',
  canvas: '#F4F5F7',
  surface: '#FFFFFF',
  soft: '#F4F5F7',
  hover: '#F8F9FA',
  text: '#16181C',
  textSecondary: '#6F7682',
  textFaint: '#A6ACB5',
  border: '#ECEEF1',
  open: '#12B76A',
  danger: '#B42318',
  dangerSoft: '#FBEDEC',
  alert: '#D9372B',
  scrim: 'rgba(22, 24, 28, 0.42)',
};
// 어두운 화면: 바탕은 거의 검정, 패널은 한 단계 밝은 회색. 기본 버튼은 밝은 색에 어두운 글자.
const DARK: typeof LIGHT = {
  primary: STALL ? '#C9CFF2' : '#F2F3F5',
  onPrimary: '#16181C',
  accent: STALL ? '#F4B41F' : '#F2F3F5',
  accentSoft: STALL ? '#3A3317' : '#24272C',
  background: '#121316',
  canvas: '#0B0C0E',
  surface: '#1A1C20',
  soft: '#24272C',
  hover: '#202328',
  text: '#F2F3F5',
  textSecondary: '#A3A9B3',
  textFaint: '#6B717B',
  border: '#2A2D33',
  open: '#32D583',
  danger: '#F97066',
  dangerSoft: '#3A1F1D',
  alert: '#F04438',
  scrim: 'rgba(0, 0, 0, 0.6)',
};
export const AppColors = IS_DARK ? DARK : LIGHT;
export const IsDark = IS_DARK;

export const StanceColors = IS_DARK ? {
  PRO: { text: '#8FA6EE', bar: '#4F64A8', tint: '#1E2436' },
  CON: { text: '#EE968E', bar: '#A85A53', tint: '#35211F' },
  NEUTRAL: { text: '#A3A9B3', bar: '#4A4F57', tint: '#24272C' },
} as const : {
  PRO: { text: '#4A65C0', bar: '#9DAEE0', tint: '#EDF0FA' },
  CON: { text: '#C95A52', bar: '#E6A9A3', tint: '#FAEEEC' },
  NEUTRAL: { text: '#7C828C', bar: '#D3D6DB', tint: '#F4F5F7' },
} as const;

export const AppSpacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20 } as const;
export const AppRadius = { button: 14, card: 18, bubble: 18, field: 14, control: 14 } as const;
// 누르는 칸(버튼·입력칸·탭·칩 격자)은 모두 같은 높이와 둥글기를 쓴다.
export const AppControl = { height: 52, radius: 14, chipHeight: 44 } as const;
export const AppLayout = { maxWidth: 720, touchTarget: 44, iconSize: 24 } as const;
export const AppTypography = {
  logo: { fontSize: 24, lineHeight: 30, fontWeight: '900', letterSpacing: -0.6 },
  display: { fontSize: 26, lineHeight: 34, fontWeight: '700', letterSpacing: -0.6 },
  title: { fontSize: 23, lineHeight: 31, fontWeight: '700', letterSpacing: -0.5 },
  number: { fontSize: 30, lineHeight: 34, fontWeight: '900', letterSpacing: -0.6 },
  heading: { fontSize: 18, lineHeight: 26, fontWeight: '700', letterSpacing: -0.3 },
  rowTitle: { fontSize: 17, lineHeight: 25, fontWeight: '700', letterSpacing: -0.2 },
  body: { fontSize: 15, lineHeight: 23, fontWeight: '400' },
  label: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
  caption: { fontSize: 13, lineHeight: 19, fontWeight: '400' },
  tab: { fontSize: 11, lineHeight: 16, fontWeight: '500' },
} as const;

export const AppSurfaces = {
  card: { backgroundColor: AppColors.surface, borderWidth: 1, borderColor: AppColors.border,
    borderRadius: AppRadius.card, padding: AppSpacing.lg, gap: AppSpacing.sm },
  button: { minHeight: 52, borderRadius: AppRadius.button, paddingHorizontal: AppSpacing.xl,
    borderWidth: 0, backgroundColor: AppColors.soft },
} as const;

// 넓은 화면(가로 태블릿·PC): 회색 바탕(canvas) 위에 흰 패널을 여러 개 놓는다.
export const WideLayout = { maxWidth: 1240, panelWidth: 340, mainMaxWidth: 760, gap: 20, sideNavWidth: 232, railWidth: 88 } as const;
export const PanelSurface = { backgroundColor: AppColors.surface, borderRadius: 20, padding: 24, gap: 12 } as const;
