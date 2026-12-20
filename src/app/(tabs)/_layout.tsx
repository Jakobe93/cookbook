import Feather from '@expo/vector-icons/Feather';
import { Redirect } from 'expo-router';
import { Text, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Tabs } from 'expo-router/js-tabs';
import { useApp, useTheme } from '@/lib/store';
import { useSession } from '@/lib/supabase';
import { F } from '@/lib/theme';
import type { IconName } from '@/components/ui';

// Our own label: the built-in one shrinks and clips the condensed font.
const label = (text: string) =>
  function TabLabel({ color }: { color: ColorValue }) {
    return <Text style={{ fontFamily: F.label, fontSize: 12, lineHeight: 16, letterSpacing: 1, color: color as string }}>{text}</Text>;
  };

const icon = (name: IconName) =>
  function TabIcon({ color }: { color: ColorValue }) {
    return <Feather name={name} size={22} color={color as string} />;
  };

export default function TabsLayout() {
  const { state } = useApp();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { session, ready } = useSession();
  // An account is required: no sign-in, back to the Welcome screen.
  if (!ready) return null;
  if (!session) return <Redirect href="/welcome" />;
  if (!state.onboarded) return <Redirect href="/onboarding" />;

  const listCount = state.list.filter((i) => !i.done).length;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.link,
        tabBarInactiveTintColor: c.muted,
        // Explicit height: the default 49px clips the condensed label font.
        tabBarStyle: { backgroundColor: c.nav, borderTopColor: c.navLine, height: 62 + insets.bottom, paddingTop: 6, paddingBottom: 8 + insets.bottom },
        sceneStyle: { backgroundColor: c.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'HOME', tabBarLabel: label('HOME'), tabBarIcon: icon('home') }} />
      <Tabs.Screen name="browse" options={{ title: 'RECIPES', tabBarLabel: label('RECIPES'), tabBarIcon: icon('book-open') }} />
      <Tabs.Screen name="plan" options={{ title: 'PLAN', tabBarLabel: label('PLAN'), tabBarIcon: icon('calendar') }} />
      <Tabs.Screen
        name="list"
        options={{ title: 'LIST', tabBarLabel: label('LIST'), tabBarIcon: icon('check-square'), tabBarBadge: listCount || undefined, tabBarBadgeStyle: { backgroundColor: c.accent, color: c.onAccent } }}
      />
      <Tabs.Screen name="settings" options={{ title: 'SETTINGS', tabBarLabel: label('SETTINGS'), tabBarIcon: icon('settings') }} />
    </Tabs>
  );
}
