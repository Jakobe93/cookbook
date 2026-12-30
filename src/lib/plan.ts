// The weekly meal plan: which week it is, filling it from the library, and turning
// it into one merged grocery list.
import finding from '@/data/finding.json';
import { fitsDiet, fitsPrefs, library, proteinGroup, type Dish, type Prefs } from './library';
import { searchTerm } from './flyerMatch';
import { baseName } from './pantry';
import { formatAmount, recipes, type Ingredient } from './recipes';
import { prepTags, stalePenalty, type MeatMode } from './prep';
import { saleTermFor } from './sales';
import type { ListItem, PlanDay, PlanSettings, Slot, WeekPlan } from './store';

export const SLOTS: { id: Slot; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snack', label: 'Snack' },
];
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const addIso = (date: string, n: number) => {
  const d = parseDay(date);
  return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
};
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

// Dishes with an ingredient rated 3 in data/availability.tsv (specialty or import only). The planner
// leaves them out so a planned week can be bought in one shop; saving or liking one lets it back in.
const hardToFind = new Set(
  Object.entries(finding as unknown as Record<string, Record<string, [number, string, string]>>)
    .filter(([, items]) => Object.values(items).some(([level]) => level === 3))
    .map(([id]) => id),
);
const buyable = (d: Dish, ctx: Ctx) => !hardToFind.has(d.id) || ctx.saved.has(d.id) || ctx.liked.has(d.id);

// Fresh things that go off, so sharing them across the week cuts waste.
const perishable = (i: Ingredient) => !i.staple && (i.aisle === 'Produce' || i.aisle === 'Dairy' || i.aisle === 'Bakery');

type Ctx = {
  used: Set<string>; fresh: Map<string, number>; cuisines: Map<string, number>; rand: () => number;
  saved: Set<string>; liked: Set<string>; disliked: Set<string>; recent: Set<string>;
  sales: Record<string, string>; useUp: Set<string>; perServing: number | null;
  /** How many planned meals already use each sale item. */
  saleUsed: Map<string, number>;
  meat: MeatMode; planOvers: boolean; overs: number; showcase: (id: string) => boolean;
  /** Day of the week being filled, counted from grocery day. */
  offset: number;
};

/** What the planner knows about your taste: saved and loved dishes come up more, "not for us"
 *  dishes never do, and anything cooked in the last two weeks takes a back seat. */
export type Taste = {
  saved: string[]; liked?: string[]; disliked?: string[]; recent?: string[];
  /** This week's flyer sales near the user (sales.ts): term -> store. */
  sales?: Record<string, string>;
  /** Leftover ingredients to use up (pantry.ts baseName form). */
  useUp?: string[];
  /** Weekly grocery budget and how many servings it has to cover. */
  budget?: { amount: number; servings: number } | null;
  /** From your routine (prep.ts): fresh or frozen meat, busy nights, cook once eat twice. */
  meat?: MeatMode;
  busyDays?: number[];
  planOvers?: boolean;
  /** Freezer stash meals not already planned: dish id and servings. */
  stash?: { dish: string; servings: number }[];
  /** Dinners to favour strongly: the first week shows ones with a photo. */
  showcase?: (id: string) => boolean;
};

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
  if (slot === 'dinner' && ctx.showcase(d.id)) s += 8;
  if (ctx.saved.has(d.id)) s += 4;
  if (ctx.liked.has(d.id)) s += 3;
  if (ctx.recent.has(d.id)) s -= 5;
  if (slot === 'lunch' && d.group === 'Meal Prep') s += 3;
  if (prev && slot === 'dinner') {
    if (proteinGroup(d.protein) === proteinGroup(prev.protein)) s -= 6;
    if (d.cuisine === prev.cuisine) s -= 4;
  }
  const fit = fitOf(d, ctx);
  s += Math.min(fit.leftovers.length, 2) * 3;
  // A sale item earns credit for its first two meals of the week, so one deal doesn't take over the plan.
  const fresh = (x: { name: string }) => (ctx.saleUsed.get(x.name) ?? 0) < 2;
  s += Math.min(fit.saleProtein.filter(fresh).length * 3 + fit.saleOther.filter(fresh).length, 4);
  if (ctx.perServing && d.cost) {
    const cost = estCost(d, ctx);
    if (cost > ctx.perServing) s -= (cost - ctx.perServing) * 2.5;
  }
  // Delicate things (fish, berries, salad greens) early in the week, while they're fresh.
  if (slot !== 'snack') s -= stalePenalty(d.id, ctx.offset, ctx.meat);
  // Dishes that are good twice come up more when "cook once, eat twice" has room left this week.
  if (slot === 'dinner' && ctx.planOvers && ctx.overs < 2 && canTwice(d.id)) s += 2;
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

/** What in this dish uses leftovers or this week's sales. */
function fitOf(d: Dish, ctx: Pick<Ctx, 'sales' | 'useUp'>) {
  const leftovers: string[] = [];
  const saleProtein: { name: string; store: string }[] = [];
  const saleOther: { name: string; store: string }[] = [];
  for (const i of recipes[d.id]?.ingredients ?? []) {
    if (i.staple) continue;
    const b = baseName(i.name);
    if (ctx.useUp.has(b) && !leftovers.includes(b)) leftovers.push(b);
    const term = saleTermFor(searchTerm(i.name), ctx.sales);
    if (term) (i.aisle === 'Meat' || term === 'tofu' ? saleProtein : saleOther).push({ name: term, store: ctx.sales[term] });
  }
  return { leftovers, saleProtein, saleOther };
}

/** Per-serving cost estimate, a little lower when the main protein is on sale. */
function estCost(d: Dish, ctx: Pick<Ctx, 'sales' | 'useUp'>) {
  return d.cost * (fitOf(d, ctx).saleProtein.length ? 0.8 : 1);
}

/** One line on why a dish made the plan, if there's a reason worth showing. */
function whyOf(d: Dish, ctx: Pick<Ctx, 'sales' | 'useUp'>): string | undefined {
  const f = fitOf(d, ctx);
  if (f.leftovers.length) return `Uses up your ${f.leftovers.slice(0, 2).join(' and ')}`;
  const sale = f.saleProtein[0] ?? f.saleOther[0];
  return sale ? `${sale.name[0].toUpperCase()}${sale.name.slice(1)} on sale at ${sale.store}` : undefined;
}

function remember(d: Dish, ctx: Ctx) {
  ctx.used.add(d.id);
  // Leftovers are used once; sale items count toward their two meals.
  const fit = fitOf(d, ctx);
  fit.leftovers.forEach((b) => ctx.useUp.delete(b));
  [...fit.saleProtein, ...fit.saleOther].forEach((x) => ctx.saleUsed.set(x.name, (ctx.saleUsed.get(x.name) ?? 0) + 1));
  if (d.kind === 'meal') ctx.cuisines.set(d.cuisine, (ctx.cuisines.get(d.cuisine) ?? 0) + 1);
  for (const i of recipes[d.id]?.ingredients ?? []) if (perishable(i)) ctx.fresh.set(i.key, (ctx.fresh.get(i.key) ?? 0) + 1);
}

const canTwice = (id: string) => !!prepTags[id]?.twice && (prepTags[id]?.keeps ?? 0) >= 3;

function choose(slot: Slot, date: string, prefs: Prefs, ctx: Ctx, prev?: Dish, maxMinutes?: number) {
  let pool = candidates(slot, date, prefs).filter((d) => !ctx.used.has(d.id) && !ctx.disliked.has(d.id));
  const easy = pool.filter((d) => buyable(d, ctx));
  if (easy.length) pool = easy;
  if (maxMinutes) {
    const quick = pool.filter((d) => d.minutes <= maxMinutes);
    if (quick.length) pool = quick;
  }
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
    .filter((d): d is Dish => !!d && d.kind === 'side' && !!recipes[d.id] && fitsDiet(d, prefs.diets) && d.id !== avoid && !ctx.disliked.has(d.id) && buyable(d, ctx));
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
    sales: taste.sales ?? {}, useUp: new Set(taste.useUp), saleUsed: new Map(), perServing: taste.budget && taste.budget.servings ? taste.budget.amount / taste.budget.servings : null,
    meat: taste.meat ?? 'fresh', planOvers: !!taste.planOvers, showcase: taste.showcase ?? (() => false), overs: 0, offset: 0,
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
  const stash = (taste.stash ?? []).map((x) => ({ ...x }));
  const per = Math.max(1, prefs.household ?? 2);
  /** Dinners already promised to a later night by "cook once, eat twice": date -> dish. */
  const again = new Map<string, string>();
  const openDinner = (date: string) => {
    const w = old?.days.find((d) => d.date === date);
    return !w?.locked.includes('dinner') && !w?.skipped.includes('dinner') && slotsFor(date, s).includes('dinner');
  };
  for (const [i, date] of dates.entries()) {
    ctx.offset = i;
    const was = old?.days.find((d) => d.date === date);
    const day: PlanDay = { date, meals: {}, locked: was?.locked ?? [], skipped: was?.skipped ?? [] };
    const keep = (k: 'again' | 'frozen' | 'double') => {
      const v = (was?.[k] ?? []).filter((x) => day.locked.includes(x));
      if (v.length) day[k] = v;
    };
    keep('again'); keep('frozen'); keep('double');
    const kept: PlanDay | undefined = was && { ...was, meals: Object.fromEntries(was.locked.map((l) => [l, was.meals[l]])) as PlanDay['meals'] };
    const busy = (taste.busyDays ?? []).includes(parseDay(date).getDay());
    for (const slot of slotsFor(date, s, kept)) {
      if (day.skipped.includes(slot)) continue;
      // With leftover lunches on, lunch after a planned dinner is packed from it, not cooked.
      if (slot === 'lunch' && s.leftoverLunch && days.length && days[days.length - 1].meals.dinner && !day.locked.includes('lunch')) continue;
      if (day.locked.includes(slot) && was?.meals[slot]) {
        day.meals[slot] = was.meals[slot];
        if (was.why?.[slot]) day.why = { ...day.why, [slot]: was.why[slot] };
        if (slot === 'dinner' && was.side) day.side = was.side;
        continue;
      }
      if (slot === 'dinner' && again.has(date)) {
        const id = again.get(date)!;
        day.meals.dinner = id;
        day.again = ['dinner'];
        day.why = { ...day.why, dinner: `Second night of ${WEEKDAYS[parseDay(addIso(date, -2)).getDay()]}'s double batch` };
        continue;
      }
      if (slot === 'dinner' && busy) {
        const st = stash.find((x) => x.servings >= per && !ctx.disliked.has(x.dish) && library.some((d) => d.id === x.dish));
        if (st) {
          st.servings -= per;
          day.meals.dinner = st.dish;
          day.frozen = ['dinner'];
          day.why = { ...day.why, dinner: 'Busy night: from your freezer stash' };
          continue;
        }
      }
      const pick = choose(slot, date, prefs, ctx, slot === 'dinner' ? prevDinner : undefined, slot === 'dinner' && busy ? 25 : undefined);
      if (pick) {
        day.meals[slot] = pick.id;
        const why = slot === 'dinner' && busy && pick.minutes <= 25 ? `Busy night: ready in ${pick.minutes} minutes` : whyOf(pick, ctx);
        if (why) day.why = { ...day.why, [slot]: why };
        remember(pick, ctx);
        if (slot === 'dinner' && s.dinnerSides) day.side = chooseSide(pick, prefs, ctx)?.id;
        // Cook once, eat twice: the same dinner again two nights later.
        const later = dates[i + 2];
        if (slot === 'dinner' && ctx.planOvers && ctx.overs < 2 && canTwice(pick.id) && later && openDinner(later)) {
          again.set(later, pick.id);
          ctx.overs++;
        }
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
      ? { ...clearFlags(d, slot), meals: { ...d.meals, [slot]: pick.id }, why: { ...d.why, [slot]: whyOf(pick, ctx) }, skipped: d.skipped.filter((x) => x !== slot), ...(slot === 'dinner' ? { side } : {}) }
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

/** A day without the again/frozen/double marks on one slot (its dish is changing). */
function clearFlags(d: PlanDay, slot: Slot): PlanDay {
  const out = { ...d };
  for (const k of ['again', 'frozen', 'double'] as const) {
    const v = d[k]?.filter((x) => x !== slot);
    if (v?.length) out[k] = v;
    else delete out[k];
  }
  return out;
}

/** Turns "cook a second batch to freeze" on or off for a slot. */
export function setDouble(plan: WeekPlan, dayIndex: number, slot: Slot, on: boolean): WeekPlan {
  return {
    ...plan,
    days: plan.days.map((d, i) => {
      if (i !== dayIndex) return d;
      const v = (d.double ?? []).filter((x) => x !== slot);
      const out: PlanDay = { ...d, double: on ? [...v, slot] : v };
      if (!out.double?.length) delete out.double;
      return out;
    }),
  };
}

export function setSlot(plan: WeekPlan, dayIndex: number, slot: Slot, patch: { dish?: string | null; locked?: boolean; skipped?: boolean; side?: string }): WeekPlan {
  const days = plan.days.map((raw, i) => {
    if (i !== dayIndex) return raw;
    const d = patch.dish !== undefined || patch.skipped ? clearFlags(raw, slot) : raw;
    const meals = { ...d.meals };
    if (patch.dish === null) delete meals[slot];
    else if (patch.dish) meals[slot] = patch.dish;
    const toggle = (list: Slot[], on?: boolean) => (on === undefined ? list : on ? [...new Set([...list, slot])] : list.filter((x) => x !== slot));
    const skipped = toggle(d.skipped, patch.skipped);
    if (patch.skipped) delete meals[slot];
    let side = d.side;
    if (patch.side) side = patch.side;
    else if (slot === 'dinner' && (patch.skipped || patch.dish !== undefined)) side = undefined;
    const why = patch.dish !== undefined || patch.skipped ? { ...d.why, [slot]: undefined } : d.why;
    return { ...d, meals, why, locked: toggle(d.locked, patch.locked), skipped: patch.dish ? skipped.filter((x) => x !== slot) : skipped, side };
  });
  return { ...plan, days };
}

/** Every planned dish with how many servings to cook. */
/** The earlier day whose double batch a day's "again" meal comes from, if it's still planned. */
export function againSource(plan: WeekPlan, dayIndex: number, slot: Slot) {
  const id = plan.days[dayIndex]?.meals[slot];
  for (let k = dayIndex - 1; k >= 0; k--) {
    const d = plan.days[k];
    if (d.meals[slot] === id && !d.again?.includes(slot) && !d.frozen?.includes(slot)) return k;
  }
  return -1;
}

export type PlannedCook = {
  dish: string; servings: number; date: string; slot: Slot | 'side';
  /** Reheated from the freezer stash: thaw it, nothing to buy. */
  fromFreezer?: boolean;
  /** Extra servings cooked to freeze. */
  freezeExtra?: number;
};

/** Every planned dish with how many servings to cook. */
export function plannedCooking(plan: WeekPlan, s: PlanSettings, household: number) {
  const out: PlannedCook[] = [];
  const extra = new Map<string, number>(); // "day:slot" -> servings to cook for a later "again" night
  plan.days.forEach((day, i) => {
    for (const slot of day.again ?? []) {
      const k = againSource(plan, i, slot);
      if (k >= 0) extra.set(`${k}:${slot}`, (extra.get(`${k}:${slot}`) ?? 0) + household);
    }
  });
  plan.days.forEach((day, i) => {
    if (day.side && day.meals.dinner && !day.frozen?.includes('dinner')) out.push({ dish: day.side, servings: household, date: day.date, slot: 'side' });
    for (const slot of slotsFor(day.date, s, day)) {
      const id = day.meals[slot];
      if (!id) continue;
      if (slot === 'lunch' && lunchIsLeftovers(plan, i, s)) continue; // packed from last night
      if (day.again?.includes(slot) && againSource(plan, i, slot) >= 0) continue; // cooked earlier in the week
      if (day.frozen?.includes(slot)) {
        out.push({ dish: id, servings: 0, date: day.date, slot, fromFreezer: true });
        continue;
      }
      let servings = household;
      if (slot === 'snack') servings = recipes[id]?.serves ?? household; // snacks are made as one batch
      if (slot === 'dinner' && plan.days[i + 1] && lunchIsLeftovers(plan, i + 1, s)) servings += 1;
      servings += extra.get(`${i}:${slot}`) ?? 0;
      const freezeExtra = day.double?.includes(slot) ? household : undefined;
      if (freezeExtra) servings += freezeExtra;
      out.push({ dish: id, servings, date: day.date, slot, freezeExtra });
    }
  });
  return out;
}

/** Rough cost of the week's cooking from per-serving estimates (sales taken into account). Null if
 *  too many dishes have no estimate (imported recipes). */
export function weekCost(plan: WeekPlan, s: PlanSettings, household: number, sales: Record<string, string> = {}) {
  let total = 0;
  let known = 0;
  const all = plannedCooking(plan, s, household);
  for (const c of all) {
    const d = library.find((x) => x.id === c.dish);
    if (!d?.cost) continue;
    total += estCost(d, { sales, useUp: new Set() }) * c.servings;
    known++;
  }
  return all.length && known / all.length >= 0.7 ? Math.round(total * (all.length / known)) : null;
}

/** How many servings the planner will cook this week, for splitting a budget across them. */
export function plannedServings(start: string, s: PlanSettings, household: number) {
  let n = 0;
  weekDates(start).forEach((date, i) => {
    for (const slot of slotsFor(date, s)) {
      if (slot === 'lunch' && s.leftoverLunch && i > 0) continue;
      n += slot === 'snack' ? 1 : household;
    }
  });
  return Math.max(1, n);
}

// Spoons, cups and millilitres of the same thing add up on one line, counted in teaspoons.
const IN_TSP: Record<string, number> = { ml: 0.2, tsp: 1, tbsp: 3, cup: 48 };

/** Merges the week's recipes into grocery list items, one line per ingredient and kind of unit.
 *  Pantry items (pantry.ts baseName form) are left off: they're assumed to be at home. */
export function weekListItems(plan: WeekPlan, s: PlanSettings, household: number, imperial: boolean, pantry: string[] = []): ListItem[] {
  const stocked = new Set(pantry);
  const merged = new Map<string, { ing: Ingredient; total: number; dishes: Set<string>; units: Set<string> }>();
  for (const cook of plannedCooking(plan, s, household)) {
    const r = recipes[cook.dish];
    if (!r) continue;
    const scale = cook.servings / r.serves;
    const name = library.find((d) => d.id === cook.dish)?.name ?? cook.dish;
    if (cook.fromFreezer) continue;
    for (const ing of r.ingredients) {
      if (ing.staple || stocked.has(baseName(ing.name))) continue;
      const k = `${ing.key}|${IN_TSP[ing.unit] ? 'volume' : ing.unit}`;
      const m = merged.get(k) ?? { ing, total: 0, dishes: new Set<string>(), units: new Set<string>() };
      m.total += ing.amount * scale * (IN_TSP[ing.unit] ?? 1);
      m.units.add(ing.unit);
      m.dishes.add(name);
      merged.set(k, m);
    }
  }
  const stamp = Date.now();
  return [...merged.values()].map(({ ing, total, dishes, units }, n) => {
    // One unit: keep the recipe's. Mixed: millilitres if a recipe used them, then cups, then spoons.
    const unit = units.size === 1 ? ing.unit : units.has('ml') ? 'ml' : units.has('cup') && total >= 12 ? 'cup' : total >= 3 ? 'tbsp' : 'tsp';
    const sum = total / (IN_TSP[unit] ?? 1);
    // You can't buy 3¾ carrots: whole items round up. Mixed spoons round up to a quarter, never short.
    const qty = unit === '' || unit === 'cloves' ? Math.ceil(sum - 0.01) : units.size > 1 ? Math.ceil(sum * 4 - 0.01) / 4 : sum;
    const amount = unit === 'taste' ? '' : formatAmount(qty, unit, 1, imperial);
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
