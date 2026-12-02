import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { AppShell } from '@/components/app-shell';
import { AppColors, IsDark } from '@/constants/theme';
import { SessionProvider } from '@/features/session/session-provider';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <ThemeProvider value={IsDark ? { ...DarkTheme, colors: { ...DarkTheme.colors, background: AppColors.background, card: AppColors.background } } : DefaultTheme}>
      <SessionProvider>
        {/* 상태바 글자색은 설정한 밝기를 따른다. */}
        <StatusBar style={IsDark ? 'light' : 'dark'} />
        <AnimatedSplashOverlay />
        <AppShell>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="discussions/[id]" />
          <Stack.Screen name="discussions/create" />
          <Stack.Screen name="discussions/index" />
        </Stack>
        </AppShell>
      </SessionProvider>
    </ThemeProvider>
  );
}
