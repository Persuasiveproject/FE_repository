import { StyleSheet } from 'react-native';
import { ACTIVE_DISPLAY, FONT_FACTOR } from '@/features/settings/display-store';

// 모든 화면 스타일은 StyleSheet.create로 만든다. 만들 때 글자 크기와 화면 배율을 곱해 둔다.
// 이 파일은 앱 진입점(index.ts)에서 가장 먼저 불러와야 한다.
const screen = ACTIVE_DISPLAY.scale / 100;
const font = FONT_FACTOR[ACTIVE_DISPLAY.font] * screen;
const FONT_KEYS = new Set(['fontSize', 'lineHeight', 'letterSpacing']);
const LAYOUT_KEYS = new Set(['padding', 'paddingHorizontal', 'paddingVertical', 'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight',
  'margin', 'marginHorizontal', 'marginVertical', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight',
  'gap', 'rowGap', 'columnGap', 'width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight',
  'borderRadius', 'top', 'bottom', 'left', 'right']);

function scaleStyle(style: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(style)) {
    if (typeof value !== 'number') { out[key] = value; continue; }
    out[key] = FONT_KEYS.has(key) ? Math.round(value * font * 10) / 10 : LAYOUT_KEYS.has(key) ? Math.round(value * screen) : value;
  }
  return out;
}

if (screen !== 1 || font !== 1) {
  const create = StyleSheet.create.bind(StyleSheet);
  (StyleSheet as any).create = (styles: Record<string, Record<string, unknown>>) => {
    const scaled: Record<string, Record<string, unknown>> = {};
    for (const [name, style] of Object.entries(styles)) scaled[name] = style && typeof style === 'object' ? scaleStyle(style) : style;
    return create(scaled);
  };
}
