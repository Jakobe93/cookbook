// Every dish's ingredients and steps. Written in data/recipes/*.txt and built
// into src/data/recipes.json by `npm run recipes`.
import data from '@/data/recipes.json';

export type Aisle = 'Meat' | 'Dairy' | 'Produce' | 'Bakery' | 'Frozen' | 'Pantry';
/** staple: salt, oil, water and the like. Assumed at home, so pre-ticked and kept off the list. */
export type Ingredient = { key: string; name: string; amount: number; unit: string; aisle: Aisle; staple?: boolean };
export type Step = { title: string; text: string; timerMin?: number };
export type FullRecipe = { serves: number; level: string; ingredients: Ingredient[]; steps: Step[] };

export const recipes = data as unknown as Record<string, FullRecipe>;

const FRAC: Record<string, string> = { '0.25': '¼', '0.5': '½', '0.75': '¾' };

export function formatAmount(amount: number, unit: string, scale: number, imperial: boolean) {
  if (unit === 'taste') return 'to taste';
  let v = amount * scale;
  let u = unit;
  if (imperial && unit === 'g') { v = v / 28.35; u = 'oz'; }
  if (imperial && unit === 'ml') { v = v / 29.57; u = 'fl oz'; }
  if (u === 'g' || u === 'ml') {
    const n = v >= 100 ? Math.round(v / 10) * 10 : Math.max(5, Math.round(v / 5) * 5);
    if (u === 'g' && n >= 1000) return `${(n / 1000).toFixed(2).replace(/\.?0+$/, '')} kg`;
    return `${n} ${u}`;
  }
  if (u === 'cloves') {
    const n = Math.max(1, Math.round(v));
    return `${n} ${n === 1 ? 'clove' : 'cloves'}`;
  }
  const q = Math.max(0.25, Math.round(v * 4) / 4);
  const whole = Math.floor(q);
  const frac = FRAC[String(q - whole)] ?? '';
  if (u === 'pinch' && q > 1) u = 'pinches';
  return `${whole ? whole : ''}${frac || (whole ? '' : '0')} ${u}`.trim();
}

// Sample flyer prices for the price-compare demo. Real prices replace these
// once the price finder has a data source.
export type StorePrices = Record<string, Record<string, number>>;
// Hand-entered flyer prices by ingredient key go here; everything else is estimated.
export const samplePrices: StorePrices = {};
export const sampleDistanceKm: Record<string, number> = {
  'No Frills': 2.1, Walmart: 4.3, 'Real Canadian Superstore': 3.1, Safeway: 1.2,
};
// Any ingredient without a hand-entered sample price gets a steady made-up one,
// from its aisle and name, so every recipe can show the price compare.
const BASE: Record<string, number> = { Meat: 9, Dairy: 4.2, Produce: 2.6, Bakery: 3.6, Frozen: 4.8, Pantry: 3.4 };
const STORE_FACTOR: Record<string, number> = { 'No Frills': 0.94, Walmart: 0.95, 'Real Canadian Superstore': 0.98, Safeway: 1.14 };

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
}

export function priceOf(store: string, ing: Ingredient): number {
  const set = samplePrices[store]?.[ing.key];
  if (set !== undefined) return set;
  const base = (BASE[ing.aisle] ?? 3.5) * (0.6 + hash(ing.key) * 0.9);
  const jitter = 0.92 + hash(store + ing.key) * 0.16;
  const v = base * (STORE_FACTOR[store] ?? 1) * jitter;
  return Math.round((Math.floor(v * 10) / 10 + 0.09) * 100) / 100; // shelf-style .x9 prices
}

export const packOf = (key: string) => packSize[key] ?? '';

export const packSize: Record<string, string> = {};
