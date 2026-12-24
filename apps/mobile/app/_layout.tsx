import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastBanner } from '@/components/ToastBanner';
import { configureNotificationsAsync } from '@/lib/notifications';
import { useTheme } from '@/lib/useTheme';
import { useAppStore } from '@/store/useAppStore';

export default function RootLayout() {
  const t = useTheme();
  const appearance = useAppStore((s) => s.appearance);

  useEffect(() => {
    configureNotificationsAsync().catch(() => {});
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style={appearance === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: t.bg },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="provider/[id]" />
        <Stack.Screen
          name="confirm"
          options={{
            presentation: 'modal',
          }}
        />
      </Stack>
      <ToastBanner />
    </SafeAreaProvider>
  );
}
