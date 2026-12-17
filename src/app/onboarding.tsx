import Feather from '@expo/vector-icons/Feather';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DishTile } from '@/components/DishCard';
import { Body, Button, Chip, Label, Screen, Title } from '@/components/ui';
import { COLLECTIONS, dailyShuffle, DIETS, fitsPrefs, library, PROTEIN_GROUPS, type Prefs } from '@/lib/library';
import { useApp, useTheme } from '@/lib/store';
import { F } from '@/lib/theme';

const PROTEINS = [...Object.keys(PROTEIN_GROUPS), 'Plant & eggs'];
const TIMES: { v: number | null; label: string }[] = [
  { v: 20, label: '20 min' }, { v: 30, label: '30 min' }, { v: 45, label: '45 min' }, { v: null, label: 'No limit' },
];
const BUDGETS: { v: number | null; label: string }[] = [
  { v: 3, label: 'Under $3' }, { v: 5, label: 'Under $5' }, { v: 8, label: 'Under $8' }, { v: null, label: 'No limit' },
];

function Q({ eyebrow, title, body, children }: { eyebrow: string; title: string; body?: string; children: ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 4 }}>
        <Label>{eyebrow}</Label>
        <Title style={{ fontSize: 38, lineHeight: 38 }}>{title}</Title>
        {body ? <Body style={{ color: c.muted }}>{body}</Body> : null}
      </View>
      {children}
    </View>
  );
}

type Step = 'welcome' | 'diet' | 'protein' | 'household' | 'time' | 'budget' | 'styles' | 'picks';

export default function Onboarding() {
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const editing = edit === '1';
  const steps: Step[] = editing
    ? ['diet', 'protein', 'household', 'time', 'budget', 'styles']
    : ['welcome', 'diet', 'protein', 'household', 'time', 'budget', 'styles', 'picks'];
  const { state, update } = useApp();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const [i, setI] = useState(0);
  const [p, setP] = useState<Prefs>(state.prefs);
  const step = steps[i];

  const toggle = (key: 'diets' | 'proteins' | 'styles', v: string) =>
    setP((x) => ({ ...x, [key]: x[key].includes(v) ? x[key].filter((y) => y !== v) : [...x[key], v] }));

  const matches = useMemo(() => library.filter((d) => d.kind === 'meal' && fitsPrefs(d, p)), [p]);
  const preview = useMemo(() => {
    const fav = matches.filter((d) => !p.styles.length || p.styles.includes(d.group));
    return dailyShuffle(fav.length >= 6 ? fav : matches).slice(0, 6);
  }, [matches, p.styles]);

  const finish = () => {
    update({ prefs: p, onboarded: true });
    if (editing) router.back();
    else router.replace('/');
  };
  const next = () => (i === steps.length - 1 ? finish() : setI(i + 1));

  const wrap = (children: ReactNode) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>;
  const count = (n: number) => `${n.toLocaleString()} meals match so far`;

  return (
    <Screen>
      <View style={{ paddingHorizontal: 20, paddingTop: 12, flexDirection: 'row', gap: 6 }}>
        {steps.map((s, n) => (
          <View key={s} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: n <= i ? c.accent : c.line }} />
        ))}
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 140, gap: 20 }}>
        {step === 'welcome' ? (
          <View style={{ gap: 18, paddingTop: 24 }}>
            <View style={{ width: 72, height: 72, borderRadius: 20, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Feather name="book-open" size={34} color={c.link} />
            </View>
            <Label>Welcome</Label>
            <Title style={{ fontSize: 48, lineHeight: 46 }}>Let's set up your kitchen</Title>
            <Body>
              A few quick questions so ReadyMade suggests meals you'll actually cook. It takes under a minute, and you can change any answer later in Settings.
            </Body>
            <Body style={{ color: c.muted }}>{`${library.length.toLocaleString()} dishes ready to browse: meals, snacks, desserts, sides and drinks.`}</Body>
          </View>
        ) : null}

        {step === 'diet' ? (
          <Q eyebrow="Diet" title="Any diet to follow?" body="Pick any that apply. Leave them all off to see everything.">
            {wrap(DIETS.map((d) => <Chip key={d} label={d} on={p.diets.includes(d)} onPress={() => toggle('diets', d)} />))}
            <Body style={{ fontSize: 13, color: c.muted }}>{count(matches.length)}</Body>
          </Q>
        ) : null}

        {step === 'protein' ? (
          <Q eyebrow="Protein" title="What do you like to eat?" body="Pick the proteins you want in your meals. None picked means all of them.">
            {wrap(PROTEINS.map((d) => <Chip key={d} label={d} on={p.proteins.includes(d)} onPress={() => toggle('proteins', d)} />))}
            <Body style={{ fontSize: 13, color: c.muted }}>{count(matches.length)}</Body>
          </Q>
        ) : null}

        {step === 'household' ? (
          <Q eyebrow="Household" title="How many are you cooking for?" body="Recipes and grocery lists scale to this.">
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 28, paddingVertical: 16 }}>
              <Pressable onPress={() => setP({ ...p, household: Math.max(1, p.household - 1) })} accessibilityLabel="Fewer people"
                style={{ width: 60, height: 60, borderRadius: 30, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name="minus" size={24} color={c.text} />
              </Pressable>
              <View style={{ alignItems: 'center' }}>
                <Text style={{ fontFamily: F.display, fontSize: 72, lineHeight: 74, color: c.text }}>{p.household}</Text>
                <Label>{p.household === 1 ? 'Person' : 'People'}</Label>
              </View>
              <Pressable onPress={() => setP({ ...p, household: Math.min(12, p.household + 1) })} accessibilityLabel="More people"
                style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name="plus" size={24} color={c.onAccent} />
              </Pressable>
            </View>
          </Q>
        ) : null}

        {step === 'time' ? (
          <Q eyebrow="Time" title="How long on a weeknight?" body="The longest you want to spend cooking dinner.">
            {wrap(TIMES.map((t) => <Chip key={t.label} label={t.label} on={p.maxMinutes === t.v} onPress={() => setP({ ...p, maxMinutes: t.v })} />))}
            <Body style={{ fontSize: 13, color: c.muted }}>{count(matches.length)}</Body>
          </Q>
        ) : null}

        {step === 'budget' ? (
          <Q eyebrow="Budget" title="Budget per serving?" body="Estimated grocery cost for one plate.">
            {wrap(BUDGETS.map((t) => <Chip key={t.label} label={t.label} on={p.budget === t.v} onPress={() => setP({ ...p, budget: t.v })} />))}
            <Body style={{ fontSize: 13, color: c.muted }}>{count(matches.length)}</Body>
          </Q>
        ) : null}

        {step === 'styles' ? (
          <Q eyebrow="Style" title="What sounds good?" body="Pick your favourite styles. They shape your home screen.">
            {wrap(COLLECTIONS.map((d) => <Chip key={d} label={d} on={p.styles.includes(d)} onPress={() => toggle('styles', d)} />))}
          </Q>
        ) : null}

        {step === 'picks' ? (
          <Q eyebrow="All set" title="Your first picks" body={matches.length ? `${matches.length.toLocaleString()} meals fit your answers. Here are a few to start.` : 'Nothing fits every answer yet. Go back and loosen one, or start and browse everything.'}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {preview.map((d) => <DishTile key={d.id} dish={d} width={158} />)}
            </View>
          </Q>
        ) : null}
      </ScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 12, backgroundColor: c.nav, borderTopWidth: 1, borderTopColor: c.navLine, flexDirection: 'row', gap: 10 }}>
        {i > 0 || editing ? (
          <Button label={i === 0 ? 'Cancel' : 'Back'} kind="secondary" icon={i === 0 ? 'x' : 'chevron-left'} onPress={() => (i === 0 ? router.back() : setI(i - 1))} style={{ flex: 1 }} />
        ) : null}
        <Button
          label={step === 'welcome' ? 'Get started' : i === steps.length - 1 ? (editing ? 'Save' : 'Start cooking') : 'Next'}
          icon={i === steps.length - 1 ? 'check' : 'arrow-right'}
          onPress={next}
          style={{ flex: 2 }}
        />
      </View>
    </Screen>
  );
}
