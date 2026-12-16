import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { AppColors } from '@/constants/theme';

// Figma B안과 같은 선 아이콘(24 그리드, 둥근 끝). 도형을 회전해 만들지 않고 경로를 그대로 쓴다.
export type IconName = 'home' | 'search' | 'chat' | 'plus' | 'user' | 'bell' | 'back' | 'right' | 'down' | 'up' | 'spark' | 'reply' | 'close' | 'send' | 'check' | 'bookmark' | 'chevronUp' | 'arrowUp' | 'arrowDown' | 'trend' | 'more' | 'gear' | 'phone' | 'kakao' | 'shop';

export function Icon({ name, size = 24, color = AppColors.text, strokeWidth = 1.8, filled = false }: { name: IconName; size?: number; color?: string; strokeWidth?: number; filled?: boolean }) {
  const p = { stroke: color, strokeWidth, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: filled ? color : 'none' };
  return <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
    {name === 'shop' && <Path {...p} d="M4.5 8h15l1 12a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1zM8.5 10V6a3.5 3.5 0 0 1 7 0v4" />}
    {name === 'home' && <Path {...p} d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z" />}
    {name === 'search' && <><Circle {...p} cx={11} cy={11} r={7} /><Path {...p} d="m20 20-3.6-3.6" /></>}
    {name === 'chat' && <Path {...p} d="M20.5 12a8.5 8.5 0 0 1-12.3 7.6L3.5 20.5l1-4.4A8.5 8.5 0 1 1 20.5 12z" />}
    {name === 'plus' && <><Rect {...p} x={3.5} y={3.5} width={17} height={17} rx={5} /><Path {...p} d="M12 8v8M8 12h8" /></>}
    {name === 'user' && <><Circle {...p} cx={12} cy={8} r={4} /><Path {...p} d="M4 21c1.6-4 4.6-6 8-6s6.4 2 8 6" /></>}
    {name === 'bell' && <><Path {...p} d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 2h-15z" /><Path {...p} d="M10 20.5a2 2 0 0 0 4 0" /></>}
    {name === 'back' && <Path {...p} d="m15 5-7 7 7 7" />}
    {name === 'right' && <Path {...p} d="m9 5 7 7-7 7" />}
    {name === 'down' && <Path {...p} d="m6 9 6 6 6-6" />}
    {name === 'up' && <Path {...p} d="M12 5 19 13h-4.5v6h-5v-6H5z" />}
    {name === 'spark' && <Path {...p} d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />}
    {name === 'reply' && <><Path {...p} d="M9 14 4 9l5-5" /><Path {...p} d="M4 9h10a6 6 0 0 1 6 6v4" /></>}
    {name === 'close' && <Path {...p} d="M6 6l12 12M18 6 6 18" />}
    {name === 'send' && <Path {...p} d="M4 12 20 4l-5 16-3-7z" />}
    {name === 'bookmark' && <Path {...p} d="M6.5 3.5h11v17L12 16.5l-5.5 4z" />}
    {name === 'chevronUp' && <Path {...p} d="m6 15 6-6 6 6" />}
    {name === 'arrowUp' && <Path {...p} d="M12 19V5M6 11l6-6 6 6" />}
    {name === 'arrowDown' && <Path {...p} d="M12 5v14M6 13l6 6 6-6" />}
    {name === 'trend' && <Path {...p} d="M3.5 17.5 9 12l4 4 7.5-8.5M15 7.5h5.5V13" />}
    {name === 'more' && <><Circle cx={5.5} cy={12} r={1.6} fill={color} /><Circle cx={12} cy={12} r={1.6} fill={color} /><Circle cx={18.5} cy={12} r={1.6} fill={color} /></>}
    {name === 'gear' && <><Circle {...p} cx={12} cy={12} r={3} /><Path {...p} d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" /></>}
    {name === 'phone' && <><Rect {...p} x={6.5} y={2.5} width={11} height={19} rx={2.5} /><Path {...p} d="M10.5 18.5h3" /></>}
    {name === 'kakao' && <Path fill={color} d="M12 3.5C6.8 3.5 2.6 6.8 2.6 10.9c0 2.6 1.7 4.9 4.3 6.2l-1.1 4 4.4-2.9c.6.1 1.2.1 1.8.1 5.2 0 9.4-3.3 9.4-7.4S17.2 3.5 12 3.5z" />}
    {name === 'check' && <Path {...p} d="M5 12.5 10 17.5 19 7" />}
  </Svg>;
}
