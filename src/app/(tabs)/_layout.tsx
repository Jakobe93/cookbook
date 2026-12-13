import Feather from '@expo/vector-icons/Feather';
import { Redirect } from 'expo-router';
import type { ColorValue } from 'react-native';
import { Tabs } from 'expo-router/js-tabs';
import { useApp, useTheme } from '@/lib/store';
import { F } from '@/lib/theme';
import type { IconName } from '@/components/ui';

const icon = (name: IconName) =>
  function TabIcon({ color }: { color: ColorValue }) {
    return <Feather name={name} size={22} color={color as string} />;
  };

export default function TabsLayout() {
  const { state } = useApp();
  const c = useTheme();
  if (!state.onboarded) return <Redirect href="/onboarding" />;

  const listCount = state.list.filter((i) => !i.done).length;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.link,
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: { backgroundColor: c.nav, borderTopColor: c.navLine },
        tabBarLabelStyle: { fontFamily: F.label, fontSize: 12, letterSpacing: 1 },
        sceneStyle: { backgroundColor: c.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'HOME', tabBarIcon: icon('home') }} />
      <Tabs.Screen name="browse" options={{ title: 'RECIPES', tabBarIcon: icon('book-open') }} />
      <Tabs.Screen
        name="list"
        options={{ title: 'LIST', tabBarIcon: icon('check-square'), tabBarBadge: listCount || undefined, tabBarBadgeStyle: { backgroundColor: c.accent, color: c.onAccent } }}
      />
      <Tabs.Screen name="settings" options={{ title: 'SETTINGS', tabBarIcon: icon('settings') }} />
    </Tabs>
  );
}
