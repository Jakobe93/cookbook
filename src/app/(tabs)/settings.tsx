import Feather from '@expo/vector-icons/Feather';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Card, Chip, Divider, Label, Row, Screen, Segmented, Title, ToggleRow } from '@/components/ui';
import { pickBackup, shareBackup } from '@/lib/backup';
import { library } from '@/lib/library';
import { postalArea } from '@/lib/flyers';
import { SLOTS, WEEKDAYS } from '@/lib/plan';
import type { Routine } from '@/lib/prep';
import { allowReminders } from '@/lib/reminders';
import { useApp, useTheme, type PlanSettings, type Slot, type ThemeChoice, type Units } from '@/lib/store';
import { F } from '@/lib/theme';
import { currentBuild, currentVersion } from '@/lib/updates';
import { useUpdates } from '@/lib/useUpdates';
import { useAccount } from '@/lib/supabase';
import DonenessPicker from '@/components/DonenessPicker';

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

const clock = (m: number) => new Date(2000, 0, 1, 0, m).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' });

/** A time of day in 15-minute steps. */
function TimeStep({ label, value, onChange, min = 4 * 60, max = 23 * 60 }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number }) {
  const c = useTheme();
  const btn = (icon: 'minus' | 'plus', by: number, name: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${name}`} onPress={() => onChange(Math.min(max, Math.max(min, value + by)))} hitSlop={4}
      style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: c.field, opacity: pressed ? 0.6 : 1 })}>
      <Feather name={icon} size={16} color={c.text} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 8 }}>
      <Text style={{ flex: 1, fontFamily: F.body, fontSize: 15, color: c.body }}>{label}</Text>
      {btn('minus', -15, '15 minutes earlier')}
      <Text style={{ width: 82, textAlign: 'center', fontFamily: F.bodySemi, fontSize: 15, color: c.text }}>{clock(value)}</Text>
      {btn('plus', 15, '15 minutes later')}
    </View>
  );
}

function Inline({ children }: { children: ReactNode }) {
  return <View style={{ paddingHorizontal: 16, paddingBottom: 14, paddingTop: 2 }}>{children}</View>;
}

export default function Settings() {
  const c = useTheme();
  const { state, update, reset, restore } = useApp();
  const { result, checking, check, install } = useUpdates();
  const account = useAccount();
  const p = state.prefs;
  const setPrefs = (patch: Partial<typeof p>) => update((s) => ({ prefs: { ...s.prefs, ...patch } }));
  const ps = state.planSettings;
  const setPlan = (patch: Partial<PlanSettings>) => update((s) => ({ planSettings: { ...s.planSettings, ...patch } }));
  const [postal, setPostal] = useState(state.postal);
  const postalOk = postalArea(postal);
  const savePostal = () => {
    if (postalOk) update({ postal: postalOk });
    else setPostal(state.postal);
  };
  const rt = state.routine;
  const setRoutine = (patch: Partial<Routine>) => update((s) => ({ routine: { ...s.routine, ...patch } }));
  const toggleDay = (key: 'workDays' | 'busyDays', i: number) => setRoutine({ [key]: rt[key].includes(i) ? rt[key].filter((x) => x !== i) : [...rt[key], i].sort() });
  const toggleNudges = async (on: boolean) => {
    if (on && !(await allowReminders().catch(() => false))) {
      Alert.alert('Notifications are off', 'Turn on notifications for ReadyMade in your phone settings to get get-ahead reminders.');
      return;
    }
    setRoutine({ nudges: on });
  };
  const toggleSlot = (slot: Slot) => setPlan({ slots: ps.slots.includes(slot) ? ps.slots.filter((x) => x !== slot) : [...ps.slots, slot] });
  const toggleReminder = async (on: boolean) => {
    if (on && !(await allowReminders().catch(() => false))) {
      Alert.alert('Notifications are off', 'Turn on notifications for ReadyMade in your phone settings to get the grocery-day reminder.');
      return;
    }
    setPlan({ reminder: on });
  };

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

  const [backingUp, setBackingUp] = useState(false);
  const backup = async () => {
    setBackingUp(true);
    try {
      await shareBackup(state);
    } catch (e) {
      Alert.alert("Couldn't make the backup", e instanceof Error ? e.message : String(e));
    } finally {
      setBackingUp(false);
    }
  };
  const restoreFrom = async () => {
    try {
      const b = await pickBackup();
      if (!b) return;
      const when = b.made ? new Date(b.made).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' }) : 'an unknown date';
      Alert.alert('Restore this backup?', `Made ${when}: ${b.summary}.\n\nEverything ReadyMade has on this phone now is replaced by the backup.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Restore', style: 'destructive', onPress: () => { restore(b.state); Alert.alert('Restored', 'Your recipes, plans and settings are back.'); } },
      ]);
    } catch (e) {
      Alert.alert("Couldn't restore", e instanceof Error ? e.message : String(e));
    }
  };
  const loved = Object.values(state.ratings).filter((v) => v > 0).length;

  const confirm = (title: string, message: string, action: string, run: () => void) =>
    Alert.alert(title, message, [{ text: 'Cancel', style: 'cancel' }, { text: action, style: 'destructive', onPress: run }]);

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 22 }}>
        <View style={{ gap: 2 }}>
          <Label>{`ReadyMade ${currentVersion()} · build ${currentBuild()}`}</Label>
          <Title>Settings</Title>
        </View>

        <Section title="Account">
          <Row
            icon={account.premium ? 'star' : 'user'}
            title={account.session ? account.session.user.email ?? 'Signed in' : 'Sign in or create an account'}
            detail={account.session ? (account.premium ? 'Premium' : 'Free account') : 'For Premium. Everything else works without one.'}
            onPress={() => router.push('/account')}
          />
        </Section>

        <Section title="Your taste">
          <Row icon="sliders" title="Edit preferences" detail={prefSummary} onPress={() => router.push({ pathname: '/onboarding', params: { edit: '1' } })} />
          <Divider />
          <Row icon="bookmark" title="Saved recipes" detail={`${state.saved.length} saved`} onPress={() => router.push({ pathname: '/browse', params: { saved: '1' } })} />
          <Divider />
          <Row icon="check-square" title="Cooked and rated" detail={`${state.cooked.length} cooked · ${loved} loved. Loved dishes come up more in your plans.`} onPress={() => router.push('/history')} />
        </Section>

        <Section title="Pantry">
          <Row icon="archive" title="What I keep at home" detail={state.pantry.length ? `${state.pantry.length} items, left off weekly grocery lists` : 'Add what you always have, so weekly lists skip it'} onPress={() => router.push('/pantry')} />
          <Divider />
          <Row icon="search" title="What can I make?" detail="Recipes you're closest to making with your pantry" onPress={() => router.push({ pathname: '/pantry', params: { tab: 'make' } })} />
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
          <Divider />
          <Row icon="thermometer" title="Doneness" detail="Meat and fish temperatures in the steps" />
          <Inline>
            <DonenessPicker card={false} />
          </Inline>
        </Section>

        <Section title="Shopping">
          <Row icon="map-pin" title="Postal code" detail="Finds flyer prices near you, anywhere in Canada. Only the first three characters are used." />
          <Inline>
            <TextInput
              value={postal}
              onChangeText={setPostal}
              onBlur={savePostal}
              onSubmitEditing={savePostal}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={7}
              placeholder="P7C"
              placeholderTextColor={c.muted}
              accessibilityLabel="Postal code"
              style={{ minHeight: 48, borderRadius: 10, backgroundColor: c.field, borderWidth: 1, borderColor: postal && !postalOk ? c.danger : c.line, paddingHorizontal: 14, fontFamily: F.bodySemi, fontSize: 17, letterSpacing: 2, color: c.text }}
            />
            {postal && !postalOk ? <Text style={{ fontFamily: F.body, fontSize: 12, color: c.danger, marginTop: 6 }}>That isn&apos;t a Canadian postal code.</Text> : null}
          </Inline>
          {state.hiddenStores.length ? (
            <>
              <Divider />
              <Row icon="eye-off" title={`${state.hiddenStores.length} hidden ${state.hiddenStores.length === 1 ? 'store' : 'stores'}`} detail={`${state.hiddenStores.join(', ')}. Tap to show them all again.`} onPress={() => update({ hiddenStores: [] })} />
            </>
          ) : null}
        </Section>

        <Section title="Weekly plan">
          <Row icon="shopping-cart" title="Grocery day" detail="Your week starts on this day" />
          <Inline>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {WEEKDAYS.map((d, i) => <Chip key={d} label={d.slice(0, 3)} on={ps.groceryDay === i} onPress={() => setPlan({ groceryDay: i })} />)}
            </View>
          </Inline>
          <Divider />
          <Row icon="calendar" title="Meals to plan" />
          <Inline>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {SLOTS.map((s) => <Chip key={s.id} label={s.label} on={ps.slots.includes(s.id)} onPress={() => toggleSlot(s.id)} />)}
            </View>
          </Inline>
          {ps.slots.includes('lunch') ? (
            <>
              <Divider />
              <Row icon="briefcase" title="Lunches" detail="Work lunches on weekdays, or every day" />
              <Inline>
                <Segmented<'weekdays' | 'all'> options={[{ id: 'weekdays', label: 'Mon to Fri' }, { id: 'all', label: 'Every day' }]} value={ps.lunchDays} onChange={(lunchDays) => setPlan({ lunchDays })} />
              </Inline>
              {ps.slots.includes('dinner') ? (
                <>
                  <Divider />
                  <ToggleRow icon="package" title="Pack dinner leftovers for lunch" detail="Cooks one extra serving at dinner instead of a separate lunch" value={ps.leftoverLunch} onChange={(leftoverLunch) => setPlan({ leftoverLunch })} />
                </>
              ) : null}
            </>
          ) : null}
          {ps.slots.includes('dinner') ? (
            <>
              <Divider />
              <ToggleRow icon="layers" title="Add a side to dinners" detail="Picks a side that goes with each dinner, like roasted veg or rice" value={ps.dinnerSides} onChange={(dinnerSides) => setPlan({ dinnerSides })} />
            </>
          ) : null}
          <Divider />
          <ToggleRow icon="tag" title="Plan around this week's sales" detail="Leans toward meals whose ingredients are in a grocery flyer near your postal code" value={ps.useSales} onChange={(useSales) => setPlan({ useSales })} />
          <Divider />
          <Row icon="dollar-sign" title="Weekly grocery budget" detail="The plan steers toward cheaper meals to stay under it" />
          <Inline>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {[null, 75, 100, 125, 150, 200, 250].map((b) => <Chip key={String(b)} label={b ? `$${b}` : 'None'} on={ps.budget === b} onPress={() => setPlan({ budget: b })} />)}
            </View>
          </Inline>
          <Divider />
          <ToggleRow icon="bell" title="Grocery day reminder" detail={`The night before: plan your week. ${WEEKDAYS[ps.groceryDay]} at ${ps.reminderHour} a.m.: your list is ready.`} value={ps.reminder} onChange={toggleReminder} />
        </Section>

        <Section title="Your week">
          <Row icon="clock" title="Get ahead" detail="Thawing, marinating and chopping are timed to when you're home" onPress={() => router.push('/prep')} />
          <Divider />
          <Row icon="briefcase" title="Work days" detail="Days you're out. Jobs land before you leave or after you're home." />
          <Inline>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {WEEKDAYS.map((d, i) => <Chip key={d} label={d.slice(0, 3)} on={rt.workDays.includes(i)} onPress={() => toggleDay('workDays', i)} />)}
            </View>
          </Inline>
          <TimeStep label="Leave for work" value={rt.leave} onChange={(leave) => setRoutine({ leave })} />
          <TimeStep label="Home from work" value={rt.home} onChange={(home) => setRoutine({ home })} />
          <TimeStep label="Dinner time" value={rt.dinner} onChange={(dinner) => setRoutine({ dinner })} />
          <TimeStep label="Evening check" value={rt.evening} onChange={(evening) => setRoutine({ evening })} />
          <Divider />
          <Row icon="thermometer" title="Meat and fish" detail={rt.meat === 'fresh' ? 'Anything cooked after it would keep gets a "freeze it" reminder on grocery day, then a thaw reminder' : 'Every thaw is planned: a day in the fridge, at a time you\'re home'} />
          <Inline>
            <Segmented<Routine['meat']> options={[{ id: 'fresh', label: 'Bought fresh' }, { id: 'freezer', label: 'From the freezer' }]} value={rt.meat} onChange={(meat) => setRoutine({ meat })} />
          </Inline>
          <Divider />
          <ToggleRow icon="sunrise" title="Prep Day" detail="Do the week's make-ahead jobs in one go after the grocery run" value={rt.prepDay} onChange={(prepDay) => setRoutine({ prepDay })} />
          <Divider />
          <ToggleRow icon="bell" title="Get-ahead reminders" detail="A nudge at each prep time, plus a check on the day in case a thaw was missed" value={rt.nudges} onChange={toggleNudges} />
          <Divider />
          <ToggleRow icon="repeat" title="Cook once, eat twice" detail="Up to two dinners a week that are good again two nights later, cooked as one double batch" value={rt.planOvers} onChange={(planOvers) => setRoutine({ planOvers })} />
          <Divider />
          <Row icon="zap" title="Busy nights" detail="Dinner comes from your freezer stash, or takes 25 minutes or less" />
          <Inline>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {WEEKDAYS.map((d, i) => <Chip key={d} label={d.slice(0, 3)} on={rt.busyDays.includes(i)} onPress={() => toggleDay('busyDays', i)} />)}
            </View>
          </Inline>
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
          <Row icon="upload" title={backingUp ? 'Making backup…' : 'Back up to a file'} detail="Saves everything (recipes, plans, list, pantry, notes) as one file. Keep it in Google Drive or email it to yourself." onPress={backingUp ? undefined : backup}
            right={backingUp ? <ActivityIndicator color={c.link} /> : undefined} />
          <Divider />
          <Row icon="download" title="Restore from a backup" detail="Pick a ReadyMade backup file to bring everything back, for example after reinstalling" onPress={restoreFrom} />
          <Divider />
          <Row icon="trash" title="Clear grocery list" detail={`${state.list.length} items`} onPress={state.list.length ? () => confirm('Clear the grocery list?', 'Every item on your list will be removed.', 'Clear', () => update({ list: [] })) : undefined} />
          <Divider />
          <Row icon="rotate-ccw" title="Reset ReadyMade" detail="Erase everything on this phone: preferences, recipes, plans, list and notes" danger
            onPress={() => confirm('Reset ReadyMade?', 'This erases everything ReadyMade keeps on this phone. It cannot be undone unless you have a backup file.', 'Reset', () => { reset(); router.replace('/onboarding'); })} />
        </Section>

        <Section title="About">
          <Row icon="book" title="Recipe library" detail={`${library.length.toLocaleString()} dishes: meals, snacks, desserts, sides and drinks`} />
          <Divider />
          <Row icon="lock" title="Privacy" detail="Your preferences, plan, list, pantry, notes and saved recipes stay on this phone. Backups are files you save yourself. ReadyMade only sends out the update check and, for prices, your postal code area and ingredient names." />
          <Divider />
          <Row icon="tag" title="Prices" detail="Flyer prices from Flipp's flyer search; everyday prices from Walmart.ca. Per-serving costs on recipe cards are estimates." />
          <Divider />
          <Row icon="activity" title="Nutrition" detail="Per-serving estimates calculated from Health Canada's Canadian Nutrient File (2015), Open Government Licence – Canada." />
          <Divider />
          <Row icon="type" title="Fonts" detail="Barlow Condensed and DM Sans, SIL Open Font License" />
        </Section>
      </ScrollView>
    </Screen>
  );
}
