import { Platform } from 'react-native';
import { useWindowClass } from './use-window-class';

// PC·가로 태블릿(웹과 앱 모두)은 패널 배치를 쓴다. 앱은 위쪽 메뉴 대신 하단 탭바를 그대로 둔다.
export function useWide() {
  return useWindowClass() === 'expanded';
}

// 왼쪽 메뉴(레일·사이드바)를 보여 줄지. 세로 태블릿부터 보인다.
export function useSideNav(): 'rail' | 'sidebar' | null {
  const layout = useWindowClass();
  if (Platform.OS !== 'web' || layout === 'compact') return null;
  return layout === 'expanded' ? 'sidebar' : 'rail';
}

// 세로 태블릿(600~839). 휴대폰 화면을 늘리지 않고 두 열 배치를 쓴다(웹·앱 모두).
export function useTablet() {
  return useWindowClass() === 'medium';
}
