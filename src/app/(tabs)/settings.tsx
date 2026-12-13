import Feather from '@expo/vector-icons/Feather';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { Card, Chip, Divider, Label, Row, Screen, Segmented, Title, ToggleRow } from '@/components/ui';
import { library } from '@/lib/library';
import { STORES, useApp, useTheme, type ThemeChoice, type Units } from '@/lib/store';
import { F } from '@/lib/theme';
import { currentBuild, currentVersion } from '@/lib/updates';
import { useUpdates } from '@/lib/useUpdates';

const TIMES: { v: number | null; label: string }[] = [
  { v: 20, label: '20 min' }, { v: 30, label: '30 min' }, { v: 45, label: '45 min' }, { v: null, label: 'Any' },
];
const BUDGETS: { v: number | null; label: string }[] = [
  { v: 3, label: '$3' }, { v: 5, label: '$5' }, { v: 8, label: '$8' }, { v: null, label: 'Any' },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Label style={{ paddingHorizontal: 4 }}>{title}</Label>
      <Card style={{ overflow: 'hidden' }}>{children}</Card>
    </View>
  );
}

function Inline({ children }: { children: ReactNode }) {
  return <View style={{ paddingHorizontal: 16, paddingBottom: 14, paddingTop: 2 }}>{children}</View>;
}

export default function Settings() {
  const c = useTheme();
  const { state, update, reset } = useApp();
  const { result, checking, check, install } = useUpdates();
  const p = state.prefs;
  const setPrefs = (patch: Partial<typeof p>) => update((s) => ({ prefs: { ...s.prefs, ...patch } }));

  const prefSummary = [
    p.diets.length ? p.diets.join(', ') : 'No diet limits',
    p.proteins.length ? `${p.proteins.length} proteins` : 'All proteins',
    p.styles.length ? `${p.styles.length} favourite styles` : null,
  ].filter(Boolean).join(' · ');

  const updateDetail =
    checking ? 'Checking…'
      : result?.status === 'available' ? `${result.title} is ready`
        : result?.status === 'current' ? "You're on the latest build"
          : result?.status === 'error' ? result.message
            : state.lastUpdateCheck ? `Last checked ${new Date(state.lastUpdateCheck).toLocaleString()}` : 'Not checked yet';

  const confirm = (title: string, message: string, action: string, run: () => void) =>
    Alert.alert(title, message, [{ text: 'Cancel', style: 'cancel' }, { text: action, style: 'destructive', onPress: run }]);

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 22 }}>
        <View style={{ gap: 2 }}>
          <Label>{`Mise ${currentVersion()} · build ${currentBuild()}`}</Label>
          <Title>Settings</Title>
        </View>

        <Section title="Your taste">
          <Row icon="sliders" title="Edit preferences" detail={prefSummary} onPress={() => router.push({ pathname: '/onboarding', params: { edit: '1' } })} />
          <Divider />
          <Row icon="bookmark" title="Saved recipes" detail={`${state.saved.length} saved`} onPress={() => router.push({ pathname: '/browse', params: { saved: '1' } })} />
        </Section>

        <Section title="Your kitchen">
          <Row
            icon="users"
            title="Cooking for"
            detail="Sets the default servings"
            right={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Pressable accessibilityLabel="Fewer people" onPress={() => setPrefs({ household: Math.max(1, p.household - 1) })} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                  <Feather name="minus" size={18} color={c.text} />
                </Pressable>
                <Text style={{ fontFamily: F.display, fontSize: 20, color: c.text, minWidth: 24, textAlign: 'center' }}>{p.household}</Text>
                <Pressable accessibilityLabel="More people" onPress={() => setPrefs({ household: Math.min(12, p.household + 1) })} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                  <Feather name="plus" size={18} color={c.link} />
                </Pressable>
              </View>
            }
          />
          <Divider />
          <Row icon="clock" title="Weeknight cooking time" detail="Longest you want to spend" />
          <Inline>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {TIMES.map((t) => <Chip key={t.label} label={t.label} on={p.maxMinutes === t.v} onPress={() => setPrefs({ maxMinutes: t.v })} />)}
            </View>
          </Inline>
          <Divider />
          <Row icon="dollar-sign" title="Budget per serving" detail="Hide dishes above this" />
          <Inline>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {BUDGETS.map((b) => <Chip key={b.label} label={b.label} on={p.budget === b.v} onPress={() => setPrefs({ budget: b.v })} />)}
            </View>
          </Inline>
          <Divider />
          <Row icon="activity" title="Units" />
          <Inline>
            <Segmented<Units> options={[{ id: 'metric', label: 'Metric' }, { id: 'imperial', label: 'Imperial' }]} value={state.units} onChange={(units) => update({ units })} />
          </Inline>
        </Section>

        <Section title="Stores">
          {STORES.map((s, i) => (
            <View key={s}>
              {i ? <Divider /> : null}
              <ToggleRow icon="shopping-bag" title={s} value={state.stores.includes(s)}
                onChange={(on) => update((st) => ({ stores: on ? [...st.stores, s] : st.stores.filter((x) => x !== s) }))} />
            </View>
          ))}
        </Section>

        <Section title="Appearance">
          <Row icon="moon" title="Theme" detail="Dark is the Studio Kit look, light is warm off-white" />
          <Inline>
            <Segmented<ThemeChoice> options={[{ id: 'system', label: 'System' }, { id: 'dark', label: 'Dark' }, { id: 'light', label: 'Light' }]} value={state.theme} onChange={(theme) => update({ theme })} />
          </Inline>
          <Divider />
          <ToggleRow icon="wind" title="Reduce motion" detail="Fade between screens instead of sliding" value={state.reduceMotion} onChange={(reduceMotion) => update({ reduceMotion })} />
        </Section>

        <Section title="Updates">
          <Row
            icon={result?.status === 'available' ? 'download' : 'refresh-cw'}
            title={result?.status === 'available' ? 'Download update' : 'Check for updates'}
            detail={updateDetail}
            onPress={checking ? undefined : result?.status === 'available' ? install : check}
            right={checking ? <ActivityIndicator color={c.link} /> : undefined}
          />
          {result?.status === 'available' && result.notes ? (
            <Inline><Text style={{ fontFamily: F.body, fontSize: 13, lineHeight: 19, color: c.body }}>{result.notes}</Text></Inline>
          ) : null}
          <Divider />
          <ToggleRow icon="bell" title="Check when the app opens" detail="At most twice a day" value={state.autoUpdateCheck} onChange={(autoUpdateCheck) => update({ autoUpdateCheck })} />
          <Divider />
          <Row icon="info" title="This version" detail={`${currentVersion()} (build ${currentBuild()})`} />
        </Section>

        <Section title="Your data">
          <Row icon="trash" title="Clear grocery list" detail={`${state.list.length} items`} onPress={state.list.length ? () => confirm('Clear the grocery list?', 'Every item on your list will be removed.', 'Clear', () => update({ list: [] })) : undefined} />
          <Divider />
          <Row icon="rotate-ccw" title="Reset Mise" detail="Erase preferences, saved recipes and your list" danger
            onPress={() => confirm('Reset Mise?', 'This erases your preferences, saved recipes and grocery list from this phone. It cannot be undone.', 'Reset', () => { reset(); router.replace('/onboarding'); })} />
        </Section>

        <Section title="About">
          <Row icon="book" title="Recipe library" detail={`${library.length.toLocaleString()} dishes: meals, snacks, desserts, sides and drinks`} />
          <Divider />
          <Row icon="lock" title="Privacy" detail="Your preferences, list and saved recipes stay on this phone. The only thing Mise sends out is the update check." />
          <Divider />
          <Row icon="type" title="Fonts" detail="Barlow Condensed and DM Sans, SIL Open Font License" />
        </Section>
      </ScrollView>
    </Screen>
  );
}
