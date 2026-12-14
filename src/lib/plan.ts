// The weekly meal plan: which week it is, filling it from the library, and turning
// it into one merged grocery list.
import { fitsDiet, fitsPrefs, library, proteinGroup, type Dish, type Prefs } from './library';
import { baseName } from './pantry';
import { formatAmount, recipes, type Ingredient } from './recipes';
import type { ListItem, PlanDay, PlanSettings, Slot, WeekPlan } from './store';

export const SLOTS: { id: Slot; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snack', label: 'Snack' },
];
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parseDay = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const today = () => iso(new Date());

/** The grocery day that starts the current week (today if today is grocery day). */
export function weekStart(groceryDay: number, now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() - ((d.getDay() - groceryDay + 7) % 7));
  return iso(d);
}

/** The week after the one starting on `start`. */
export function nextWeek(start: string) {
  const s = parseDay(start);
  return iso(new Date(s.getFullYear(), s.getMonth(), s.getDate() + 7));
}

export function emptyWeek(start: string): WeekPlan {
  return { start, days: weekDates(start).map((date) => ({ date, meals: {}, locked: [], skipped: [] })), seed: Date.now() };
}

/** Saves a week's plan and drops weeks that are over. */
export function putPlan(plans: WeekPlan[], plan: WeekPlan, currentStart: string): WeekPlan[] {
  return [...plans.filter((p) => p.start !== plan.start && p.start >= currentStart), plan].sort((a, b) => a.start.localeCompare(b.start));
}

export const planFor = (plans: WeekPlan[], start: string) => plans.find((p) => p.start === start) ?? null;

export function weekDates(start: string) {
  const s = parseDay(start);
  return Array.from({ length: 7 }, (_, i) => iso(new Date(s.getFullYear(), s.getMonth(), s.getDate() + i)));
}

export function dayLabel(date: string) {
  const d = parseDay(date);
  if (date === today()) return 'Today';
  return `${WEEKDAYS[d.getDay()].slice(0, 3)} ${d.getDate()}`;
}

const isWeekend = (date: string) => [0, 6].includes(parseDay(date).getDay());

/** Which slots a given day plans, from the settings. Snacks are made in batches that last
 *  a few days, so they're planned on grocery day and mid-week only. */
export function slotsFor(date: string, s: PlanSettings, day?: PlanDay): Slot[] {
  const offset = (parseDay(date).getDay() - s.groceryDay + 7) % 7;
  return SLOTS.map((x) => x.id).filter((slot) => {
    if (day?.meals[slot]) return true; // something you added by hand always shows
    if (!s.slots.includes(slot)) return false;
    if (slot === 'lunch' && s.lunchDays === 'weekdays' && isWeekend(date)) return false;
    if (slot === 'snack' && offset !== 0 && offset !== 3) return false;
    return true;
  });
}

/** Lunch is last night's leftovers on this day. */
export function lunchIsLeftovers(plan: WeekPlan, i: number, s: PlanSettings) {
  if (!s.leftoverLunch || i === 0) return false;
  const day = plan.days[i];
  return !day.meals.lunch && slotsFor(day.date, s, day).includes('lunch') && !day.skipped.includes('lunch') && !!plan.days[i - 1].meals.dinner;
}

// Seeded random so "plan my week" is repeatable until you shuffle.
function rng(seed: number) {
  let x = seed % 2147483647 || 1;
  return () => {
    x = (x * 16807) % 2147483647;
    return x / 2147483647;
  };
}

function candidates(slot: Slot, date: string, prefs: Prefs) {
  // Weekends get no time limit: that's when the longer recipes happen.
  const p = isWeekend(date) ? { ...prefs, maxMinutes: null } : prefs;
  if (slot === 'snack') return library.filter((d) => (d.kind === 'snack' || d.kind === 'dessert') && fitsDiet(d, p.diets) && recipes[d.id]);
  const type = slot === 'breakfast' ? 'Breakfast' : slot === 'lunch' ? 'Lunch' : 'Dinner';
  return library.filter((d) => d.kind === 'meal' && d.mealTypes.includes(type) && fitsPrefs(d, p) && recipes[d.id]);
}

// Fresh things that go off, so sharing them across the week cuts waste.
const perishable = (i: Ingredient) => !i.staple && (i.aisle === 'Produce' || i.aisle === 'Dairy' || i.aisle === 'Bakery');

type Ctx = {
  used: Set<string>; fresh: Map<string, number>; cuisines: Map<string, number>; rand: () => number;
  saved: Set<string>; liked: Set<string>; disliked: Set<string>; recent: Set<string>;
};

/** What the planner knows about your taste: saved and loved dishes come up more, "not for us"
 *  dishes never do, and anything cooked in the last two weeks takes a back seat. */
export type Taste = { saved: string[]; liked?: string[]; disliked?: string[]; recent?: string[] };

export function tasteOf(st: { saved: string[]; ratings?: Record<string, 1 | -1>; cooked?: { id: string; at: number }[] }, now = Date.now()): Taste {
  const r = Object.entries(st.ratings ?? {});
  return {
    saved: st.saved,
    liked: r.filter(([, v]) => v > 0).map(([k]) => k),
    disliked: r.filter(([, v]) => v < 0).map(([k]) => k),
    recent: (st.cooked ?? []).filter((c) => now - c.at < 14 * 864e5).map((c) => c.id),
  };
}

function score(d: Dish, ctx: Ctx, slot: Slot, prev?: Dish) {
  let s = ctx.rand() * 6;
  if (ctx.saved.has(d.id)) s += 4;
  if (ctx.liked.has(d.id)) s += 3;
  if (ctx.recent.has(d.id)) s -= 5;
  if (slot === 'lunch' && d.group === 'Meal Prep') s += 3;
  if (prev && slot === 'dinner') {
    if (proteinGroup(d.protein) === proteinGroup(prev.protein)) s -= 6;
    if (d.cuisine === prev.cuisine) s -= 4;
  }
  // Spread cuisines across the week.
  if (slot !== 'snack') s -= (ctx.cuisines.get(d.cuisine) ?? 0) * 2.5;
  // A little credit for reusing fresh things already bought (but not so much it picks one cuisine all week).
  const r = recipes[d.id];
  if (r) {
    let shared = 0;
    for (const i of r.ingredients) if (perishable(i) && i.key !== 'garlic' && ctx.fresh.has(i.key)) shared++;
    s += Math.min(shared, 2) * 1.2;
  }
  return s;
}

function remember(d: Dish, ctx: Ctx) {
  ctx.used.add(d.id);
  if (d.kind === 'meal') ctx.cuisines.set(d.cuisine, (ctx.cuisines.get(d.cuisine) ?? 0) + 1);
  for (const i of recipes[d.id]?.ingredients ?? []) if (perishable(i)) ctx.fresh.set(i.key, (ctx.fresh.get(i.key) ?? 0) + 1);
}

function choose(slot: Slot, date: string, prefs: Prefs, ctx: Ctx, prev?: Dish) {
  const pool = candidates(slot, date, prefs).filter((d) => !ctx.used.has(d.id) && !ctx.disliked.has(d.id));
  let best: Dish | undefined;
  let bestScore = -Infinity;
  for (const d of pool) {
    const s = score(d, ctx, slot, prev);
    if (s > bestScore) {
      best = d;
      bestScore = s;
    }
  }
  return best;
}

/** A side that goes with the dinner: one of its pairings, not already used this week. */
function chooseSide(dinner: Dish, prefs: Prefs, ctx: Ctx, avoid?: string) {
  const options = dinner.pairs
    .map((id) => library.find((d) => d.id === id))
    .filter((d): d is Dish => !!d && d.kind === 'side' && !!recipes[d.id] && fitsDiet(d, prefs.diets) && d.id !== avoid && !ctx.disliked.has(d.id));
  const fresh = options.filter((d) => !ctx.used.has(d.id));
  const pool = fresh.length ? fresh : options;
  const pick = pool[Math.floor(ctx.rand() * pool.length)];
  if (pick) ctx.used.add(pick.id);
  return pick;
}

function makeCtx(seed: number, taste: Taste): Ctx {
  return {
    used: new Set(), fresh: new Map(), cuisines: new Map(), rand: rng(seed),
    saved: new Set(taste.saved), liked: new Set(taste.liked), disliked: new Set(taste.disliked), recent: new Set(taste.recent),
  };
}

/** Fills every open slot. Locked and skipped slots are kept as they are. */
export function fillWeek(base: WeekPlan | null, start: string, s: PlanSettings, prefs: Prefs, taste: Taste, seed = Date.now()): WeekPlan {
  const dates = weekDates(start);
  const ctx = makeCtx(seed, taste);
  const old = base && base.start === start ? base : null;
  // Keep what's locked first so the rest is chosen around it.
  for (const day of old?.days ?? []) for (const slot of day.locked) {
    const id = day.meals[slot];
    const dish = id ? library.find((d) => d.id === id) : undefined;
    if (dish) remember(dish, ctx);
  }
  const days: PlanDay[] = [];
  let prevDinner: Dish | undefined;
  for (const date of dates) {
    const was = old?.days.find((d) => d.date === date);
    const day: PlanDay = { date, meals: {}, locked: was?.locked ?? [], skipped: was?.skipped ?? [] };
    const kept: PlanDay | undefined = was && { ...was, meals: Object.fromEntries(was.locked.map((l) => [l, was.meals[l]])) as PlanDay['meals'] };
    for (const slot of slotsFor(date, s, kept)) {
      if (day.skipped.includes(slot)) continue;
      // With leftover lunches on, lunch after a planned dinner is packed from it, not cooked.
      if (slot === 'lunch' && s.leftoverLunch && days.length && days[days.length - 1].meals.dinner && !day.locked.includes('lunch')) continue;
      if (day.locked.includes(slot) && was?.meals[slot]) {
        day.meals[slot] = was.meals[slot];
        if (slot === 'dinner' && was.side) day.side = was.side;
        continue;
      }
      const pick = choose(slot, date, prefs, ctx, slot === 'dinner' ? prevDinner : undefined);
      if (pick) {
        day.meals[slot] = pick.id;
        remember(pick, ctx);
        if (slot === 'dinner' && s.dinnerSides) day.side = chooseSide(pick, prefs, ctx)?.id;
      }
    }
    prevDinner = day.meals.dinner ? library.find((d) => d.id === day.meals.dinner) : undefined;
    days.push(day);
  }
  return { start, days, seed };
}

/** Swaps one slot for the next best dish that isn't already in the week. */
export function swapSlot(plan: WeekPlan, dayIndex: number, slot: Slot, prefs: Prefs, taste: Taste, withSide = true): WeekPlan {
  const ctx = makeCtx(Date.now(), taste);
  plan.days.forEach((d) => Object.values(d.meals).forEach((id) => {
    const dish = id ? library.find((x) => x.id === id) : undefined;
    if (dish) remember(dish, ctx);
  }));
  const day = plan.days[dayIndex];
  const prev = dayIndex && slot === 'dinner' ? library.find((d) => d.id === plan.days[dayIndex - 1].meals.dinner) : undefined;
  const pick = choose(slot, day.date, prefs, ctx, prev);
  if (!pick) return plan;
  const side = slot === 'dinner' && withSide ? chooseSide(pick, prefs, ctx)?.id : undefined;
  const days = plan.days.map((d, i) =>
    i === dayIndex
      ? { ...d, meals: { ...d.meals, [slot]: pick.id }, skipped: d.skipped.filter((x) => x !== slot), ...(slot === 'dinner' ? { side } : {}) }
      : d,
  );
  return { ...plan, days };
}

/** Another side for the day's dinner, or none if `remove`. */
export function swapSide(plan: WeekPlan, dayIndex: number, prefs: Prefs, remove = false, taste: Taste = { saved: [] }): WeekPlan {
  const day = plan.days[dayIndex];
  const dinner = day.meals.dinner ? library.find((d) => d.id === day.meals.dinner) : undefined;
  let side: string | undefined;
  if (!remove && dinner) {
    const ctx = makeCtx(Date.now(), taste);
    plan.days.forEach((d) => d.side && ctx.used.add(d.side));
    side = chooseSide(dinner, prefs, ctx, day.side)?.id ?? day.side;
  }
  return { ...plan, days: plan.days.map((d, i) => (i === dayIndex ? { ...d, side } : d)) };
}

export function setSlot(plan: WeekPlan, dayIndex: number, slot: Slot, patch: { dish?: string | null; locked?: boolean; skipped?: boolean; side?: string }): WeekPlan {
  const days = plan.days.map((d, i) => {
    if (i !== dayIndex) return d;
    const meals = { ...d.meals };
    if (patch.dish === null) delete meals[slot];
    else if (patch.dish) meals[slot] = patch.dish;
    const toggle = (list: Slot[], on?: boolean) => (on === undefined ? list : on ? [...new Set([...list, slot])] : list.filter((x) => x !== slot));
    const skipped = toggle(d.skipped, patch.skipped);
    if (patch.skipped) delete meals[slot];
    let side = d.side;
    if (patch.side) side = patch.side;
    else if (slot === 'dinner' && (patch.skipped || patch.dish !== undefined)) side = undefined;
    return { ...d, meals, locked: toggle(d.locked, patch.locked), skipped: patch.dish ? skipped.filter((x) => x !== slot) : skipped, side };
  });
  return { ...plan, days };
}

/** Every planned dish with how many servings to cook. */
export function plannedCooking(plan: WeekPlan, s: PlanSettings, household: number) {
  const out: { dish: string; servings: number; date: string; slot: Slot | 'side' }[] = [];
  plan.days.forEach((day, i) => {
    if (day.side && day.meals.dinner) out.push({ dish: day.side, servings: household, date: day.date, slot: 'side' });
    for (const slot of slotsFor(day.date, s, day)) {
      const id = day.meals[slot];
      if (!id) continue;
      if (slot === 'lunch' && lunchIsLeftovers(plan, i, s)) continue; // packed from last night
      let servings = household;
      if (slot === 'snack') servings = recipes[id]?.serves ?? household; // snacks are made as one batch
      if (slot === 'dinner' && plan.days[i + 1] && lunchIsLeftovers(plan, i + 1, s)) servings += 1;
      out.push({ dish: id, servings, date: day.date, slot });
    }
  });
  return out;
}

/** Merges the week's recipes into grocery list items, one line per ingredient and unit.
 *  Pantry items (pantry.ts baseName form) are left off: they're assumed to be at home. */
export function weekListItems(plan: WeekPlan, s: PlanSettings, household: number, imperial: boolean, pantry: string[] = []): ListItem[] {
  const stocked = new Set(pantry);
  const merged = new Map<string, { ing: Ingredient; total: number; dishes: Set<string> }>();
  for (const cook of plannedCooking(plan, s, household)) {
    const r = recipes[cook.dish];
    if (!r) continue;
    const scale = cook.servings / r.serves;
    const name = library.find((d) => d.id === cook.dish)?.name ?? cook.dish;
    for (const ing of r.ingredients) {
      if (ing.staple || stocked.has(baseName(ing.name))) continue;
      const k = `${ing.key}|${ing.unit}`;
      const m = merged.get(k) ?? { ing, total: 0, dishes: new Set<string>() };
      m.total += ing.amount * scale;
      m.dishes.add(name);
      merged.set(k, m);
    }
  }
  const stamp = Date.now();
  return [...merged.values()].map(({ ing, total, dishes }, n) => {
    // You can't buy 3¾ carrots: whole items round up.
    const qty = ing.unit === '' || ing.unit === 'cloves' ? Math.ceil(total - 0.01) : total;
    const amount = ing.unit === 'taste' ? '' : formatAmount(qty, ing.unit, 1, imperial);
    const list = [...dishes];
    return {
      id: `week-${plan.start}-${n}-${stamp}`,
      text: amount ? `${ing.name} · ${amount}` : ing.name,
      name: ing.name,
      key: ing.key,
      aisle: ing.aisle,
      done: false,
      from: list.length > 2 ? `${list.length} meals this week` : list.join(', '),
      week: plan.start,
    };
  });
}
