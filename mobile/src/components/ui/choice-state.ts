import { type KeyDownEvent, Platform } from 'react-native';

// RN Web Pressable은 버튼 이외의 역할에서 Enter만 처리한다. 체크 상태는 개별 ARIA 속성으로 전달한다.
function onChoiceKey(event: KeyDownEvent, focusOnly: boolean) {
  const target = event.currentTarget;
  const { key, altKey, ctrlKey, metaKey, repeat } = event.nativeEvent;
  if (!(target instanceof HTMLElement) || event.defaultPrevented || altKey || ctrlKey || metaKey ||
      target.getAttribute('aria-disabled') === 'true') return;
  if (key === ' ') {
    event.preventDefault();
    if (!repeat) target.click();
    return;
  }
  const delta = key === 'ArrowRight' || key === 'ArrowDown' ? 1
    : key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 0;
  if (!delta) return;
  const role = target.getAttribute('role');
  if (role !== 'radio' && role !== 'tab') return;
  const group = target.closest(role === 'radio' ? '[role="radiogroup"]' : '[role="tablist"]');
  if (!group) return;
  const choices = Array.from(group.querySelectorAll<HTMLElement>(`[role="${role}"]:not([aria-disabled="true"])`));
  const index = choices.indexOf(target);
  if (index < 0) return;
  event.preventDefault();
  const next = choices[(index + delta + choices.length) % choices.length];
  next.focus();
  // 지역처럼 선택 즉시 닫히는 창에서는 방향키로 이동하고 Space/Enter로 확정한다.
  if (!focusOnly) next.click();
}

export function checkedState(checked: boolean | 'mixed', disabled?: boolean, focusOnly = false) {
  return {
    accessibilityState: { checked, disabled },
    ...(Platform.OS === 'web' && {
      'aria-checked': checked, onKeyDown: (event: KeyDownEvent) => onChoiceKey(event, focusOnly),
    }),
  };
}

export function tabState(selected: boolean) {
  return {
    accessibilityState: { selected },
    ...(Platform.OS === 'web' && {
      'aria-selected': selected, onKeyDown: (event: KeyDownEvent) => onChoiceKey(event, false),
    }),
  };
}
