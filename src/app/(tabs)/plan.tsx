import Feather from '@expo/vector-icons/Feather';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import DishArt from '@/components/DishArt';
import { Body, Button, Card, Chip, Label, Screen, Segmented, Title, type IconName } from '@/components/ui';
import { findPrices, postalArea } from '@/lib/flyers';
import { openJobs, stashLeft } from '@/lib/getAhead';
import { baseName } from '@/lib/pantry';
import { momentTitle, moments, prepOf } from '@/lib/prep';
import { SALE_TERMS, salesFrom } from '@/lib/sales';
import { getDish, minutesLabel } from '@/lib/library';
import {
  SLOTS, WEEKDAYS, dayLabel, emptyWeek, fillWeek, lunchIsLeftovers, nextWeek, parseDay, planFor, plannedCooking, putPlan, setSlot, slotsFor,
  plannedServings, setDouble, swapSide, swapSlot, tasteOf, today, weekCost, weekListItems, weekStart,
} from '@/lib/plan';
import { useApp, useTheme, type Slot, type WeekPlan } from '@/lib/store';
import { F } from '@/lib/theme';

const SLOT_LABEL = Object.fromEntries(SLOTS.map((s) => [s.id, s.label])) as Record<Slot, string>;

function Tool({ icon, label, onPress, on }: { icon: IconName; label: string; onPress: () => void; on?: boolean }) {
  const c = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={4}
      style={({ pressed }) => ({ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.accentSoft : 'transparent', opacity: pressed ? 0.6 : 1 })}>
      <Feather name={icon} size={17} color={on ? c.link : c.muted} />
    </Pressable>
  );
}

function SideRow({ side, onSwap, onRemove }: { side?: string; onSwap: () => void; onRemove: () => void }) {
  const c = useTheme();
  const dish = side ? getDish(side) : undefined;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 78, paddingRight: 6, paddingBottom: 8, marginTop: -2 }}>
      <Pressable onPress={dish ? () => router.push({ pathname: '/recipe/[id]', params: { id: dish.id } }) : onSwap} accessibilityRole="button" style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Feather name={dish ? 'corner-down-right' : 'plus'} size={14} color={c.muted} />
        <Text numberOfLines={1} style={{ flex: 1, fontFamily: F.body, fontSize: 13, color: dish ? c.body : c.link }}>
          {dish ? `With ${dish.name}` : 'Add a side'}
        </Text>
      </Pressable>
      {dish ? (
        <>
          <Tool icon="refresh-cw" label="Another side" onPress={onSwap} />
          <Tool icon="x" label="No side" onPress={onRemove} />
        </>
      ) : null}
    </View>
  );
}

export default function PlanScreen() {
  const c = useTheme();
  const { state, update } = useApp();
  const s = state.planSettings;
  const current = weekStart(s.groceryDay);
  const upcoming = nextWeek(current);
  // From the day before grocery day, open on next week: that's the one being planned.
  const lastDay = weekStart(s.groceryDay, new Date(Date.now() + 86400000)) !== current;
  const [which, setWhich] = useState<'this' | 'next'>(lastDay ? 'next' : 'this');
  const start = which === 'this' ? current : upcoming;
  const plan = planFor(state.plans, start);
  const setPlan = (next: WeekPlan) => update((st) => ({ plans: putPlan(st.plans, next, current) }));

  // This week's flyer sales near the postal code, for planning around them (cached 12 hours).
  const area = postalArea(state.postal);
  const [sales, setSales] = useState<Record<string, string> | null>(null);
  const [loadingSales, setLoadingSales] = useState(false);
  const loadSales = async () => {
    if (!s.useSales || !area) return {};
    if (sales) return sales;
    setLoadingSales(true);
    try {
      const found = salesFrom(await findPrices(area, SALE_TERMS), state.hiddenStores);
      setSales(found);
      return found;
    } catch {
      return {};
    } finally {
      setLoadingSales(false);
    }
  };
  useEffect(() => {
    setSales(null); // eslint-disable-line react-hooks/set-state-in-effect -- stores or area changed: look again next time
  }, [area, s.useSales, state.hiddenStores]);

  const now = Date.now();
  const leftovers = state.leftovers.filter((l) => l.until > now);
  const servings = plannedServings(start, s, state.prefs.household);
  const tasteNow = (found: Record<string, string>) => ({
    ...tasteOf(state),
    sales: found,
    useUp: leftovers.map((l) => l.name),
    budget: s.budget ? { amount: s.budget, servings } : null,
    meat: state.routine.meat,
    busyDays: state.routine.busyDays,
    planOvers: state.routine.planOvers,
    stash: stashLeft(state, start),
  });
  const taste = tasteNow(sales ?? {});
  const make = async () => setPlan(fillWeek(plan ?? emptyWeek(start), start, s, state.prefs, tasteNow(await loadSales())));
  const cost = plan ? weekCost(plan, s, state.prefs.household, sales ?? {}) : null;
  const reasons = plan ? plan.days.flatMap((d) => Object.values(d.why ?? {}).filter(Boolean)) : [];

  // Fresh things bought for an earlier week and ticked off: offered as leftovers to use up.
  const offer = [...new Set(state.list
    .filter((i) => i.done && i.week && i.week < start && ['Produce', 'Dairy', 'Meat', 'Bakery'].includes(i.aisle ?? ''))
    .map((i) => baseName(i.name ?? i.text.split(' · ')[0])))].slice(0, 16);
  const toggleLeftover = (name: string) => update((st) => {
    const live = st.leftovers.filter((l) => l.until > Date.now());
    return { leftovers: live.some((l) => l.name === name) ? live.filter((l) => l.name !== name) : [...live, { name, until: Date.now() + 7 * 864e5 }] };
  });
  const chips = [...new Set([...leftovers.map((l) => l.name), ...offer])];
  const leftoverCard = chips.length ? (
    <Card style={{ padding: 14, gap: 10 }}>
      <Label style={{ fontSize: 12 }}>Use up what&apos;s left</Label>
      <Body style={{ fontSize: 14, color: c.muted }}>Tap what you still have from last week. The plan uses it first.</Body>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {chips.map((n) => <Chip key={n} label={n.charAt(0).toUpperCase() + n.slice(1)} on={leftovers.some((l) => l.name === n)} onPress={() => toggleLeftover(n)} />)}
      </View>
    </Card>
  ) : null;
  const cooking = useMemo(() => (plan ? plannedCooking(plan, s, state.prefs.household) : []), [plan, s, state.prefs.household]);
  const inList = plan ? state.list.some((i) => i.week === plan.start) : false;

  // Freezer meals that have been eaten come off the stash once their day is over.
  useEffect(() => {
    const t = today();
    const due = state.plans.flatMap((p) => p.days.filter((d) => d.date < t && !d.settled && d.frozen?.length).map((d) => ({ p: p.start, d })));
    if (!due.length) return;
    update((st) => {
      const freezer = st.freezer.map((f) => ({ ...f }));
      for (const { d } of due) for (const slot of d.frozen ?? []) {
        let need = st.prefs.household;
        for (const f of freezer) if (f.dish === d.meals[slot] && need > 0) {
          const take = Math.min(need, f.servings);
          f.servings -= take;
          need -= take;
        }
      }
      const plans = st.plans.map((p) => ({ ...p, days: p.days.map((d) => (d.date < t && d.frozen?.length ? { ...d, settled: true } : d)) }));
      return { freezer: freezer.filter((f) => f.servings > 0), plans };
    });
  }, [state.plans, update]);

  // The next get-ahead moment, for the card at the top.
  const nextMoment = moments(openJobs(state).filter((j) => j.when > Date.now() - 2 * 36e5))[0];

  const addWeek = () => {
    if (!plan) return;
    const items = weekListItems(plan, s, state.prefs.household, state.units === 'imperial', state.pantry);
    update((st) => ({ list: [...st.list.filter((i) => i.week !== plan.start), ...items] }));
    router.push('/list');
  };

  const startDate = parseDay(start);
  const eyebrow = `Week of ${startDate.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })} · Grocery day ${WEEKDAYS[s.groceryDay]}`;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: plan ? 120 : 40, gap: 16 }}>
        <View style={{ gap: 2 }}>
          <Label>{eyebrow}</Label>
          <Title>{which === 'this' ? 'This week' : 'Next week'}</Title>
        </View>
        <Segmented<'this' | 'next'> options={[{ id: 'this', label: 'This week' }, { id: 'next', label: 'Next week' }]} value={which} onChange={setWhich} />

        {leftoverCard}

        {!plan ? (
          <Card style={{ padding: 18, gap: 12 }}>
            <Text style={{ fontFamily: F.display, fontSize: 22, color: c.text }}>PLAN 7 DAYS IN ONE TAP</Text>
            <Body style={{ color: c.muted }}>
              ReadyMade picks {s.slots.map((x) => SLOT_LABEL[x].toLowerCase()).join(', ') || 'meals'} from your preferences, mixes up proteins, and favours recipes that share fresh ingredients so less goes to waste. Swap or lock anything after.
            </Body>
            {s.useSales && area ? <Body style={{ fontSize: 14, color: c.muted }}>{`It also leans on what's on sale near ${area} this week${s.budget ? ` and keeps to your $${s.budget} budget` : ''}.`}</Body> : null}
            <Button label={loadingSales ? 'Checking this week\'s sales…' : 'Plan my week'} icon="calendar" onPress={make} disabled={!s.slots.length || loadingSales} />
            {loadingSales ? <ActivityIndicator color={c.link} /> : null}
            <Pressable onPress={() => router.push('/settings')} accessibilityRole="link" hitSlop={6}>
              <Text style={{ fontFamily: F.body, fontSize: 13, color: c.link }}>Change grocery day or which meals get planned</Text>
            </Pressable>
          </Card>
        ) : (
          <>
            {cost !== null || reasons.length ? (
              <Card style={{ padding: 14, gap: 4 }}>
                {cost !== null ? (
                  <Text style={{ fontFamily: F.display, fontSize: 24, color: s.budget && cost > s.budget ? c.danger : c.money }}>
                    {`ABOUT $${cost} THIS WEEK${s.budget ? ` · BUDGET $${s.budget}` : ''}`}
                  </Text>
                ) : null}
                <Body style={{ fontSize: 13, color: c.muted }}>
                  {[
                    reasons.length ? `${reasons.length} ${reasons.length === 1 ? 'meal uses' : 'meals use'} this week's sales or your leftovers.` : '',
                    s.budget && cost !== null && cost > s.budget ? 'Over budget: shuffle, or swap a pricier meal.' : '',
                    'Costs are estimates.',
                  ].filter(Boolean).join(' ')}
                </Body>
              </Card>
            ) : null}
            <Pressable onPress={() => router.push('/prep')} accessibilityRole="button">
              <Card style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Feather name="clock" size={20} color={c.link} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: F.bodySemi, fontSize: 15, color: c.text }}>
                    {nextMoment ? `${momentTitle(nextMoment.when, nextMoment.jobs, state.routine)} · ${new Date(nextMoment.when).toLocaleString('en-CA', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : 'Get ahead'}
                  </Text>
                  <Text numberOfLines={2} style={{ fontFamily: F.body, fontSize: 13, color: c.muted }}>
                    {nextMoment ? nextMoment.jobs.map((j) => j.text).join(' · ') : 'Nothing to thaw or prep ahead right now.'}
                  </Text>
                </View>
                <Feather name="chevron-right" size={18} color={c.muted} />
              </Card>
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button label={loadingSales ? 'Checking sales…' : 'Shuffle'} icon="shuffle" kind="secondary" onPress={make} disabled={loadingSales} style={{ flex: 1 }} />
              <Button label="Settings" icon="sliders" kind="secondary" onPress={() => router.push('/settings')} style={{ flex: 1 }} />
            </View>
            <Body style={{ fontSize: 13, color: c.muted }}>
              {cooking.length} things to cook. Shuffle replaces everything that isn&apos;t locked.
            </Body>

            {plan.days.map((day, i) => {
              const slots = slotsFor(day.date, s, day);
              const isToday = day.date === today();
              const past = day.date < today();
              return (
                <Card key={day.date} style={{ overflow: 'hidden', opacity: past ? 0.6 : 1, borderColor: isToday ? c.accent : c.line }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingTop: 12, paddingBottom: 6 }}>
                    <Text style={{ fontFamily: F.display, fontSize: 20, color: isToday ? c.link : c.text }}>{dayLabel(day.date).toUpperCase()}</Text>
                    {i === 0 ? <Label style={{ fontSize: 12 }}>Grocery day</Label> : null}
                  </View>
                  {!slots.length ? <Body style={{ paddingHorizontal: 14, paddingBottom: 12, color: c.muted }}>Nothing to plan.</Body> : null}
                  {slots.map((slot) => {
                    if (slot === 'lunch' && lunchIsLeftovers(plan, i, s)) {
                      const last = getDish(plan.days[i - 1].meals.dinner ?? '');
                      return (
                        <View key={slot} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 8 }}>
                          <View style={{ width: 52, height: 52, borderRadius: 10, backgroundColor: c.field, alignItems: 'center', justifyContent: 'center' }}>
                            <Feather name="package" size={20} color={c.muted} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Label style={{ fontSize: 11 }}>Lunch · leftovers</Label>
                            <Text numberOfLines={2} style={{ fontFamily: F.bodyMedium, fontSize: 15, color: c.text }}>{last?.name ?? 'Last night\'s dinner'}</Text>
                          </View>
                        </View>
                      );
                    }
                    const dish = day.meals[slot] ? getDish(day.meals[slot]!) : undefined;
                    const locked = day.locked.includes(slot);
                    const skipped = day.skipped.includes(slot);
                    const reheat = !!day.again?.includes(slot) || !!day.frozen?.includes(slot);
                    const canFreeze = !!dish && !reheat && !!prepOf(dish.id)?.freezes && slot !== 'snack';
                    const doubled = !!day.double?.includes(slot);
                    return (
                      <View key={slot}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14, paddingRight: 6, paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.line }}>
                        <Pressable
                          onPress={dish ? () => router.push({ pathname: '/recipe/[id]', params: { id: dish.id } }) : () => setPlan(swapSlot(plan, i, slot, state.prefs, taste))}
                          accessibilityRole="button"
                          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                          <View style={{ width: 52, height: 52, borderRadius: 10, overflow: 'hidden', backgroundColor: c.field, alignItems: 'center', justifyContent: 'center' }}>
                            {dish ? <DishArt dish={dish} size="thumb" /> : <Feather name={skipped ? 'coffee' : 'plus'} size={20} color={c.muted} />}
                          </View>
                          <View style={{ flex: 1 }}>
                            <Label style={{ fontSize: 11 }}>{slot === 'snack' ? 'Snack batch' : SLOT_LABEL[slot]}{dish ? ` · ${minutesLabel(dish.minutes)}` : ''}</Label>
                            <Text numberOfLines={2} style={{ fontFamily: F.bodyMedium, fontSize: 15, color: dish ? c.text : c.muted }}>
                              {dish ? dish.name : skipped ? 'Eating out or leftovers. Tap to plan.' : 'Nothing matches your filters. Tap to try again.'}
                            </Text>
                            {dish && day.why?.[slot] ? (
                              <Text numberOfLines={1} style={{ fontFamily: F.body, fontSize: 12, color: c.money }}>{day.why[slot]}</Text>
                            ) : null}
                            {doubled ? <Text numberOfLines={1} style={{ fontFamily: F.body, fontSize: 12, color: c.link }}>Cooking double: half goes in the freezer</Text> : null}
                          </View>
                        </Pressable>
                        {dish ? (
                          <>
                            {canFreeze ? <Tool icon="archive" label={doubled ? 'Don\'t cook extra' : 'Double it and freeze half'} on={doubled} onPress={() => setPlan(setDouble(plan, i, slot, !doubled))} /> : null}
                            <Tool icon={locked ? 'lock' : 'unlock'} label={locked ? 'Unlock' : 'Lock this meal'} on={locked} onPress={() => setPlan(setSlot(plan, i, slot, { locked: !locked }))} />
                            <Tool icon="refresh-cw" label="Swap for another" onPress={() => setPlan(swapSlot(plan, i, slot, state.prefs, taste))} />
                            <Tool icon="x" label="Skip this meal" onPress={() => setPlan(setSlot(plan, i, slot, { skipped: true, locked: false }))} />
                          </>
                        ) : null}
                      </View>
                      {slot === 'dinner' && dish ? <SideRow side={day.side} onSwap={() => setPlan(swapSide(plan, i, state.prefs, false, taste))} onRemove={() => setPlan(swapSide(plan, i, state.prefs, true))} /> : null}
                      </View>
                    );
                  })}
                </Card>
              );
            })}
          </>
        )}
      </ScrollView>

      {plan ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, backgroundColor: c.nav, borderTopWidth: 1, borderTopColor: c.navLine }}>
          <Button label={inList ? 'Update my list' : 'Add week to list'} icon="check-square" onPress={addWeek} disabled={!cooking.length} />
          <Text style={{ fontFamily: F.body, fontSize: 12, color: c.muted, textAlign: 'center', marginTop: 6 }}>
            Scaled for {state.prefs.household} {state.prefs.household === 1 ? 'person' : 'people'}. Salt, oil and other staples are left off.
          </Text>
        </View>
      ) : null}
    </Screen>
  );
}
