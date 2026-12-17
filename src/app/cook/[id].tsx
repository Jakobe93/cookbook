import Feather from '@expo/vector-icons/Feather';
import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui';
import { getDish } from '@/lib/library';
import { formatAmount, recipes } from '@/lib/recipes';
import { fillDoneness } from '@/lib/doneness';
import { useApp, useTheme, type CookTimer } from '@/lib/store';
import { F } from '@/lib/theme';
import { askExactAlarms, cancelTimer, clock, exactAlarmsAllowed, extendTimer, startTimer } from '@/lib/timers';

/** Ticks once a second while any timer is running. */
function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

export default function CookMode() {
  useKeepAwake();
  const { id, serves: servesParam } = useLocalSearchParams<{ id: string; serves?: string }>();
  const dish = getDish(id ?? '');
  const full = dish ? recipes[dish.id] : undefined;
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { state, update } = useApp();
  const [step, setStep] = useState(0);
  const [showIngredients, setShowIngredients] = useState(false);
  const [lateWarning, setLateWarning] = useState(false);
  const timers = state.timers;
  const now = useNow(timers.length > 0);
  const rang = useRef(new Set<string>());

  // Buzz once when a timer runs out while cook mode is open (the notification rings too).
  useEffect(() => {
    for (const t of timers) {
      if (t.endsAt <= now && !rang.current.has(t.id)) {
        rang.current.add(t.id);
        Vibration.vibrate([0, 500, 250, 500, 250, 500]);
      }
    }
  }, [now, timers]);

  useEffect(() => {
    exactAlarmsAllowed().then((ok) => setLateWarning(!ok)).catch(() => {});
  }, []);

  if (!dish || !full) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, padding: 20, paddingTop: insets.top + 20, gap: 16 }}>
        <Text style={{ fontFamily: F.display, fontSize: 28, color: c.text }}>RECIPE NOT FOUND</Text>
        <Button label="Back" kind="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  const serves = Number(servesParam) || full.serves;
  const scale = serves / full.serves;
  const imperial = state.units === 'imperial';
  const s = full.steps[step];
  const last = step === full.steps.length - 1;
  const stepTimer = timers.find((t) => t.dish === dish.id && t.label === s.title);

  const setTimers = (fn: (list: CookTimer[]) => CookTimer[]) => update((st) => ({ timers: fn(st.timers) }));
  const start = async () => {
    if (!s.timerMin) return;
    const t = await startTimer(dish, s.title, s.timerMin);
    setTimers((list) => [...list, t]);
  };
  const stop = async (t: CookTimer) => {
    await cancelTimer(t);
    setTimers((list) => list.filter((x) => x.id !== t.id));
  };
  const addMinute = async (t: CookTimer) => {
    const next = await extendTimer(t, getDish(t.dish)?.name ?? dish.name, 1);
    rang.current.delete(t.id);
    setTimers((list) => list.map((x) => (x.id === t.id ? next : x)));
  };
  const finish = () => {
    Alert.alert('Nice work', `Mark ${dish.name} as cooked today?`, [
      { text: 'Not now', style: 'cancel', onPress: () => router.back() },
      {
        text: 'Yes, I cooked it',
        onPress: () => {
          update((st) => ({ cooked: [{ id: dish.id, at: Date.now() }, ...st.cooked].slice(0, 500) }));
          router.back();
        },
      },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 10 }}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Leave cook mode" hitSlop={8}
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="x" size={20} color={c.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ fontFamily: F.label, fontSize: 13, letterSpacing: 1.4, color: c.muted }}>{dish.name.toUpperCase()}</Text>
          <Text style={{ fontFamily: F.display, fontSize: 18, color: c.link }}>{`STEP ${step + 1} OF ${full.steps.length}`}</Text>
        </View>
        <Pressable onPress={() => setShowIngredients(!showIngredients)} accessibilityRole="button" accessibilityState={{ expanded: showIngredients }} hitSlop={8}
          style={{ height: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: showIngredients ? c.accentSoft : c.surface, borderWidth: 1, borderColor: showIngredients ? c.accent : c.line, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Feather name="list" size={16} color={c.link} />
          <Text style={{ fontFamily: F.bodySemi, fontSize: 14, color: c.text }}>Ingredients</Text>
        </Pressable>
      </View>

      {/* Progress */}
      <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: 16, paddingTop: 12 }}>
        {full.steps.map((x, n) => (
          <View key={x.title + n} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: n <= step ? c.accent : c.line }} />
        ))}
      </View>

      {timers.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingTop: 12 }} style={{ flexGrow: 0 }}>
          {timers.map((t) => {
            const left = t.endsAt - now;
            const done = left <= 0;
            const other = t.dish !== dish.id ? getDish(t.dish)?.name : '';
            return (
              <Pressable key={t.id} onPress={() => stop(t)} accessibilityRole="button" accessibilityLabel={done ? `${t.label} timer done. Dismiss` : `${t.label}, ${clock(left)} left. Cancel`}
                style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: done ? c.danger : c.surface, borderWidth: 1, borderColor: done ? c.danger : c.line, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Feather name={done ? 'bell' : 'clock'} size={16} color={done ? '#FFFFFF' : c.link} />
                <View>
                  <Text style={{ fontFamily: F.display, fontSize: 18, color: done ? '#FFFFFF' : c.text }}>{done ? 'DONE' : clock(left)}</Text>
                  <Text numberOfLines={1} style={{ fontFamily: F.body, fontSize: 11, maxWidth: 140, color: done ? '#FFFFFF' : c.muted }}>{other ? `${other}: ${t.label}` : t.label}</Text>
                </View>
                <Feather name="x" size={14} color={done ? '#FFFFFF' : c.muted} />
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 18 }}>
        {showIngredients ? (
          <View style={{ gap: 6, padding: 14, borderRadius: 14, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line }}>
            <Text style={{ fontFamily: F.label, fontSize: 13, letterSpacing: 1.4, color: c.muted }}>{`INGREDIENTS · SERVES ${serves}`}</Text>
            {full.ingredients.map((i, n) => (
              <View key={i.key}>
                {i.group && i.group !== full.ingredients[n - 1]?.group ? (
                  <Text style={{ fontFamily: F.label, fontSize: 13, letterSpacing: 1.2, color: c.link, marginTop: n ? 8 : 0 }}>{i.group.toUpperCase()}</Text>
                ) : null}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 3 }}>
                  <Text style={{ flex: 1, fontFamily: F.body, fontSize: 17, color: c.text }}>{i.name}</Text>
                  <Text style={{ fontFamily: F.bodySemi, fontSize: 17, color: c.text }}>{formatAmount(i.amount, i.unit, scale, imperial)}</Text>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        <Text style={{ fontFamily: F.display, fontSize: 34, lineHeight: 36, color: c.text }}>{s.title.toUpperCase()}</Text>
        <Text style={{ fontFamily: F.body, fontSize: 22, lineHeight: 33, color: c.text }}>{fillDoneness(s.text, state.doneness)}</Text>

        {s.timerMin ? (
          stepTimer ? (
            <View style={{ padding: 16, borderRadius: 16, backgroundColor: c.accentSoft, gap: 12, alignItems: 'center' }}>
              <Text style={{ fontFamily: F.display, fontSize: 56, lineHeight: 58, color: stepTimer.endsAt <= now ? c.danger : c.link }}>
                {stepTimer.endsAt <= now ? 'DONE' : clock(stepTimer.endsAt - now)}
              </Text>
              <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
                <Button label="+1 min" icon="plus" kind="secondary" onPress={() => addMinute(stepTimer)} style={{ flex: 1 }} />
                <Button label={stepTimer.endsAt <= now ? 'Dismiss' : 'Cancel'} icon="x" kind="secondary" onPress={() => stop(stepTimer)} style={{ flex: 1 }} />
              </View>
            </View>
          ) : (
            <Button label={`Start ${s.timerMin} min timer`} icon="clock" onPress={start} />
          )
        ) : null}

        {s.timerMin && lateWarning ? (
          <Pressable onPress={() => askExactAlarms().then((ok) => setLateWarning(!ok))} accessibilityRole="button">
            <Text style={{ fontFamily: F.body, fontSize: 13, lineHeight: 19, color: c.muted }}>
              With ReadyMade closed, Android may ring timers a little late. <Text style={{ color: c.link, fontFamily: F.bodySemi }}>Allow exact alarms</Text>
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>

      <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 12, borderTopWidth: 1, borderTopColor: c.navLine, backgroundColor: c.nav }}>
        <Button label="Back" icon="chevron-left" kind="secondary" onPress={() => setStep(step - 1)} disabled={step === 0} style={{ flex: 1 }} />
        {last ? <Button label="Finish" icon="check" onPress={finish} style={{ flex: 1.4 }} /> : <Button label="Next step" icon="chevron-right" onPress={() => setStep(step + 1)} style={{ flex: 1.4 }} />}
      </View>
    </View>
  );
}
