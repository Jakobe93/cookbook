// Turns a recipe web page into a Mise recipe. Most recipe blogs embed a machine-readable copy
// of the recipe (schema.org "Recipe" JSON-LD, the same data Google uses for recipe cards), so
// this reads that instead of guessing from the page layout. Pure functions, no React Native.
import type { Dish } from './library';
import type { Aisle, FullRecipe, Ingredient, Step } from './recipes';

export type Imported = { dish: Dish; recipe: FullRecipe };

/* eslint-disable @typescript-eslint/no-explicit-any */

const decode = (s: string) =>
  s
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;|&#8217;|&rsquo;/g, "'")
    .replace(/&#8211;|&ndash;/g, '–')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();

/** Every JSON-LD object on the page, flattened out of arrays and @graph. */
function jsonLd(html: string): any[] {
  const out: any[] = [];
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    try {
      const walk = (x: any) => {
        if (!x || typeof x !== 'object') return;
        if (Array.isArray(x)) return x.forEach(walk);
        out.push(x);
        if (x['@graph']) walk(x['@graph']);
      };
      walk(JSON.parse(m[1].trim()));
    } catch {
      // A broken block on the page; skip it.
    }
  }
  return out;
}

const isRecipe = (x: any) => [].concat(x?.['@type'] ?? []).some((t: string) => String(t).toLowerCase() === 'recipe');

/** "PT1H15M" -> 75 */
function minutes(iso?: string): number {
  if (!iso || typeof iso !== 'string') return 0;
  const m = iso.match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/i);
  if (!m) return 0;
  return Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

function image(x: any): string | undefined {
  const pick = (v: any): string | undefined => {
    if (!v) return undefined;
    if (typeof v === 'string') return v;
    if (Array.isArray(v)) return pick(v[v.length - 1]) ?? pick(v[0]);
    return v.url ?? v.contentUrl;
  };
  const u = pick(x);
  return u && /^https:\/\//.test(u) ? u : undefined;
}

function servings(y: any): number {
  const s = Array.isArray(y) ? y.join(' ') : String(y ?? '');
  const n = s.match(/\d+/);
  return n ? Math.min(48, Math.max(1, Number(n[0]))) : 4;
}

const UNICODE_FRAC: Record<string, number> = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875 };

// Unit words -> [our unit, multiplier]
const UNITS: [RegExp, string, number][] = [
  [/^(cups?|c\.?)$/i, 'cup', 1],
  [/^(tablespoons?|tbsps?\.?|tbs\.?|T)$/, 'tbsp', 1],
  [/^(teaspoons?|tsps?\.?|t)$/, 'tsp', 1],
  [/^(grams?|g|gr)$/i, 'g', 1],
  [/^(kilograms?|kgs?)$/i, 'g', 1000],
  [/^(ounces?|oz\.?)$/i, 'g', 28.35],
  [/^(pounds?|lbs?\.?)$/i, 'g', 453.6],
  [/^(millilit(?:re|er)s?|ml)$/i, 'ml', 1],
  [/^(lit(?:re|er)s?|l)$/i, 'ml', 1000],
  [/^(cloves?)$/i, 'cloves', 1],
  [/^(pinch(?:es)?)$/i, 'pinch', 1],
];

/** "1 1/2 cups (190 g) flour, sifted" -> { amount: 1.5, unit: 'cup', name: 'Flour, sifted' } */
export function parseIngredient(line: string): { amount: number; unit: string; name: string } {
  let t = decode(line).replace(/[¼½¾⅓⅔⅛⅜⅝⅞]/g, (f) => ` ${UNICODE_FRAC[f]}`).trim();
  let amount = 0;
  // 1 1/2 | 1/2 | 1.5 | 1 0.5 (from unicode) | 2-3 (take the first)
  const q = t.match(/^(\d+(?:\.\d+)?)(?:\s+(\d+)\/(\d+)|\s+(0?\.\d+))?(?:\s*\/\s*(\d+))?(?:\s*(?:-|–|to)\s*\d+(?:[./]\d+)?)?\s*/);
  if (q) {
    amount = Number(q[1]);
    if (q[2]) amount += Number(q[2]) / Number(q[3]);
    if (q[4]) amount += Number(q[4]);
    if (q[5]) amount = Number(q[1]) / Number(q[5]);
    t = t.slice(q[0].length);
  } else if (/^0?\.\d+/.test(t)) {
    const m = t.match(/^0?\.\d+\s*/)!;
    amount = Number(m[0]);
    t = t.slice(m[0].length);
  }
  let unit = '';
  const word = t.match(/^([A-Za-z.]+)\b\.?\s*/);
  if (amount && word) {
    const hit = UNITS.find(([re]) => re.test(word[1]));
    if (hit) {
      unit = hit[1];
      amount = Math.round(amount * hit[2] * 100) / 100;
      t = t.slice(word[0].length);
    }
  }
  // Drop notes in brackets anywhere: "(~250g each) (Note 1)".
  for (let i = 0; i < 3; i++) t = t.replace(/\s*\([^()]*\)/g, '');
  t = t.replace(/\s*\*+$/, '').replace(/^of\s+/i, '').replace(/\s+,/g, ',').replace(/,\s*$/, '').trim();
  const name = t ? t[0].toUpperCase() + t.slice(1) : decode(line);
  if (!amount) return { amount: 0, unit: /to taste/i.test(line) ? 'taste' : '', name };
  return { amount, unit, name };
}

const AISLE_WORDS: [Aisle, RegExp][] = [
  ['Meat', /\b(chicken|beef|pork|lamb|turkey|bacon|sausage|ham|steak|shrimp|prawn|salmon|cod|tuna|fish|tilapia|halibut|crab|lobster|scallop|mussel|veal|duck|prosciutto|chorizo|pepperoni|anchov)/i],
  ['Dairy', /\b(milk|cream|cheese|cheddar|mozzarella|parmesan|feta|ricotta|butter|yogurt|yoghurt|egg|eggs|sour cream|buttermilk|ghee)\b/i],
  ['Frozen', /\bfrozen\b/i],
  ['Bakery', /\b(bread|bun|buns|baguette|tortilla|tortillas|pita|naan|roll|rolls|croissant|bagel)\b/i],
  ['Produce', /\b(onion|garlic|tomato|potato|carrot|celery|pepper|lettuce|spinach|kale|cabbage|broccoli|cauliflower|zucchini|squash|mushroom|lemon|lime|orange|apple|banana|berr|avocado|cucumber|ginger|cilantro|parsley|basil|mint|dill|thyme|rosemary|scallion|green onion|shallot|leek|corn|peas|beans? sprouts|jalape|chili|herbs?)\b/i],
];
const STAPLE = /^(?:[a-z]+ )?(salt|black pepper|pepper|salt and pepper|water|ice|olive oil|vegetable oil|canola oil|oil|cooking spray)\b|\b(kosher salt|sea salt|table salt)\b|^(salt|pepper|water)\b/i;

function aisleOf(name: string): Aisle {
  for (const [a, re] of AISLE_WORDS) if (re.test(name)) return a;
  return 'Pantry';
}

function steps(instr: any): Step[] {
  const texts: string[] = [];
  const walk = (x: any) => {
    if (!x) return;
    // Some sites put every step in one string, one per line.
    if (typeof x === 'string') return texts.push(...x.split(/\n+|<br\s*\/?>/i).map(decode).filter(Boolean));
    if (Array.isArray(x)) return x.forEach(walk);
    if (x.itemListElement) return walk(x.itemListElement);
    if (x.text) return texts.push(decode(x.text));
    if (x.name) return texts.push(decode(x.name));
  };
  walk(instr);
  return texts
    .filter(Boolean)
    .slice(0, 30)
    .map((text, i) => {
      const t = text.match(/(\d+)\s*(?:-|–|to)?\s*(?:\d+\s*)?(minutes?|mins?|hours?|hrs?)\b/i);
      let timerMin: number | undefined;
      if (t) {
        const n = Number(t[1]) * (/^h/i.test(t[2]) ? 60 : 1);
        if (n >= 1 && n <= 720) timerMin = n;
      }
      return { title: `Step ${i + 1}`, text, ...(timerMin ? { timerMin } : {}) };
    });
}

// React Native's URL class can't read hostnames, so parse by hand.
export const hostOf = (url: string) => url.match(/^https?:\/\/([^/?#:]+)/i)?.[1]?.toLowerCase() ?? null;

const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);

/** Null if the page has no recipe data. */
export function parseRecipePage(html: string, url: string): Imported | null {
  const r = jsonLd(html).find(isRecipe);
  if (!r) return null;
  const name = decode(String(r.name ?? '')).slice(0, 90);
  const lines: string[] = [].concat(r.recipeIngredient ?? r.ingredients ?? []).map(String).filter(Boolean).slice(0, 60);
  const how = steps(r.recipeInstructions);
  if (!name || lines.length < 2 || !how.length) return null;

  const ingredients: Ingredient[] = lines.map((line, i) => {
    const p = parseIngredient(line);
    const key = `${slug(p.name) || 'item'}-${i}`;
    const staple = STAPLE.test(p.name) && !/butter|garlic|sesame|chili|truffle/i.test(p.name);
    return { key, name: p.name.slice(0, 80), amount: p.amount, unit: p.unit, aisle: staple ? 'Pantry' : aisleOf(p.name), ...(staple ? { staple: true } : {}) };
  });
  const total = minutes(r.totalTime) || minutes(r.prepTime) + minutes(r.cookTime) || 30;
  const text = `${[].concat(r.recipeCategory ?? []).join(' ')} ${[].concat(r.keywords ?? []).join(' ')} ${name}`.toLowerCase();
  const mealTypes = [/breakfast|brunch/.test(text) && 'Breakfast', /lunch|salad|sandwich|soup/.test(text) && 'Lunch', 'Dinner'].filter(Boolean) as string[];
  const host = hostOf(url)?.replace(/^www\./, '') ?? '';
  const dish: Dish = {
    id: `my-${slug(name)}-${Date.now().toString(36)}`,
    name,
    kind: 'meal',
    group: 'My Recipes',
    mealTypes,
    occasions: [],
    cuisine: decode([].concat(r.recipeCuisine ?? []).join(', ')).slice(0, 30) || host,
    protein: '',
    minutes: Math.min(total, 1440),
    cost: 0,
    tags: [],
    pairs: [],
    image: image(r.image),
    source: url,
  };
  const about = decode(String(r.description ?? '')).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  const description = about.length > 400 ? `${about.slice(0, 397).replace(/\s+\S*$/, '')}…` : about;
  return { dish, recipe: { serves: servings(r.recipeYield), level: total > 75 ? 'Medium' : 'Easy', ingredients, steps: how, ...(description ? { description } : {}) } };
}

const VIDEO = /(^|\.)(youtube\.com|youtu\.be|tiktok\.com|instagram\.com|facebook\.com|fb\.watch|pinterest\.[a-z.]+|pin\.it)$/i;

/** Pinterest pins and videos don't carry the recipe themselves. */
export function unsupportedReason(url: string): string | null {
  const host = hostOf(url);
  if (!host) return 'That doesn\'t look like a web link.';
  if (VIDEO.test(host)) {
    if (/pinterest|pin\.it/i.test(host)) return 'Pinterest links point to another site. Open the pin, tap through to the recipe site, and paste that link instead.';
    return 'Video links (YouTube, TikTok, Instagram, Facebook) need the recipe written out, which isn\'t supported yet. If the video links to a blog post, paste that link instead.';
  }
  return null;
}
