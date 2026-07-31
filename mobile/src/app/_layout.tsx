import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import { AuthProvider, useAuth } from '@/context/auth-context';
import { FontScaleProvider } from '@/context/font-scale-context';
import { ThemeSettingsProvider, useThemeSettings } from '@/context/theme-context';

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { checkingSession } = useAuth();

  useEffect(() => {
    if (!checkingSession) {
      SplashScreen.hideAsync();
    }
  }, [checkingSession]);

  if (checkingSession) {
    return null;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="login" />
      <Stack.Screen name="signup" />
      <Stack.Screen name="settings" options={{ presentation: 'card' }} />
    </Stack>
  );
}

function ThemedApp() {
  const { resolvedScheme } = useThemeSettings();
  return (
    <ThemeProvider value={resolvedScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AuthProvider>
        <RootNavigator />
      </AuthProvider>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <ThemeSettingsProvider>
      <FontScaleProvider>
        <ThemedApp />
      </FontScaleProvider>
    </ThemeSettingsProvider>
  );
}
