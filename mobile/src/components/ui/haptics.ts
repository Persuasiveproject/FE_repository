import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

// 짧은 진동. 웹(홈 화면 웹앱 포함)에는 진동이 없어 아무 일도 하지 않는다.
const native = Platform.OS !== 'web';
export const haptic = {
  select: () => { if (native) void Haptics.selectionAsync().catch(() => undefined); },
  tap: () => { if (native) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined); },
  success: () => { if (native) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined); },
};
