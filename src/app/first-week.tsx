import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import DishArt from '@/components/DishArt';
import { Body, Button, Screen, Title } from '@/components/ui';
import { photos } from '@/data/photos';
import { getDish, type Dish } from '@/lib/library';
import { emptyWeek, fillWeek, parseDay, planFor, putPlan, tasteOf, weekCost, weekStart } from '@/lib/plan';
import { useApp, useTheme, type WeekPlan } from '@/lib/store';
import { useSession } from '@/lib/supabase';
import { F } from '@/lib/theme';

const MARK = { dark: require('../../assets/brand/mark-dark.png'), light: require('../../assets/brand/mark-light.png') };
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** How the dinners are laid out: tiles per row, by relative width. */
const ROWS = [{ h: 150, w: [1.5, 1] }, { h: 128, w: [1, 1, 1] }, { h: 150, w: [1, 1.5] }];

const dinnersOf = (p: WeekPlan) => p.days.flatMap((d) => {
  const dish = d.meals.dinner ? getDish(d.meals.dinner) : undefined;
  return dish ? [{ date: d.date, dish }] : [];
});

function Tile({ dish, date, flex, height }: { dish: Dish; date: string; flex: number; height: number }) {
  const day = DAYS[parseDay(date).getDay()];
  const full = dish.name.replace(/\s*\(.*?\)/g, '');
  // The narrow tiles fit about three short lines.
  const name = full.length > 24 ? full.split(/ with | in /)[0] : full;
  return (
    <View accessible accessibilityLabel={`${day}: ${full}`} style={{ flex, height, borderRadius: 12, overflow: 'hidden' }}>
      <DishArt dish={dish} />
      <Svg width="100%" height="100%" preserveAspectRatio="none" style={{ position: 'absolute', left: 0, top: 0 }}>
        <Defs>
          <LinearGradient id={`week-${date}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0.25" stopColor="#0A0A0C" stopOpacity="0" />
            <Stop offset="1" stopColor="#0A0A0C" stopOpacity="0.9" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#week-${date})`} />
      </Svg>
      <View style={{ position: 'absolute', left: 10, right: 8, bottom: 9 }}>
        <Text style={{ fontFamily: F.label, fontSize: 13, letterSpacing: 1.2, color: '#F1ECE6', textTransform: 'uppercase' }}>{day}</Text>
        <Text numberOfLines={3} style={{ fontFamily: F.display, fontSize: 18, lineHeight: 19, color: '#FFFFFF', textTransform: 'uppercase' }}>{name}</Text>
      </View>
    </View>
  );
}

/** End of the first-run questions: a real planned week, shown before asking for an account.
 *  The app itself still needs one ((tabs)/_layout.tsx), so every person who keeps a week signs up. */
export default function FirstWeek() {
  const c = useTheme();
  const { state, update } = useApp();
  const { session } = useSession();
  const insets = useSafeAreaInsets();
  const { prefs, planSettings: s } = state;
  const start = weekStart(s.groceryDay);
  const plan = planFor(state.plans, start);

  const make = useCallback(() => update((st) => {
    // A first plan starts today, so nobody's first look is a week that's half over. Anyone who has
    // used the app before (signed out, now back) keeps the grocery day they set.
    const usedBefore = st.plans.length || st.list.length || st.cooked.length || st.saved.length;
    const settings = usedBefore ? st.planSettings : { ...st.planSettings, groceryDay: new Date().getDay() };
    const from = weekStart(settings.groceryDay);
    const taste = { ...tasteOf(st), meat: st.routine.meat, busyDays: st.routine.busyDays, planOvers: st.routine.planOvers, showcase: (id: string) => !!photos[id] };
    const week = fillWeek(planFor(st.plans, from) ?? emptyWeek(from), from, settings, st.prefs, taste);
    return { planSettings: settings, plans: putPlan(st.plans, week, from) };
  }), [update]);

  // Plan on arrival, and again when the answers change.
  const planned = useRef(prefs);
  useEffect(() => {
    if (plan && planned.current === prefs) return;
    planned.current = prefs;
    make();
  }, [plan, prefs, make]);

  const dinners = useMemo(() => (plan ? dinnersOf(plan) : []), [plan]);
  const cost = useMemo(() => {
    if (!plan) return null;
    // Only what's on this screen, so the price matches the pictures.
    const only: WeekPlan = { ...plan, days: plan.days.map((d) => ({ date: d.date, meals: d.meals.dinner ? { dinner: d.meals.dinner } : {}, locked: [], skipped: [] })) };
    return weekCost(only, { ...s, slots: ['dinner'] }, prefs.household);
  }, [plan, s, prefs.household]);

  const keep = () => (session ? router.replace('/') : router.push({ pathname: '/account', params: { mode: 'up' } }));
  const rows = ROWS.map((r, i) => ({ ...r, dinners: dinners.slice([0, 2, 5][i], [2, 5, 7][i]) })).filter((r) => r.dinners.length);
  const empty = !!plan && !dinners.length;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Image source={c.dark ? MARK.dark : MARK.light} style={{ width: 36, height: 36 }} accessible={false} />
          <Text style={{ fontFamily: F.display, fontSize: 20, letterSpacing: 1, color: c.text }}>READYMADE</Text>
        </View>
        <Title style={{ fontSize: 48, lineHeight: 46 }}>{empty ? 'Nothing fits yet' : "Here's your first week"}</Title>
        <Body style={{ fontSize: 16, lineHeight: 24 }}>
          {empty
            ? 'No dinners match every answer. Change one and we\'ll plan it again.'
            : `Dinner for ${prefs.household}${cost ? `, about $${cost} for the week` : ''}.${s.slots.includes('lunch') ? ' Weekday lunches are planned too.' : ''}`}
        </Body>
        <View style={{ gap: 8 }}>
          {rows.map((r, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
              {r.dinners.map((d, n) => <Tile key={d.date} dish={d.dish} date={d.date} flex={r.w[n]} height={r.h} />)}
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Shuffle" icon="shuffle" kind="secondary" onPress={make} style={{ flex: 1 }} />
          <Button label="Change" icon="sliders" kind="secondary" onPress={() => router.push({ pathname: '/onboarding', params: { edit: '1' } })} style={{ flex: 1 }} />
        </View>
      </ScrollView>
      <View style={{ paddingHorizontal: 20, paddingTop: 14, paddingBottom: insets.bottom + 14, gap: 8, backgroundColor: c.nav, borderTopWidth: 1, borderTopColor: c.navLine }}>
        <Button label={empty ? 'Carry on anyway' : 'Keep this week'} icon="arrow-right" onPress={keep} />
        {session ? null : (
          <>
            <Text style={{ fontFamily: F.body, fontSize: 13, lineHeight: 19, color: c.muted, textAlign: 'center' }}>Makes your free account: just an email and a password.</Text>
            <Pressable onPress={() => router.push({ pathname: '/account', params: { mode: 'in' } })} accessibilityRole="link" style={{ minHeight: 44, justifyContent: 'center', alignItems: 'center' }}>
              <Text style={{ fontFamily: F.bodyMedium, fontSize: 15, color: c.link }}>I already have an account</Text>
            </Pressable>
          </>
        )}
      </View>
    </Screen>
  );
}
