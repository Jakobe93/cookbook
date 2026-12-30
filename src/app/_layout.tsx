import { BarlowCondensed_600SemiBold } from '@expo-google-fonts/barlow-condensed/600SemiBold';
import { BarlowCondensed_700Bold } from '@expo-google-fonts/barlow-condensed/700Bold';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import { ShareIntentProvider, useShareIntentContext } from 'expo-share-intent';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { exitStyle, IntroSplash } from '@/components/IntroSplash';
import { AppProvider, useApp, useTheme } from '@/lib/store';
import { allJobs } from '@/lib/getAhead';
import { scheduleGroceryReminder, schedulePrep } from '@/lib/reminders';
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
    <ShareIntentProvider>
      <SafeAreaProvider>
        <AppProvider>
          <UpdateProvider>
            <Shell fontsReady={fontsLoaded || !!fontError} />
          </UpdateProvider>
        </AppProvider>
      </SafeAreaProvider>
    </ShareIntentProvider>
  );
}

function Shell({ fontsReady }: { fontsReady: boolean }) {
  const { ready, state } = useApp();
  const c = useTheme();
  const motion = state.reduceMotion ? 'fade' : 'slide_from_right';

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(c.bg).catch(() => {});
  }, [c.bg]);

  // The intro takes over from the native splash once the app is ready, and hides it.
  const [intro, setIntro] = useState(true);
  const exit = useRef(new Animated.Value(0)).current;
  const reveal = useMemo(() => exitStyle(exit), [exit]);

  // Keep the weekly grocery-day reminder in step with Settings.
  const { reminder, groceryDay, reminderHour } = state.planSettings;
  useEffect(() => {
    if (!ready) return;
    scheduleGroceryReminder(reminder, groceryDay, reminderHour).catch(() => {});
  }, [ready, reminder, groceryDay, reminderHour]);

  // Get-ahead reminders follow the plans, your routine and what's ticked off. Rescheduled only when
  // the moments themselves change.
  const { plans, planSettings, prefs, routine, prepDone } = state;
  const prepKey = useMemo(() => {
    const done = new Set(prepDone);
    const jobs = allJobs({ plans, planSettings, prefs, routine, prepDone }).filter((j) => !done.has(j.id));
    return JSON.stringify(jobs.map((j) => [j.id, j.when]));
  }, [plans, planSettings, prefs, routine, prepDone]);
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => {
      const done = new Set(prepDone);
      schedulePrep(allJobs({ plans, planSettings, prefs, routine, prepDone }).filter((j) => !done.has(j.id)), routine).catch(() => {});
    }, 1500);
    return () => clearTimeout(t);
  }, [ready, prepKey]); // eslint-disable-line react-hooks/exhaustive-deps -- prepKey covers the inputs

  // Tapping a reminder opens the plan or the list.
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const open = r.notification.request.content.data?.open;
      if (open === '/plan' || open === '/list' || open === '/prep') router.push(open);
      else if (typeof open === 'string' && /^\/cook\/[\w-]+$/.test(open)) router.push({ pathname: '/cook/[id]', params: { id: open.slice(6) } });
    });
    return () => sub.remove();
  }, []);

  // A link shared to ReadyMade from Chrome (or any app) opens the importer with it.
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntentContext();
  useEffect(() => {
    if (!ready || !fontsReady || !hasShareIntent) return;
    const url = shareIntent.webUrl ?? shareIntent.text?.match(/https?:\/\/\S+/)?.[0];
    resetShareIntent();
    if (url) router.push({ pathname: '/import', params: { url, auto: '1' } });
    else Alert.alert('No link found', 'Share a recipe page link to ReadyMade (in Chrome: ⋮ → Share → ReadyMade).');
  }, [ready, fontsReady, hasShareIntent, shareIntent, resetShareIntent]);

  if (!ready || !fontsReady) return null;

  return (
    <>
      <StatusBar style={c.dark ? 'light' : 'dark'} />
      <Animated.View style={[styles.app, intro && reveal]}>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: motion }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="onboarding" options={{ animation: 'fade', gestureEnabled: false }} />
          <Stack.Screen name="recipe/[id]" />
          <Stack.Screen name="prices" />
          <Stack.Screen name="import" />
          <Stack.Screen name="cook/[id]" options={{ animation: 'fade' }} />
          <Stack.Screen name="pantry" />
          <Stack.Screen name="history" />
          <Stack.Screen name="prep" />
          <Stack.Screen name="account" />
          <Stack.Screen name="first-week" options={{ animation: 'fade' }} />
          <Stack.Screen name="welcome" options={{ animation: 'fade', gestureEnabled: false }} />
        </Stack>
      </Animated.View>
      {intro && <IntroSplash dark={c.dark} reduceMotion={state.reduceMotion} exit={exit} onDone={() => setIntro(false)} />}
    </>
  );
}

const styles = StyleSheet.create({ app: { flex: 1 } });
