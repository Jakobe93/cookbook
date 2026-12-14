import { BarlowCondensed_600SemiBold } from '@expo-google-fonts/barlow-condensed/600SemiBold';
import { BarlowCondensed_700Bold } from '@expo-google-fonts/barlow-condensed/700Bold';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp, useTheme } from '@/lib/store';
import { scheduleGroceryReminder } from '@/lib/reminders';
import { UpdateProvider } from '@/lib/useUpdates';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    BarlowCondensed_600SemiBold,
    BarlowCondensed_700Bold,
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
  });
  return (
    <SafeAreaProvider>
      <AppProvider>
        <UpdateProvider>
          <Shell fontsReady={fontsLoaded || !!fontError} />
        </UpdateProvider>
      </AppProvider>
    </SafeAreaProvider>
  );
}

function Shell({ fontsReady }: { fontsReady: boolean }) {
  const { ready, state } = useApp();
  const c = useTheme();
  const motion = state.reduceMotion ? 'fade' : 'slide_from_right';

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(c.bg).catch(() => {});
  }, [c.bg]);

  useEffect(() => {
    if (ready && fontsReady) SplashScreen.hideAsync().catch(() => {});
  }, [ready, fontsReady]);

  // Keep the weekly grocery-day reminder in step with Settings.
  const { reminder, groceryDay, reminderHour } = state.planSettings;
  useEffect(() => {
    if (!ready) return;
    scheduleGroceryReminder(reminder, groceryDay, reminderHour).catch(() => {});
  }, [ready, reminder, groceryDay, reminderHour]);

  // Tapping a reminder opens the plan or the list.
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const open = r.notification.request.content.data?.open;
      if (open === '/plan' || open === '/list') router.push(open);
    });
    return () => sub.remove();
  }, []);

  if (!ready || !fontsReady) return null;

  return (
    <>
      <StatusBar style={c.dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: motion }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding" options={{ animation: 'fade', gestureEnabled: false }} />
        <Stack.Screen name="recipe/[id]" />
        <Stack.Screen name="prices" />
        <Stack.Screen name="import" />
      </Stack>
    </>
  );
}
