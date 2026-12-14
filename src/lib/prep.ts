// Getting ahead: what each dish needs before cooking (thawing, marinating, chopping), and when in
// your week each of those can actually happen. Pure functions; reminders.ts schedules the result.
//
// Food-safety numbers come from Health Canada ("Safely defrosting foods"): about 24 hours in the
// fridge for most meat, 24 hours per 2.5 kg for poultry; cold water changed every 30 minutes, then
// cook right away. How long raw meat keeps once thawed or bought fresh (1-2 days for poultry, ground
// meat and seafood, 3-5 days for roasts, chops and steaks) follows the University of Illinois
// Extension's meat-safety guide. We always plan to the short end of those ranges.
import prepData from '@/data/prep.json';
import { getDish } from './library';
import { recipes, type Ingredient } from './recipes';

export type PrepTask = { days: number; steps?: number[]; text: string };
export type PrepWindow = { min: number; max: number; steps?: number[]; text: string };
export type PrepTags = {
  keeps: number; freezes?: number; twice?: boolean;
  ahead?: PrepTask[]; windows?: PrepWindow[]; thaw?: string[]; nothaw?: string[];
};
export const prepTags = prepData as unknown as Record<string, PrepTags>;
export const prepOf = (id: string): PrepTags | undefined => prepTags[id];

const H = 36e5;
const DAY = 24 * H;

// ---------------------------------------------------------------- what needs thawing

/** live: mussels and clams, bought the day you cook them. short: poultry, ground meat, sausage,
 *  small or sliced cuts and seafood. long: roasts, chops and steaks. cured: bacon, ham, deli
 *  meats and anything already cooked, which don't need planning. */
export type Life = 'live' | 'short' | 'long' | 'cured';

const CURED = /bacon|\bham\b|salami|pepperoni|prosciutto|capicola|soppressata|mortadella|deli|smoked (salmon|trout|meat|turkey)|smoked sausage|kielbasa|hot dogs?|andouille|chouri|cured chorizo|spam|anchov|imitation crab|cooked|\broast (turkey|pork|beef)|pastrami|corned beef(?!\s*brisket)|pigs in a blanket|drippings|black pudding|fish cakes|pulled pork|meatballs|lobster meat|crab meat|guanciale|pancetta|serrano|bbq pork/i;
const LIVE = /mussels|clams|oysters/i;
const SHORT = /chicken|turkey|duck|cornish|ground|sausage|chorizo|stewing|cubed|thinly sliced|very thinly|shaved|diced small|shrimp|scallop|squid|calamari|octopus|fish|cod\b|haddock|salmon|trout|tilapia|halibut|snapper|sea bass|char\b|catfish|pollock|walleye|whitefish|tuna|swordfish|lobster|livers|wings/i;

export function lifeOf(i: Pick<Ingredient, 'name' | 'aisle'>): Life | null {
  if (i.aisle !== 'Meat') return null;
  if (CURED.test(i.name)) return 'cured';
  if (LIVE.test(i.name)) return 'live';
  return SHORT.test(i.name) ? 'short' : 'long';
}

/** Days raw meat keeps in the fridge, bought fresh or once thawed. */
export const fridgeDays = (l: Life) => (l === 'live' ? 0 : l === 'short' ? 1 : l === 'long' ? 3 : 7);

/** Things that come frozen and must be thawed before they're used, whatever you do with meat. */
const BOUGHT_FROZEN: { re: RegExp; hours: number; quick?: string }[] = [
  { re: /phyllo/i, hours: 12 },
  { re: /puff pastry/i, hours: 10, quick: 'Short on time? Puff pastry thaws on the counter in about 40 minutes.' },
  { re: /wrappers|empanada discs/i, hours: 10, quick: 'Short on time? Wrappers thaw on the counter, still sealed, in about an hour.' },
  { re: /(spinach|hash browns|edamame|corn|raspberries|strawberries).*thawed/i, hours: 10, quick: 'Short on time? Use the microwave on defrost.' },
];

/** Rough weight of meat bought by the piece. Only matters for big cuts (over 2.5 kg). */
function grams(i: Ingredient) {
  if (i.unit === 'g') return i.amount;
  if (/whole (chicken|turkey)/i.test(i.name)) return 1800 * (i.amount || 1);
  if (i.unit === '') return 250 * i.amount;
  return 500;
}

export type ThawNeed = {
  name: string; grams: number; life: Life | 'frozen';
  /** Hours it needs in the fridge, and how long it can wait there once thawed. */
  fridgeHours: number; holdHours: number;
  /** What to do if the fridge thaw was missed. */
  quick: string;
};

export type MeatMode = 'fresh' | 'freezer';

const coldWater = (g: number) => {
  const h = g <= 700 ? 1 : g <= 2000 ? 3 : Math.ceil((g / 454) * 0.5);
  return `Forgot? Thaw it in cold water in a sealed bag, changing the water every 30 minutes: about ${h} hour${h === 1 ? '' : 's'}${g <= 700 ? ' for a pack this size' : ''}. Cook it right after, or use the microwave's defrost setting and cook it straight away.`;
};

/** What a dish needs thawed, scaled to the servings being cooked. In "fresh" mode raw meat is only
 *  thawed when it had to be frozen on grocery day (see `schedule`), so this lists it either way and
 *  the caller decides. */
export function thawNeeds(dishId: string, scale = 1): ThawNeed[] {
  const r = recipes[dishId];
  if (!r) return [];
  const tags = prepTags[dishId];
  const out: ThawNeed[] = [];
  for (const i of r.ingredients) {
    const lower = i.name.toLowerCase();
    if (tags?.nothaw?.some((n) => lower.includes(n))) continue;
    const forced = tags?.thaw?.some((n) => lower.includes(n));
    const frozen = i.aisle === 'Frozen' ? BOUGHT_FROZEN.find((b) => b.re.test(i.name)) ?? (forced ? { hours: 10, quick: 'Short on time? Use the microwave on defrost.' } : undefined) : undefined;
    if (frozen) {
      out.push({ name: i.name, grams: 0, life: 'frozen', fridgeHours: frozen.hours, holdHours: 48, quick: frozen.quick ?? 'This one really needs the fridge, so plan for tomorrow if you missed it.' });
      continue;
    }
    const life = lifeOf(i);
    if (!forced && (!life || life === 'cured' || life === 'live')) continue;
    const g = grams(i) * scale;
    // Health Canada: about a day for most meat, a day per 2.5 kg for a big bird or roast.
    const fridgeHours = Math.max(24, Math.ceil(g / 2500) * 24);
    out.push({ name: i.name, grams: g, life: life ?? 'short', fridgeHours, holdHours: fridgeDays(life ?? 'short') * 24, quick: coldWater(g) });
  }
  return out;
}

// ---------------------------------------------------------------- your week

/** When you're around. Times are minutes after midnight. */
export type Routine = {
  /** Days you're out at work (0 = Sunday). */
  workDays: number[];
  /** Leave for work and get home. */
  leave: number; home: number;
  /** When dinner goes on the table, and when the evening "for tomorrow" check comes. */
  dinner: number; evening: number;
  /** Raw meat and fish: bought fresh each week, or kept in the freezer. */
  meat: MeatMode;
  /** Batch the make-ahead jobs into one session after the grocery run. */
  prepDay: boolean;
  /** Notify for each prep moment. */
  nudges: boolean;
  /** Nights with no time to cook: the planner uses the freezer stash or a quick dish. */
  busyDays: number[];
  /** Cook a double batch of a dish that's good twice and serve it again two nights later. */
  planOvers: boolean;
};

export const defaultRoutine: Routine = {
  workDays: [1, 2, 3, 4, 5], leave: 7 * 60 + 30, home: 17 * 60 + 30, dinner: 18 * 60, evening: 20 * 60 + 30,
  meat: 'fresh', prepDay: true, nudges: true, busyDays: [], planOvers: false,
};

const at = (date: string, minutes: number) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, Math.floor(minutes / 60), minutes % 60).getTime();
};
const dateOf = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const addDays = (date: string, n: number) => dateOf(at(date, 12 * 60) + n * DAY);

/** Moments in a day when you're home and could do a prep job. */
export function homeMoments(date: string, r: Routine): number[] {
  const dow = new Date(at(date, 720)).getDay();
  if (r.workDays.includes(dow)) return [at(date, r.leave - 30), at(date, r.home + 15), at(date, r.evening)];
  return [at(date, 9 * 60), at(date, 13 * 60), at(date, 16 * 60), at(date, r.evening)];
}

/** When each meal is eaten, so jobs can be counted back from it. */
export function mealTime(date: string, slot: string, r: Routine) {
  const dow = new Date(at(date, 720)).getDay();
  const work = r.workDays.includes(dow);
  if (slot === 'breakfast') return at(date, work ? r.leave - 45 : 9 * 60);
  if (slot === 'lunch') return work ? at(addDays(date, -1), r.dinner + 60) : at(date, 12 * 60); // packed the night before
  if (slot === 'snack') return at(date, work ? r.home + 60 : 14 * 60);
  return at(date, r.dinner);
}

/** Like pickMoment, but tries to leave `spare` hours before `to` first (slack for a slow thaw, or a
 *  job done the evening before instead of in the morning rush). */
function pickWithSpare(from: number, to: number, spare: number, r: Routine) {
  const easy = pickMoment(from, to - spare * H, r);
  return easy.fits ? easy : pickMoment(from, to, r);
}

/** The latest moment you're home inside [from, to]; if there's none, the moment nearest to it. */
export function pickMoment(from: number, to: number, r: Routine): { when: number; fits: boolean } {
  const days = new Set<string>();
  for (let t = from - DAY; t <= to + DAY; t += DAY) days.add(dateOf(t));
  const all = [...days].flatMap((d) => homeMoments(d, r)).sort((a, b) => a - b);
  const inside = all.filter((t) => t >= from && t <= to);
  if (inside.length) return { when: inside[inside.length - 1], fits: true };
  const before = all.filter((t) => t < from).pop();
  // Too early is safer than too late for anything that needs time; fall back to the last moment before.
  return { when: before ?? from, fits: false };
}

export type Job = {
  id: string;
  kind: 'freeze' | 'thaw' | 'window' | 'ahead' | 'stash';
  dish: string; date: string; slot: string;
  /** When the meal is eaten. */
  cookAt: number;
  text: string;
  /** When to do it, and the window it has to happen in. */
  when: number; from: number; to: number;
  /** False when no moment you're home fits the window (shown with a warning and the fallback). */
  fits: boolean;
  /** What to do if it was missed (thawing). */
  quick?: string;
  /** Part of the grocery-day prep session. */
  prepDay?: boolean;
  /** Recipe steps this job covers. */
  steps?: number[];
  /** Stash jobs: servings going into the freezer. */
  servings?: number;
};

export type Cooking = { dish: string; servings: number; date: string; slot: string; fromFreezer?: boolean; freezeExtra?: number };

const name = (id: string) => getDish(id)?.name ?? id;
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const short = (ing: string) => lowerFirst(ing.split(',')[0].replace(/\s*\(.*\)/, ''));

/** Every prep job for a week of cooking. `shopAt` is when the groceries get home. */
export function schedule(cooking: Cooking[], r: Routine, shopAt: number): Job[] {
  const jobs: Job[] = [];
  const shopDate = dateOf(shopAt);
  for (const c of cooking) {
    const t = mealTime(c.date, c.slot, r);
    const key = `${c.date}:${c.slot}:${c.dish}`;
    const rec = recipes[c.dish];
    if (!rec) continue;
    if (c.fromFreezer) {
      const from = t - 24 * H - 48 * H;
      const to = t - 24 * H;
      const m = pickWithSpare(from, to, 6, r);
      jobs.push({ id: `${key}:stash`, kind: 'thaw', dish: c.dish, date: c.date, slot: c.slot, cookAt: t, text: `Move the frozen ${name(c.dish)} to the fridge`, from, to, ...m,
        quick: 'Forgot? Reheat it from frozen: a covered pot on low with a splash of water, stirring now and then, or the microwave on defrost first.' });
      continue;
    }
    const scale = c.servings / rec.serves;
    for (const n of thawNeeds(c.dish, scale)) {
      if (n.life !== 'frozen' && r.meat === 'fresh') {
        // Bought fresh: fine if it's cooked before it would go off, otherwise freeze it on grocery day.
        if (t - shopAt <= fridgeDays(n.life as Life) * DAY + 12 * H) continue;
        jobs.push({ id: `${key}:freeze:${n.name}`, kind: 'freeze', dish: c.dish, date: c.date, slot: c.slot, cookAt: t,
          text: `Freeze the ${short(n.name)} for ${name(c.dish)} when you get home`, from: shopAt, to: shopAt + 2 * H, when: shopAt, fits: true });
      }
      const from = t - n.fridgeHours * H - n.holdHours * H;
      const to = t - n.fridgeHours * H;
      const m = pickWithSpare(Math.max(from, shopAt), to, 6, r);
      jobs.push({ id: `${key}:thaw:${n.name}`, kind: 'thaw', dish: c.dish, date: c.date, slot: c.slot, cookAt: t,
        text: `Move the ${short(n.name)} to the fridge to thaw for ${name(c.dish)}`, from, to, ...m, quick: n.quick });
    }
    const tags = prepTags[c.dish];
    for (const w of tags?.windows ?? []) {
      const from = t - w.max * H;
      const to = t - w.min * H;
      const m = pickMoment(Math.max(from, shopAt), to, r);
      jobs.push({ id: `${key}:window:${w.text}`, kind: 'window', dish: c.dish, date: c.date, slot: c.slot, cookAt: t, text: w.text, from, to, ...m, steps: w.steps });
    }
    for (const a of tags?.ahead ?? []) {
      if (a.days < 1) continue; // same-day jobs show on the recipe, not as reminders
      const from = Math.max(shopAt, at(addDays(c.date, -a.days), 0));
      const to = t - 2 * H;
      const onPrepDay = r.prepDay && from <= at(shopDate, 23 * 60) && dateOf(from) === shopDate && c.date !== shopDate;
      const when = onPrepDay ? shopAt + H : pickWithSpare(Math.max(from, t - 30 * H), to, 10, r).when;
      jobs.push({ id: `${key}:ahead:${a.text}`, kind: 'ahead', dish: c.dish, date: c.date, slot: c.slot, cookAt: t, text: a.text, from, to, when, fits: true, prepDay: onPrepDay || undefined, steps: a.steps });
    }
    if (c.freezeExtra) {
      const when = at(c.date, r.evening);
      jobs.push({ id: `${key}:stash`, kind: 'stash', dish: c.dish, date: c.date, slot: c.slot, cookAt: t,
        text: `Portion and freeze the extra ${name(c.dish)} (${c.freezeExtra} servings) once it's cool`, from: t, to: t + 4 * H, when, fits: true, servings: c.freezeExtra });
    }
  }
  return jobs.sort((a, b) => a.when - b.when || a.dish.localeCompare(b.dish));
}

/** Jobs grouped by the moment they're due, for the Prep screen and the reminders. */
export function moments(jobs: Job[]) {
  const map = new Map<number, Job[]>();
  for (const j of jobs) map.set(j.when, [...(map.get(j.when) ?? []), j]);
  return [...map].sort((a, b) => a[0] - b[0]).map(([when, list]) => ({ when, jobs: list }));
}

/** A heading for a moment: "Prep Day", "Tonight, for tomorrow", "Before work". */
export function momentTitle(when: number, jobs: Job[], r: Routine, now = Date.now()) {
  if (jobs.some((j) => j.prepDay)) return 'Prep Day';
  const d = new Date(when);
  const mins = d.getHours() * 60 + d.getMinutes();
  const tomorrow = jobs.every((j) => j.date === addDays(dateOf(when), 1));
  if (mins >= r.evening - 5 && tomorrow) return 'Tonight, for tomorrow';
  if (r.workDays.includes(d.getDay()) && mins < r.leave) return 'Before work';
  if (r.workDays.includes(d.getDay()) && mins < r.evening && mins >= r.home) return 'When you get home';
  return dateOf(when) === dateOf(now) ? 'Today' : 'Ahead of time';
}

// ---------------------------------------------------------------- dinner at six

export type TimelineStep = { dish: string; step: number; title: string; start: number; end: number };

/** Counts back from `readyAt` so every dish finishes together. Steps already done ahead are skipped;
 *  a step without a timer is counted as 5 minutes of hands-on work. */
export function backTime(dishes: { id: string; skip?: number[] }[], readyAt: number): { steps: TimelineStep[]; start: number } {
  const steps: TimelineStep[] = [];
  for (const d of dishes) {
    const rec = recipes[d.id];
    if (!rec) continue;
    let end = readyAt;
    for (let k = rec.steps.length; k >= 1; k--) {
      if (d.skip?.includes(k)) continue;
      const s = rec.steps[k - 1];
      const start = end - (s.timerMin ?? 5) * 60000;
      steps.push({ dish: d.id, step: k, title: s.title, start, end });
      end = start;
    }
  }
  steps.sort((a, b) => a.start - b.start || a.dish.localeCompare(b.dish));
  return { steps, start: steps.length ? steps[0].start : readyAt };
}

// ---------------------------------------------------------------- freshness

/** Rough fridge life of fresh produce and dairy in days, for putting delicate dishes early in the week. */
const PRODUCE_LIFE: [RegExp, number][] = [
  [/sprouts/i, 2],
  [/berries|raspberr|strawberr|blackberr|basil|corn on the cob|fresh fish/i, 3],
  [/lettuce|romaine|greens|spinach|arugula|salad|avocado|asparagus|mushroom|watercress|bok choy/i, 4],
  [/cilantro|parsley|mint|dill|chives|green onion|scallion|green beans|zucchini|tomato|banana|broccoli|peach|plum|fresh mozzarella|ricotta|burrata/i, 5],
];
export function produceLife(i: Pick<Ingredient, 'name' | 'aisle'>): number | null {
  if (i.aisle !== 'Produce' && i.aisle !== 'Dairy') return null;
  for (const [re, d] of PRODUCE_LIFE) if (re.test(i.name)) return d;
  return null; // onions, roots, cabbage, apples, citrus and the like keep well past a week
}

/** How far past its best a dish would be on day `offset` after grocery day (0 if fine). Meat only
 *  counts in fresh mode, and lightly: freezing it on grocery day fixes it. */
export function stalePenalty(dishId: string, offset: number, meat: MeatMode) {
  let p = 0;
  for (const i of recipes[dishId]?.ingredients ?? []) {
    if (i.staple) continue;
    const pl = produceLife(i);
    if (pl !== null && offset > pl) p += 2;
    const l = lifeOf(i);
    if (meat === 'fresh' && l && l !== 'cured' && offset > fridgeDays(l)) p += l === 'live' ? 6 : 1.5;
  }
  return Math.min(p, 6);
}

export { addDays, at, dateOf };
