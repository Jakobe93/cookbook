// Every dish's ingredients and steps. Written in data/recipes/*.txt and built
// into src/data/recipes.json by `npm run recipes`.
import data from '@/data/recipes.json';

export type Aisle = 'Meat' | 'Dairy' | 'Produce' | 'Bakery' | 'Frozen' | 'Pantry';
/** staple: salt, oil, water and the like. Assumed at home, so pre-ticked and kept off the list. */
/** group: the part of the recipe it's for ("Sauce", "Dough"), when a recipe has parts. */
export type Ingredient = { key: string; name: string; amount: number; unit: string; aisle: Aisle; staple?: boolean; group?: string };
export type Step = { title: string; text: string; timerMin?: number };
/** description: a sentence or two about the dish, shown on its page and in Browse. */
export type FullRecipe = { serves: number; level: string; ingredients: Ingredient[]; steps: Step[]; description?: string };

export const recipes = { ...(data as unknown as Record<string, FullRecipe>) };
const builtInIds = new Set(Object.keys(recipes));

/** Called by the app state whenever imported recipes change. */
export function setCustomRecipes(custom: Record<string, FullRecipe>) {
  for (const id of Object.keys(recipes)) if (!builtInIds.has(id)) delete recipes[id];
  Object.assign(recipes, custom);
}

export const describe = (id: string) => recipes[id]?.description ?? '';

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
