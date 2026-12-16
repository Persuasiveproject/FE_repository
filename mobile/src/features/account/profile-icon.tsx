import Svg, { Circle, Path } from 'react-native-svg';
import { Icon } from '@/components/ui/icon';
import { AppColors } from '@/constants/theme';
import type { IconCode } from '@/services/shop';

// Match the app's rounded line icons; none of the profile artwork appears on anonymous posts.
export function ProfileIcon({ code, size = 26 }: { code?: IconCode | null; size?: number }) {
  if (!code) return <Icon name="user" size={size} />;
  const ink = { stroke: AppColors.text, strokeWidth: 1.65, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return <Svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
    {code === 'bubble' && <>
      <Path {...ink} d="M28.5 14.5C28.5 21 23 26 16 26q-2.8 0-5-1L4 28l1.8-6.7A11.2 11.2 0 0 1 3.5 14.5C3.5 8 9 3 16 3S28.5 8 28.5 14.5Z" />
      <Circle cx={11.5} cy={13} r={1.4} fill={AppColors.text} /><Circle cx={20.5} cy={13} r={1.4} fill={AppColors.text} />
      <Path {...ink} d="M12 17q4 5 8 0" />
    </>}
    {code === 'bulb' && <>
      <Path {...ink} d="M12 23c0-4-5.5-5-5.5-11a9.5 9.5 0 0 1 19 0c0 6-5.5 7-5.5 11ZM12 26h8m-6 3h4M16 23v-7l-3-3m3 3 3-3M2 11h1m26 0h1M4 4l1 1m22 0 1-1" />
    </>}
    {code === 'stall' && <>
      <Path {...ink} d="M5.5 13v14h21V13M2.5 11 6 4h20l3.5 7M2.5 11a4.5 4 0 0 0 9 0 4.5 4 0 0 0 9 0 4.5 4 0 0 0 9 0M11.5 11 13 4m7.5 7L19 4M11 27v-8h6v8m3-8h3v3h-3z" />
    </>}
  </Svg>;
}
