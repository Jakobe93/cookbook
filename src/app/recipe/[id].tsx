import Feather from '@expo/vector-icons/Feather';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Share, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AddToPlan from '@/components/AddToPlan';
import DishArt from '@/components/DishArt';
import { photos } from '@/data/photos';
import checks from '@/data/checks.json';
import tools from '@/data/tools.json';
import finding from '@/data/finding.json';
import { DishTile } from '@/components/DishCard';
import { Body, Button, Card, Label, Screen, Segmented, Title } from '@/components/ui';
import DonenessPicker from '@/components/DonenessPicker';
import { dailyShuffle, getDish, library, minutesLabel, money } from '@/lib/library';
import { nutritionFor } from '@/lib/nutrition';
import { baseName } from '@/lib/pantry';
import { allJobs } from '@/lib/getAhead';
import { planFor, today, weekStart } from '@/lib/plan';
import { at, backTime, prepOf, thawNeeds } from '@/lib/prep';
import { remindStart } from '@/lib/reminders';
import { describe, formatAmount, recipes } from '@/lib/recipes';
import { fillDoneness, hasDoneness, hasRed } from '@/lib/doneness';
import { useApp, useTheme } from '@/lib/store';
import { F } from '@/lib/theme';

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  const c = useTheme();
  return (
    <View style={{ flex: 1, padding: 10, gap: 2 }}>
      <Label style={{ fontSize: 12 }}>{label}</Label>
      <Text numberOfLines={1} style={{ fontFamily: F.display, fontSize: 21, color: color ?? c.text }}>{value}</Text>
    </View>
  );
}

function RoundButton({ icon, label, onPress, color }: { icon: 'chevron-left' | 'bookmark' | 'share-2' | 'calendar'; label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}
      style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(10,10,12,0.72)', alignItems: 'center', justifyContent: 'center' }}>
      <Feather name={icon} size={20} color={color ?? '#FFFFFF'} />
    </Pressable>
  );
}

/** Where to find a harder ingredient in Canada, and a swap for specialty ones (scripts/build-recipes.mjs). */
function FindHint({ hint: [level, where, swap] }: { hint: [number, string, string] }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
      <Feather name={level === 3 ? 'repeat' : 'map-pin'} size={12} color={c.link} style={{ marginTop: 2 }} />
      <Text style={{ flex: 1, fontFamily: F.body, fontSize: 12, lineHeight: 17, color: c.muted }}>
        {level === 3 ? `Hard to find${where ? ` (${where})` : ''}. Swap: ${swap}` : `Find it: ${where}${swap ? `. Or use ${swap}` : ''}`}
      </Text>
    </View>
  );
}

/** Kitchen tools the steps call for (scripts/tools.mjs), so nothing is missing halfway through. */
function ToolsNeeded({ id }: { id: string }) {
  const c = useTheme();
  const list = (tools as Record<string, string[]>)[id];
  if (!list?.length) return null;
  return (
    <View style={{ gap: 8, marginBottom: 6 }}>
      <Label style={{ color: c.link }}>You'll need</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {list.map((t) => (
          <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line }}>
            <Feather name="tool" size={13} color={c.muted} />
            <Text style={{ fontFamily: F.bodyMedium, fontSize: 13, color: c.text }}>{t}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Built-in recipes compared against well-rated published versions (data/checks). */
function CheckedAgainst({ id }: { id: string }) {
  const c = useTheme();
  const list = (checks as Record<string, { site: string; url: string }[]>)[id];
  if (!list?.length) return null;
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ fontFamily: F.body, fontSize: 12, color: c.muted }}>Amounts, temperatures and times checked against:</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 4 }}>
        {list.map((s) => (
          <Pressable key={s.url} onPress={() => Linking.openURL(s.url).catch(() => {})} accessibilityRole="link" hitSlop={6}>
            <Text style={{ fontFamily: F.body, fontSize: 12, color: c.link }}>{s.site}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function NutritionCard({ id }: { id: string }) {
  const c = useTheme();
  const n = nutritionFor(id);
  if (!n) return null;
  const cell = (label: string, value: string) => (
    <View key={label} style={{ width: '33.33%', paddingVertical: 6, gap: 1 }}>
      <Text style={{ fontFamily: F.display, fontSize: 19, color: c.text }}>{value}</Text>
      <Text style={{ fontFamily: F.body, fontSize: 12, color: c.muted }}>{label}</Text>
    </View>
  );
  return (
    <View style={{ gap: 10 }}>
      <Label>Nutrition per serving · estimate</Label>
      <Card style={{ padding: 14, gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text style={{ fontFamily: F.display, fontSize: 34, color: c.text }}>{n.kcal}</Text>
          <Text style={{ fontFamily: F.bodySemi, fontSize: 14, color: c.muted }}>calories</Text>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {cell('Protein', `${Math.round(n.protein)} g`)}
          {cell('Carbs', `${Math.round(n.carb)} g`)}
          {cell('Fat', `${Math.round(n.fat)} g`)}
          {cell('Fibre', `${Math.round(n.fibre)} g`)}
          {cell('Sugars', `${Math.round(n.sugar)} g`)}
          {cell('Sodium', `${n.sodium} mg`)}
        </View>
        <Text style={{ fontFamily: F.body, fontSize: 12, lineHeight: 17, color: c.muted }}>
          Estimated from Health Canada's Canadian Nutrient File. Brands, portions and cooking change the real numbers, and salt added to taste isn't counted.
        </Text>
      </Card>
    </View>
  );
}

const hm = (t: number) => new Date(t).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' });

/** Dinner at six: when to start each step so the dish (and tonight's side) is ready together.
 *  Steps already done ahead (ticked on Get ahead) are left out. */
function ReadyAt({ id }: { id: string }) {
  const c = useTheme();
  const { state } = useApp();
  const [target, setTarget] = useState(state.routine.dinner);
  const [open, setOpen] = useState(false);
  const date = today();
  const plan = planFor(state.plans, weekStart(state.planSettings.groceryDay));
  const day = plan?.days.find((d) => d.date === date);
  const side = day?.meals.dinner === id ? day.side : undefined;
  const done = new Set(state.prepDone);
  const skip = (dish: string) => allJobs(state).filter((j) => j.dish === dish && j.date === date && done.has(j.id)).flatMap((j) => j.steps ?? []);
  const readyAt = at(date, target);
  const { steps, start } = backTime([{ id, skip: skip(id) }, ...(side ? [{ id: side, skip: skip(side) }] : [])], readyAt);
  if (!steps.length) return null;
  const late = start < Date.now();
  const remind = async () => {
    const ok = await remindStart(start, id, getDish(id)?.name ?? 'dinner').catch(() => false);
    Alert.alert(ok ? 'Reminder set' : 'Notifications are off', ok ? `We'll remind you at ${hm(start)}.` : 'Turn on notifications for ReadyMade in your phone settings.');
  };
  return (
    <Card style={{ padding: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Pressable onPress={() => setTarget(target - 15)} accessibilityRole="button" accessibilityLabel="Ready 15 minutes earlier" hitSlop={6}>
          <Feather name="minus-circle" size={22} color={c.muted} />
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={{ fontFamily: F.display, fontSize: 20, color: c.text }}>{`READY AT ${hm(readyAt).toUpperCase()}`}</Text>
          <Text style={{ fontFamily: F.body, fontSize: 13, color: late ? c.danger : c.money }}>
            {late ? `Start now: ready about ${hm(Date.now() + (readyAt - start))}` : `Start at ${hm(start)}${side ? `, side included` : ''}`}
          </Text>
        </View>
        <Pressable onPress={() => setTarget(target + 15)} accessibilityRole="button" accessibilityLabel="Ready 15 minutes later" hitSlop={6}>
          <Feather name="plus-circle" size={22} color={c.muted} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button label={open ? 'Hide timing' : 'Show timing'} icon="list" kind="secondary" onPress={() => setOpen(!open)} style={{ flex: 1 }} />
        {!late ? <Button label="Remind me" icon="bell" kind="secondary" onPress={remind} style={{ flex: 1 }} /> : null}
      </View>
      {open ? steps.map((st) => (
        <View key={`${st.dish}-${st.step}`} style={{ flexDirection: 'row', gap: 10 }}>
          <Text style={{ width: 70, fontFamily: F.bodySemi, fontSize: 14, color: c.link }}>{hm(st.start)}</Text>
          <Text style={{ flex: 1, fontFamily: F.body, fontSize: 14, color: c.body }}>
            {`${side ? `${getDish(st.dish)?.name}: ` : ''}${st.title}`}
          </Text>
        </View>
      )) : null}
    </Card>
  );
}

/** What can be done ahead, how long it keeps, and the freezer. */
function MakeAhead({ id, serves }: { id: string; serves: number }) {
  const c = useTheme();
  const { state, update } = useApp();
  const tags = prepOf(id);
  const thaw = thawNeeds(id).filter((n) => n.life === 'frozen' || state.routine.meat === 'freezer');
  if (!tags && !thaw.length) return null;
  const inStash = state.freezer.filter((f) => f.dish === id).reduce((n, f) => n + f.servings, 0);
  const addStash = () => {
    update((s) => ({ freezer: [...s.freezer, { id: `manual-${Date.now()}`, dish: id, servings: serves, at: Date.now() }] }));
    Alert.alert('In the freezer stash', `${serves} servings added. Mark busy nights in Settings and the planner serves them on those nights.`);
  };
  const days = (n: number) => (n === 0 ? 'Earlier the same day' : n === 1 ? 'Up to a day ahead' : `Up to ${n} days ahead`);
  const hours = (a: number, b: number) => (b >= 24 && a >= 8 ? `${a} to ${b} hours ahead (overnight works)` : `${a} to ${b} hours ahead`);
  const line = (icon: 'clock' | 'thermometer' | 'archive' | 'repeat' | 'box', head: string, text: string, k: string) => (
    <View key={k} style={{ flexDirection: 'row', gap: 10 }}>
      <Feather name={icon} size={16} color={c.link} style={{ marginTop: 2 }} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.bodySemi, fontSize: 13, color: c.muted }}>{head}</Text>
        <Text style={{ fontFamily: F.body, fontSize: 15, lineHeight: 21, color: c.body }}>{text}</Text>
      </View>
    </View>
  );
  return (
    <View style={{ gap: 10 }}>
      <Label>Make ahead</Label>
      <Card style={{ padding: 14, gap: 12 }}>
        {thaw.map((n) => line('thermometer', `Thaw: ${n.fridgeHours} hours in the fridge`, `${n.name}. ${n.quick}`, `t-${n.name}`))}
        {(tags?.windows ?? []).map((w) => line('clock', hours(w.min, w.max), w.text, `w-${w.text}`))}
        {(tags?.ahead ?? []).map((a) => line('clock', days(a.days), a.text, `a-${a.text}`))}
        {tags ? line('box', 'Leftovers', tags.keeps ? `Keep ${tags.keeps} ${tags.keeps === 1 ? 'day' : 'days'} in the fridge, covered.` : 'Best eaten right away.', 'keeps') : null}
        {tags?.twice ? line('repeat', 'Good twice', 'Just as good, or better, a couple of nights later. Turn on "Cook once, eat twice" in Settings.', 'twice') : null}
        {tags?.freezes ? line('archive', 'Freezes well', `Up to ${tags.freezes} months. Cool it, then freeze in portions.${inStash ? ` You have ${inStash} ${inStash === 1 ? 'serving' : 'servings'} in the freezer.` : ''}`, 'freezes') : null}
        {tags?.freezes ? <Button label={`I froze ${serves} servings`} icon="archive" kind="secondary" onPress={addStash} /> : null}
      </Card>
    </View>
  );
}

function YourTake({ id }: { id: string }) {
  const c = useTheme();
  const { state, update } = useApp();
  const rating = state.ratings[id];
  const times = state.cooked.filter((x) => x.id === id);
  const [note, setNote] = useState(state.notes[id] ?? '');
  const rate = (v: 1 | -1) => update((s) => {
    const ratings = { ...s.ratings };
    if (ratings[id] === v) delete ratings[id];
    else ratings[id] = v;
    return { ratings };
  });
  const cookedNow = () => update((s) => ({ cooked: [{ id, at: Date.now() }, ...s.cooked].slice(0, 500) }));
  const saveNote = (text: string) => {
    setNote(text);
    update((s) => {
      const notes = { ...s.notes };
      if (text.trim()) notes[id] = text;
      else delete notes[id];
      return { notes };
    });
  };
  const pill = (on: boolean) => ({
    flex: 1, minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: on ? c.accent : c.line, backgroundColor: on ? c.accentSoft : c.surface,
    flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 8,
  });
  const last = times[0] ? new Date(times[0].at).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }) : '';
  return (
    <View style={{ gap: 10 }}>
      <Label>Your take</Label>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable onPress={() => rate(1)} accessibilityRole="button" accessibilityState={{ selected: rating === 1 }} style={pill(rating === 1)}>
          <Feather name="thumbs-up" size={17} color={rating === 1 ? c.link : c.muted} />
          <Text style={{ fontFamily: F.bodySemi, fontSize: 14, color: rating === 1 ? c.link : c.body }}>Loved it</Text>
        </Pressable>
        <Pressable onPress={() => rate(-1)} accessibilityRole="button" accessibilityState={{ selected: rating === -1 }} style={pill(rating === -1)}>
          <Feather name="thumbs-down" size={17} color={rating === -1 ? c.link : c.muted} />
          <Text style={{ fontFamily: F.bodySemi, fontSize: 14, color: rating === -1 ? c.link : c.body }}>Not for us</Text>
        </Pressable>
      </View>
      <Pressable onPress={cookedNow} accessibilityRole="button" style={pill(false)}>
        <Feather name="check-circle" size={17} color={c.link} />
        <Text style={{ fontFamily: F.bodySemi, fontSize: 14, color: c.body }}>
          {times.length ? `I cooked this again · ${times.length === 1 ? 'once' : `${times.length} times`}, last ${last}` : 'I cooked this'}
        </Text>
      </Pressable>
      {rating ? (
        <Text style={{ fontFamily: F.body, fontSize: 12, color: c.muted }}>
          {rating > 0 ? 'Weekly plans will pick this more often.' : "Weekly plans won't pick this. Tap again to undo."}
        </Text>
      ) : null}
      <TextInput
        value={note}
        onChangeText={saveNote}
        placeholder="Notes for next time (less salt, double the sauce…)"
        placeholderTextColor={c.muted}
        multiline
        accessibilityLabel="Your notes on this recipe"
        style={{ minHeight: 76, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.field, padding: 12, fontFamily: F.body, fontSize: 15, lineHeight: 21, color: c.text, textAlignVertical: 'top' }}
      />
    </View>
  );
}

export default function RecipeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const dish = getDish(id ?? '');
  const full = dish ? recipes[dish.id] : undefined;
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { state, update } = useApp();
  const [tab, setTab] = useState<'ing' | 'steps'>('ing');
  const [serves, setServes] = useState(full?.serves ?? state.prefs.household);
  // Staples and pantry items start ticked: they're assumed to be in the kitchen already.
  const [have, setHave] = useState<string[]>(() => full?.ingredients.filter((i) => i.staple || state.pantry.includes(baseName(i.name))).map((i) => i.key) ?? []);
  const [planOpen, setPlanOpen] = useState(false);
  const [planned, setPlanned] = useState('');
  const [aboutOpen, setAboutOpen] = useState(false);
  const [readMore, setReadMore] = useState(false);
  const [aboutLines, setAboutLines] = useState(0);

  const similar = useMemo(
    () => (dish ? dailyShuffle(library.filter((d) => d.kind === dish.kind && d.group === dish.group && d.id !== dish.id), 11).slice(0, 8) : []),
    [dish],
  );

  if (!dish) {
    return (
      <Screen style={{ padding: 20, gap: 16 }}>
        <Title>Recipe not found</Title>
        <Button label="Back" kind="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  const saved = state.saved.includes(dish.id);
  const toggleSave = () => update((s) => ({ saved: saved ? s.saved.filter((x) => x !== dish.id) : [...s.saved, dish.id] }));
  const pairs = dish.pairs.map(getDish).filter((d): d is NonNullable<typeof d> => !!d);
  const scale = full ? serves / full.serves : 1;
  const imperial = state.units === 'imperial';
  const toBuy = full ? full.ingredients.filter((i) => !have.includes(i.key)) : [];
  const about = describe(dish.id);
  // Measured once at full length, then clamped to three lines with "Read more" if it runs longer.
  const longAbout = aboutLines > 3;
  const clamped = longAbout && !readMore;

  const addToList = () => {
    if (!full) return;
    update((s) => ({
      list: [
        ...s.list,
        ...toBuy.map((i) => ({ id: `${dish.id}-${i.key}-${Date.now()}`, text: `${i.name} · ${formatAmount(i.amount, i.unit, scale, imperial)}`, name: i.name, key: i.key, aisle: i.aisle, done: false, from: dish.name })),
      ],
    }));
    router.push('/list');
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {full ? <AddToPlan dish={dish} visible={planOpen} onClose={() => setPlanOpen(false)} onAdded={setPlanned} /> : null}
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={{ height: 300, borderBottomLeftRadius: 24, borderBottomRightRadius: 24, overflow: 'hidden' }}>
          <Pressable onPress={() => about && setAboutOpen(!aboutOpen)} disabled={!about} accessibilityRole="button"
            accessibilityLabel={aboutOpen ? 'Hide description' : 'About this dish'} style={{ flex: 1 }}>
            <DishArt dish={dish} size="hero" />
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 150, backgroundColor: 'rgba(10,10,12,0.6)' }} />
            {aboutOpen ? (
              <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(10,10,12,0.86)', paddingHorizontal: 22, paddingTop: insets.top + 64, paddingBottom: 18, gap: 10 }}>
                <Text style={{ fontFamily: F.label, fontSize: 13, letterSpacing: 1.6, color: '#E8E4DE' }}>ABOUT THIS DISH</Text>
                <Text style={{ fontFamily: F.body, fontSize: 16, lineHeight: 23, color: '#FFFFFF' }}>{about}</Text>
                <Text style={{ fontFamily: F.body, fontSize: 12, color: '#C9C4BC' }}>Tap the photo to close</Text>
              </View>
            ) : null}
          </Pressable>
          <View style={{ position: 'absolute', top: insets.top + 8, left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' }}>
            <RoundButton icon="chevron-left" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {full ? <RoundButton icon="calendar" label="Add to plan" onPress={() => setPlanOpen(true)} /> : null}
              <RoundButton icon="share-2" label="Share" onPress={() => Share.share({ message: dish.source ? `${dish.name}: ${dish.source}` : `${dish.name} (${minutesLabel(dish.minutes)}, about ${money(dish.cost)} a serving), from ReadyMade` }).catch(() => {})} />
              <RoundButton icon="bookmark" label={saved ? 'Remove from saved' : 'Save recipe'} onPress={toggleSave} color={saved ? c.accent : '#FFFFFF'} />
            </View>
          </View>
          <View pointerEvents="none" style={{ position: 'absolute', left: 20, right: 20, bottom: 16, gap: 6, opacity: aboutOpen ? 0 : 1 }}>
            <Text style={{ fontFamily: F.label, fontSize: 13, letterSpacing: 1.6, color: '#E8E4DE' }}>{`${dish.group} · ${dish.cuisine}`.toUpperCase()}</Text>
            <Text style={{ fontFamily: F.display, fontSize: 40, lineHeight: 38, color: '#FFFFFF', textTransform: 'uppercase' }}>{dish.name}</Text>
          </View>
        </View>

        {dish.source ? (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 8 }}>
            <Pressable onPress={() => Linking.openURL(dish.source!).catch(() => {})} accessibilityRole="link" hitSlop={8} style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontFamily: F.body, fontSize: 12, color: c.link }}>Recipe from {dish.source.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]} · open original</Text>
            </Pressable>
            <Pressable
              onPress={() =>
                Alert.alert('Delete this recipe?', `${dish.name} will be removed from your recipes and plans.`, [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: () => {
                      router.back();
                      update((s) => ({
                        custom: s.custom.filter((x) => x.dish.id !== dish.id),
                        saved: s.saved.filter((x) => x !== dish.id),
                        plans: s.plans.map((p) => ({
                          ...p,
                          days: p.days.map((d) => ({
                            ...d,
                            meals: Object.fromEntries(Object.entries(d.meals).filter(([, v]) => v !== dish.id)),
                            locked: d.locked.filter((l) => d.meals[l] !== dish.id),
                          })),
                        })),
                      }));
                    },
                  },
                ])
              }
              accessibilityRole="button"
              hitSlop={8}>
              <Text style={{ fontFamily: F.body, fontSize: 12, color: c.danger }}>Delete</Text>
            </Pressable>
          </View>
        ) : null}

        {photos[dish.id] ? (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 8 }}>
            <Pressable onPress={() => Linking.openURL(photos[dish.id].link).catch(() => {})} accessibilityRole="link" hitSlop={8}>
              <Text style={{ fontFamily: F.body, fontSize: 11, color: c.muted }}>Photo: {photos[dish.id].by}{photos[dish.id].site === 'commons' ? `, ${photos[dish.id].licence}, via Wikimedia Commons` : ' on Pixabay'}</Text>
            </Pressable>
            <Pressable
              onPress={() =>
                Linking.openURL(
                  `https://github.com/Jakobe93/cookbook/issues/new?title=${encodeURIComponent(`Wrong photo: ${dish.id}`)}&body=${encodeURIComponent(`The photo for ${dish.name} doesn't match. Better search words (optional):`)}`,
                ).catch(() => {})
              }
              accessibilityRole="link"
              hitSlop={8}>
              <Text style={{ fontFamily: F.body, fontSize: 11, color: c.link }}>Wrong photo?</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={{ padding: 20, gap: 16 }}>
          {planned ? (
            <Pressable onPress={() => router.push('/plan')} accessibilityRole="button">
              <Card style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10, borderColor: c.accent }}>
                <Feather name="check-circle" size={18} color={c.link} />
                <Text style={{ flex: 1, fontFamily: F.bodyMedium, fontSize: 14, color: c.text }}>{planned}</Text>
                <Text style={{ fontFamily: F.display, fontSize: 14, letterSpacing: 1, color: c.link }}>VIEW PLAN</Text>
              </Card>
            </Pressable>
          ) : null}
          {about ? (
            <Pressable onPress={() => longAbout && setReadMore(!readMore)} disabled={!longAbout} accessibilityRole={longAbout ? 'button' : 'text'}
              accessibilityHint={longAbout ? (readMore ? 'Shows less' : 'Shows the whole description') : undefined} style={{ gap: 4 }}>
              <Text numberOfLines={clamped ? 3 : undefined} onTextLayout={(e) => { if (!clamped) setAboutLines(e.nativeEvent.lines.length); }}
                style={{ fontFamily: F.body, fontSize: 15, lineHeight: 22, color: c.body }}>{about}</Text>
              {longAbout ? <Text style={{ fontFamily: F.bodySemi, fontSize: 13, color: c.link }}>{readMore ? 'Show less' : 'Read more'}</Text> : null}
            </Pressable>
          ) : null}
          <Card style={{ flexDirection: 'row' }}>
            <Stat label="Time" value={minutesLabel(dish.minutes).toUpperCase()} />
            {dish.cost ? <Stat label="Per serving (est.)" value={`~${money(dish.cost)}`} color={c.money} /> : <Stat label="Serves" value={String(full?.serves ?? '')} />}
            <Stat label={full ? 'Level' : 'Protein'} value={(full?.level ?? (dish.protein === 'None' || !dish.protein ? 'Veg' : dish.protein)).toUpperCase()} />
          </Card>

          {dish.tags.length || dish.occasions.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {[...dish.mealTypes, ...dish.tags, ...dish.occasions.filter((o) => o !== 'Everyday')].map((t) => (
                <View key={t} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line }}>
                  <Text style={{ fontFamily: F.label, fontSize: 13, letterSpacing: 1, color: c.body }}>{t.toUpperCase()}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {full ? (
            <>
              <Button label="Start cooking" icon="play" onPress={() => router.push({ pathname: '/cook/[id]', params: { id: dish.id, serves: String(serves) } })} />
              {dish.kind === 'meal' || dish.kind === 'side' ? <ReadyAt id={dish.id} /> : null}
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Segmented options={[{ id: 'ing', label: 'Ingredients' }, { id: 'steps', label: 'Steps' }]} value={tab} onChange={setTab} />
                </View>
                <Card style={{ flexDirection: 'row', alignItems: 'center', padding: 4 }}>
                  <Pressable onPress={() => setServes(Math.max(1, serves - 1))} accessibilityLabel="Fewer servings" style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                    <Feather name="minus" size={18} color={c.text} />
                  </Pressable>
                  <View style={{ alignItems: 'center', minWidth: 34 }}>
                    <Text style={{ fontFamily: F.display, fontSize: 20, color: c.text }}>{serves}</Text>
                    <Text style={{ fontFamily: F.bodySemi, fontSize: 10, color: c.muted }}>SERVES</Text>
                  </View>
                  <Pressable onPress={() => setServes(Math.min(12, serves + 1))} accessibilityLabel="More servings" style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                    <Feather name="plus" size={18} color={c.link} />
                  </Pressable>
                </Card>
              </View>

              {tab === 'ing' ? (
                <View style={{ gap: 6 }}>
                  <ToolsNeeded id={dish.id} />
                  <Body style={{ fontSize: 13, color: c.muted }}>Tap what you already have. It stays off your shopping list.</Body>
                  {full.ingredients.map((i, n) => {
                    const find = (finding as unknown as Record<string, Record<string, [number, string, string]>>)[dish.id];
                    const h = have.includes(i.key);
                    const header = i.group && i.group !== full.ingredients[n - 1]?.group;
                    return (
                      <View key={i.key} style={{ gap: 6 }}>
                      {header ? <Label style={{ marginTop: n ? 10 : 2, color: c.link }}>{i.group}</Label> : null}
                      <Pressable onPress={() => setHave(h ? have.filter((x) => x !== i.key) : [...have, i.key])}
                        accessibilityRole="checkbox" accessibilityState={{ checked: h }}
                        style={{ minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: c.line, backgroundColor: h ? c.field : c.surface }}>
                        <View style={{ width: 26, height: 26, borderRadius: 7, borderWidth: 2, borderColor: h ? c.check : c.line, backgroundColor: h ? c.check : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                          {h ? <Feather name="check" size={16} color={c.onCheck} /> : null}
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontFamily: F.bodyMedium, fontSize: 15, color: h ? c.muted : c.text, textDecorationLine: h ? 'line-through' : 'none' }}>{i.name}</Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.aisle[i.aisle] }} />
                            <Text style={{ fontFamily: F.label, fontSize: 12, letterSpacing: 1.2, color: c.muted }}>{h ? 'IN YOUR KITCHEN' : i.aisle.toUpperCase()}</Text>
                          </View>
                          {!h && find?.[i.key] ? <FindHint hint={find[i.key]} /> : null}
                        </View>
                        <Text style={{ fontFamily: F.display, fontSize: 18, color: h ? c.muted : c.text }}>{formatAmount(i.amount, i.unit, scale, imperial)}</Text>
                      </Pressable>
                      </View>
                    );
                  })}
                </View>
              ) : (
                <View style={{ gap: 8 }}>
                  {full.steps.some((s) => hasDoneness(s.text)) ? <DonenessPicker red={full.steps.some((s) => hasRed(s.text))} /> : null}
                  {full.steps.map((s, n) => (
                    <Card key={s.title} style={{ padding: 14, flexDirection: 'row', gap: 14 }}>
                      <View style={{ width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ fontFamily: F.display, fontSize: 17, color: c.link }}>{n + 1}</Text>
                      </View>
                      <View style={{ flex: 1, gap: 6 }}>
                        <Text style={{ fontFamily: F.display, fontSize: 18, letterSpacing: 0.8, color: c.text }}>{s.title.toUpperCase()}</Text>
                        <Body>{fillDoneness(s.text, state.doneness)}</Body>
                        {s.timerMin ? (
                          <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: c.accentSoft }}>
                            <Feather name="clock" size={14} color={c.link} />
                            <Text style={{ fontFamily: F.display, fontSize: 14, color: c.link }}>{s.timerMin} MIN</Text>
                          </View>
                        ) : null}
                      </View>
                    </Card>
                  ))}
                </View>
              )}
            </>
          ) : (
            <Card style={{ padding: 16, gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Feather name="edit-3" size={18} color={c.link} />
                <Text style={{ fontFamily: F.display, fontSize: 18, color: c.text }}>RECIPE BEING WRITTEN</Text>
              </View>
              <Body style={{ color: c.muted }}>
                This dish is in the library, but its ingredients and steps aren't written yet. Save it and it'll be waiting when they're added.
              </Body>
            </Card>
          )}

          {full ? <MakeAhead id={dish.id} serves={serves} /> : null}
          {full ? <NutritionCard id={dish.id} /> : null}
          {full ? <YourTake id={dish.id} /> : null}
          <CheckedAgainst id={dish.id} />

          {pairs.length ? (
            <View style={{ gap: 10 }}>
              <Label>Pairs well with</Label>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                {pairs.map((d) => <DishTile key={d.id} dish={d} width={150} />)}
              </ScrollView>
            </View>
          ) : null}

          {similar.length ? (
            <View style={{ gap: 10 }}>
              <Label>{`More ${dish.group}`}</Label>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                {similar.map((d) => <DishTile key={d.id} dish={d} width={150} />)}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {full ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 12, backgroundColor: c.nav, borderTopWidth: 1, borderTopColor: c.navLine, flexDirection: 'row', gap: 10 }}>
          <Button label="Add to list" icon="plus" kind="secondary" onPress={addToList} disabled={!toBuy.length} style={{ flex: 1 }} />
          <Button label="Find prices" icon="tag" onPress={() => router.push({ pathname: '/prices', params: { dish: dish.id, have: have.join(',') } })} style={{ flex: 1 }} />
        </View>
      ) : (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 12, backgroundColor: c.nav, borderTopWidth: 1, borderTopColor: c.navLine }}>
          <Button label={saved ? 'Saved' : 'Save for later'} icon="bookmark" kind={saved ? 'secondary' : 'primary'} onPress={toggleSave} />
        </View>
      )}
    </View>
  );
}
