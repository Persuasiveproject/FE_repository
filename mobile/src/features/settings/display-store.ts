import { reloadAppAsync } from 'expo';
import { Appearance, Platform } from 'react-native';

// 글꼴 크기·화면 배율은 서버에 저장할 곳이 없어 기기에 저장한다.
// 화면 스타일은 앱이 시작될 때 한 번 만들어지므로, 값을 바꾸면 저장한 뒤 앱(웹은 페이지)을 바로 다시 연다.
export type FontSize = 'sm' | 'md' | 'lg' | 'xl';
export type ScreenScale = 90 | 100 | 110 | 125;
export type ColorMode = 'system' | 'light' | 'dark';
export type Display = { font: FontSize; scale: ScreenScale; mode: ColorMode };

export const FONT_FACTOR: Record<FontSize, number> = { sm: 0.92, md: 1, lg: 1.12, xl: 1.25 };
export const FONT_LABEL: Record<FontSize, string> = { sm: '작게', md: '보통', lg: '크게', xl: '아주 크게' };
export const SCALES: ScreenScale[] = [90, 100, 110, 125];
export const MODE_LABEL: Record<ColorMode, string> = { system: '기기 설정', light: '밝게', dark: '어둡게' };
export const DEFAULT_DISPLAY: Display = { font: 'md', scale: 100, mode: 'system' };

const KEY = 'yeongeopjung.display.v1';

function parse(raw: string | null | undefined): Display {
  try {
    const value = JSON.parse(raw ?? '');
    const font = (['sm', 'md', 'lg', 'xl'] as const).find((item) => item === value?.font) ?? 'md';
    const scale = SCALES.find((item) => item === value?.scale) ?? 100;
    const mode = (['system', 'light', 'dark'] as const).find((item) => item === value?.mode) ?? 'system';
    return { font, scale, mode };
  } catch { return DEFAULT_DISPLAY; }
}

// 네이티브 파일 모듈은 앱에서만 불러온다(웹 번들에 넣지 않음).
function nativeFile() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
  return new File(Paths.document, 'display.json');
}

export function readDisplay(): Display {
  try {
    if (Platform.OS === 'web') return parse(typeof window !== 'undefined' ? window.localStorage?.getItem(KEY) : null);
    const file = nativeFile();
    return file.exists ? parse(file.textSync()) : DEFAULT_DISPLAY;
  } catch { return DEFAULT_DISPLAY; }
}

/** 저장하고 바로 다시 연다(릴리스 APK에서도 동작하는 expo의 reloadAppAsync). */
export async function saveDisplay(next: Display): Promise<void> {
  const text = JSON.stringify(next);
  if (Platform.OS === 'web') {
    window.localStorage?.setItem(KEY, text);
    window.location.reload();
    return;
  }
  const file = nativeFile();
  if (!file.exists) file.create();
  file.writeSync(text);
  await reloadAppAsync('display settings changed');
}

/** 앱을 시작할 때 읽은 값. 스타일은 이 값으로 만들어진다. */
export const ACTIVE_DISPLAY = readDisplay();

/** 이번 실행에서 쓰는 밝기. 기기 설정을 따를 때는 시작할 때의 기기 값을 쓴다. */
export const IS_DARK = ACTIVE_DISPLAY.mode === 'dark' || (ACTIVE_DISPLAY.mode === 'system' && Appearance.getColorScheme() === 'dark');
