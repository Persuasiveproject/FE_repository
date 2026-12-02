import type { ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

type Props = Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children: ReactNode; scaleTo?: number };

// 누르는 동안만 살짝 흐려진다. 튕기거나 크기가 바뀌는 움직임은 넣지 않는다(2026-12-02 PM: 관성이 커서 산만함).
export function PressScale({ style, children, scaleTo, ...rest }: Props) {
  return <Pressable {...rest} style={({ pressed }) => [style, pressed && { opacity: 0.7 }]}>{children}</Pressable>;
}
