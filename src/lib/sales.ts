// This week's sales near the user, boiled down for the planner: which common ingredients are
// in a grocery flyer, and where. Pure, so it can be tested in Node.
import type { Deal } from './flyerMatch';

/** What usually goes on sale and decides what's for dinner: proteins first, then produce and staples. */
export const SALE_TERMS = [
  'chicken breasts', 'chicken thighs', 'chicken drumsticks', 'chicken wings', 'ground beef', 'ground turkey', 'ground pork',
  'pork chops', 'pork tenderloin', 'pork shoulder', 'bacon', 'sausages', 'steak', 'stewing beef', 'salmon', 'shrimp', 'cod',
  'tofu', 'eggs', 'cheese', 'broccoli', 'cauliflower', 'peppers', 'mushrooms', 'potatoes', 'sweet potatoes', 'carrots',
  'onions', 'spinach', 'zucchini', 'tomatoes', 'avocados', 'lettuce', 'cabbage', 'green beans', 'corn', 'apples', 'berries',
  'rice', 'pasta', 'tortillas', 'beans', 'coconut milk',
];

/** Flyer term -> "Store" for each term with at least one flyer deal at a store the user shops at. */
export function salesFrom(results: Record<string, { deals: Deal[] }>, hiddenStores: string[]): Record<string, string> {
  const hidden = new Set(hiddenStores);
  const out: Record<string, string> = {};
  for (const term of SALE_TERMS) {
    const best = (results[term]?.deals ?? [])
      .filter((d) => d.kind === 'flyer' && !hidden.has(d.store))
      .sort((a, b) => (b.was && b.was > b.price ? 1 : 0) - (a.was && a.was > a.price ? 1 : 0) || a.price - b.price)[0];
    if (best) out[term] = best.store;
  }
  return out;
}

const stem = (w: string) => w.replace(/ies$/, 'y').replace(/(oes|ches|shes)$/, (m) => m.slice(0, -2)).replace(/([^s])s$/, '$1');
const words = (s: string) => s.toLowerCase().split(/[^a-z]+/).filter(Boolean).map(stem);

/** The sale term an ingredient's search term falls under: "boneless chicken thighs" -> "chicken thighs". */
export function saleTermFor(ingredientTerm: string, sales: Record<string, string>): string | undefined {
  const have = new Set(words(ingredientTerm));
  let best: string | undefined;
  for (const term of Object.keys(sales)) {
    const want = words(term);
    if (want.every((w) => have.has(w)) && (!best || term.length > best.length)) best = term;
  }
  return best;
}
