// Turns a recipe web page into a ReadyMade recipe. Most recipe blogs embed a machine-readable copy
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

type Parts = {
  name: string; lines: string[]; how: Step[]; url: string; minutes: number; serves: number;
  cuisine?: string; image?: string; description?: string; keywords?: string;
};

/** Ingredient lines may carry section headers ("For the sauce:"), which become groups. */
function build(p: Parts): Imported {
  let group: string | undefined;
  const ingredients: Ingredient[] = [];
  p.lines.slice(0, 60).forEach((line, i) => {
    const head = line.match(/^(?:for (?:the )?)?([A-Za-z][A-Za-z &'-]{1,28}):$/i);
    if (head) {
      group = head[1].replace(/^\w/, (c) => c.toUpperCase());
      return;
    }
    const q = parseIngredient(line);
    const key = `${slug(q.name) || 'item'}-${i}`;
    const staple = STAPLE.test(q.name) && !/butter|garlic|sesame|chili|truffle/i.test(q.name);
    ingredients.push({
      key, name: q.name.slice(0, 80), amount: q.amount, unit: q.unit, aisle: staple ? 'Pantry' : aisleOf(q.name),
      ...(staple ? { staple: true } : {}), ...(group ? { group } : {}),
    });
  });
  // Ingredients listed before the first header are the main part of the dish.
  if (ingredients.some((i) => i.group)) ingredients.forEach((i) => { if (!i.group) i.group = 'Main'; });
  const text = `${p.keywords ?? ''} ${p.name}`.toLowerCase();
  const mealTypes = [/breakfast|brunch/.test(text) && 'Breakfast', /lunch|salad|sandwich|soup/.test(text) && 'Lunch', 'Dinner'].filter(Boolean) as string[];
  const host = hostOf(p.url)?.replace(/^www\./, '') ?? '';
  const total = Math.min(p.minutes || 30, 1440);
  const dish: Dish = {
    id: `my-${slug(p.name)}-${Date.now().toString(36)}`,
    name: p.name,
    kind: 'meal',
    group: 'My Recipes',
    mealTypes,
    occasions: [],
    cuisine: p.cuisine || host || 'My recipe',
    protein: '',
    minutes: total,
    cost: 0,
    tags: [],
    pairs: [],
    image: p.image,
    source: p.url || undefined,
  };
  const about = decode(p.description ?? '').replace(/\s+/g, ' ').trim();
  const description = about.length > 400 ? `${about.slice(0, 397).replace(/\s+\S*$/, '')}…` : about;
  return { dish, recipe: { serves: p.serves, level: total > 75 ? 'Medium' : 'Easy', ingredients, steps: p.how, ...(description ? { description } : {}) } };
}

/** Null if the page has no recipe data. */
export function parseRecipePage(html: string, url: string): Imported | null {
  const r = jsonLd(html).find(isRecipe);
  if (!r) return null;
  const name = decode(String(r.name ?? '')).slice(0, 90);
  const lines: string[] = [].concat(r.recipeIngredient ?? r.ingredients ?? []).map(String).filter(Boolean);
  const how = steps(r.recipeInstructions);
  if (!name || lines.length < 2 || !how.length) return null;
  return build({
    name, lines, how, url,
    minutes: minutes(r.totalTime) || minutes(r.prepTime) + minutes(r.cookTime),
    serves: servings(r.recipeYield),
    cuisine: decode([].concat(r.recipeCuisine ?? []).join(', ')).slice(0, 30),
    image: image(r.image),
    description: String(r.description ?? ''),
    keywords: `${[].concat(r.recipeCategory ?? []).join(' ')} ${[].concat(r.keywords ?? []).join(' ')}`,
  });
}

// Recipes written out as plain text: a video's description, a TikTok or Instagram caption, a note.
const ING_HEAD = /^[^a-z0-9]*(ingredients?|what you(?:'|’)?ll need|you(?:'|’)?ll need|shopping list)\b[^a-z]*$/i;
const STEP_HEAD = /^[^a-z0-9]*(instructions?|directions?|method|steps|how to make(?: it)?|preparation|recipe steps)\b[^a-z]*$/i;
const STOP = /^[^a-z0-9]*(notes?|tips?|nutrition|equipment|follow|subscribe|music|chapters?|timestamps?|links?|social|instagram|tiktok|shop|merch|business|#)\b/i;
const BULLET = /^\s*(?:[-•*▢◦●–▪︎✔✓☐]|\d+[.)]\s|step\s*\d+[:.)]?)\s*/i;
const QTY = /^\s*(?:\d|[¼½¾⅓⅔⅛]|a\s+(?:pinch|handful|dash|few)|pinch|handful|dash)/i;

function cleanLine(l: string) {
  return l.replace(BULLET, '').replace(/\s+/g, ' ').trim();
}

/** "Flour - 2 cups" -> "2 cups Flour", so the amount parser reads it. */
function amountFirst(l: string) {
  const m = l.match(/^([A-Za-z][^:–-]{1,40}?)\s*[:–-]\s*((?:\d|[¼½¾⅓⅔⅛]).*)$/);
  return m ? `${m[2]} ${m[1]}` : l;
}

/** Null unless the text has at least three ingredients and something to do with them. */
export function parseRecipeText(text: string, opts: { url?: string; title?: string; image?: string; fallbackStep?: string } = {}): Imported | null {
  const raw = text.replace(/\r/g, '').split('\n').map((l) => l.trim());
  const lines = raw.filter((l) => l && !/^https?:\/\//i.test(l));
  const iStart = lines.findIndex((l) => ING_HEAD.test(l));
  const sStart = lines.findIndex((l) => STEP_HEAD.test(l));
  let ing: string[] = [];
  let how: string[] = [];
  if (iStart >= 0) {
    const end = [sStart > iStart ? sStart : -1, lines.findIndex((l, k) => k > iStart && STOP.test(l))].filter((x) => x > iStart);
    ing = lines.slice(iStart + 1, end.length ? Math.min(...end) : undefined).map(cleanLine).filter(Boolean);
  } else {
    ing = lines.filter((l) => (BULLET.test(l) || QTY.test(l)) && !/^\d+[.)]\s+\S+(\s+\S+){6,}/.test(l)).map(cleanLine);
  }
  if (sStart >= 0) {
    const after = lines.slice(sStart + 1);
    const stop = after.findIndex((l) => STOP.test(l) || ING_HEAD.test(l));
    how = (stop >= 0 ? after.slice(0, stop) : after).filter((l) => !/https?:\/\//i.test(l)).map(cleanLine).filter((l) => l.length > 3);
  } else {
    how = lines.filter((l) => /^(?:\d+[.)]|step\s*\d+)/i.test(l) && l.split(/\s+/).length > 5).map(cleanLine);
  }
  ing = ing.filter((l) => l.length <= 90 && !STEP_HEAD.test(l)).map(amountFirst);
  const real = ing.filter((l) => !/:$/.test(l));
  if (real.length < 3) return null;
  if (!how.length && !opts.fallbackStep) return null;
  const firstText = lines.find((l) => !ING_HEAD.test(l) && !BULLET.test(l) && !QTY.test(l) && l.length <= 80);
  const name = (opts.title || firstText || 'My recipe').replace(/\s*[|#].*$/, '').replace(/\s+/g, ' ').trim().slice(0, 90) || 'My recipe';
  const stepList: Step[] = (how.length ? how : [opts.fallbackStep!]).slice(0, 30).map((t, i) => {
    const m = t.match(/(\d+)\s*(?:-|–|to)?\s*(?:\d+\s*)?(minutes?|mins?|hours?|hrs?)\b/i);
    const n = m ? Number(m[1]) * (/^h/i.test(m[2]) ? 60 : 1) : 0;
    return { title: `Step ${i + 1}`, text: t, ...(n >= 1 && n <= 720 ? { timerMin: n } : {}) };
  });
  const serves = text.match(/(?:serves|servings?|makes|yield)\s*:?\s*(\d+)/i);
  const mins = text.match(/(?:total|ready in|takes)[^\d\n]{0,12}(\d+)\s*(min|hour|hr)/i);
  return build({
    name, lines: ing, how: stepList, url: opts.url ?? '', image: opts.image,
    minutes: mins ? Number(mins[1]) * (/^h/i.test(mins[2]) ? 60 : 1) : 30,
    serves: serves ? Math.min(48, Math.max(1, Number(serves[1]))) : 4,
  });
}

/** A YouTube watch page's title, description and thumbnail. */
export function youtubeInfo(html: string) {
  const d = html.match(/"shortDescription":"((?:\\.|[^"\\])*)"/);
  const t = html.match(/<meta\s+(?:property|name)="og:title"\s+content="([^"]*)"/i) ?? html.match(/"title":"((?:\\.|[^"\\])*)"/);
  const img = html.match(/<meta\s+(?:property|name)="og:image"\s+content="([^"]*)"/i);
  const unjson = (x?: string) => {
    if (!x) return '';
    try {
      return JSON.parse(`"${x}"`) as string;
    } catch {
      return x;
    }
  };
  return { title: decode(unjson(t?.[1])), description: unjson(d?.[1]), image: img?.[1] && /^https:/.test(img[1]) ? img[1] : undefined };
}

/** Links in a video description that might be the written recipe (not social or shop links). */
export function recipeLinks(text: string): string[] {
  const urls = text.match(/https?:\/\/[^\s)>\]]+/gi) ?? [];
  const skip = /(youtube\.com|youtu\.be|instagram|tiktok|facebook|fb\.|twitter|x\.com|threads|pinterest|patreon|amazon|amzn|bit\.ly\/?$|linktr\.ee|spotify|apple\.com|discord|twitch|snapchat|ko-fi|paypal|shopify|etsy|gofundme)/i;
  return [...new Set(urls.map((u) => u.replace(/[.,!]+$/, '')).filter((u) => !skip.test(u)))].slice(0, 4);
}

const NO_TEXT = /(^|\.)(instagram\.com|facebook\.com|fb\.watch|pinterest\.[a-z.]+|pin\.it)$/i;

export const isYouTube = (host: string) => /(^|\.)(youtube\.com|youtu\.be)$/i.test(host);
export const isTikTok = (host: string) => /(^|\.)tiktok\.com$/i.test(host);

/** Links ReadyMade can't read from: they need the user to copy the text or tap through. */
export function unsupportedReason(url: string): string | null {
  const host = hostOf(url);
  if (!host) return 'That doesn\'t look like a web link.';
  if (NO_TEXT.test(host)) {
    if (/pinterest|pin\.it/i.test(host)) return 'Pinterest links point to another site. Open the pin, tap through to the recipe site, and paste that link instead.';
    return 'Instagram and Facebook don\'t let apps read posts. Copy the caption, then use "Paste text" above.';
  }
  return null;
}
