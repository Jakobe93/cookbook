// Fully written recipes. The library lists 1,695 dishes; each one gets its
// ingredients and steps here as it is written (Status "Live" in the sheet).

export type Ingredient = { key: string; name: string; amount: number; unit: string; aisle: 'Meat' | 'Dairy' | 'Produce' | 'Pantry' };
export type Step = { title: string; text: string; timerMin?: number };
export type FullRecipe = { serves: number; level: string; source?: string; ingredients: Ingredient[]; steps: Step[] };

export const recipes: Record<string, FullRecipe> = {
  'butter-chicken': {
    serves: 4,
    level: 'Easy',
    ingredients: [
      { key: 'chicken', name: 'Chicken thighs', amount: 900, unit: 'g', aisle: 'Meat' },
      { key: 'yogurt', name: 'Plain yogurt', amount: 125, unit: 'ml', aisle: 'Dairy' },
      { key: 'butter', name: 'Butter', amount: 3, unit: 'tbsp', aisle: 'Dairy' },
      { key: 'cream', name: 'Heavy cream', amount: 180, unit: 'ml', aisle: 'Dairy' },
      { key: 'tomatoes', name: 'Crushed tomatoes', amount: 400, unit: 'g', aisle: 'Pantry' },
      { key: 'garlic', name: 'Garlic', amount: 4, unit: 'cloves', aisle: 'Produce' },
      { key: 'ginger', name: 'Fresh ginger', amount: 1, unit: 'tbsp', aisle: 'Produce' },
      { key: 'masala', name: 'Garam masala', amount: 2, unit: 'tsp', aisle: 'Pantry' },
    ],
    steps: [
      { title: 'Marinate', text: 'Toss the chicken with the yogurt, garlic, ginger and half the garam masala. Let it sit while you prep.', timerMin: 20 },
      { title: 'Sear', text: 'Melt a third of the butter over medium-high heat and brown the chicken on both sides. Set it aside.', timerMin: 8 },
      { title: 'Build the sauce', text: 'Melt the rest of the butter, stir in the tomatoes and remaining spice, and simmer until slightly thick.', timerMin: 10 },
      { title: 'Finish', text: 'Stir in the cream, return the chicken and simmer until coated. Serve with rice or naan.' },
    ],
  },
};

const FRAC: Record<string, string> = { '0.25': '¼', '0.5': '½', '0.75': '¾' };

export function formatAmount(amount: number, unit: string, scale: number, imperial: boolean) {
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
  return `${whole ? whole : ''}${frac || (whole ? '' : '0')} ${u}`.trim();
}

// Sample flyer prices for the price-compare demo. Real prices replace these
// once the price finder has a data source.
export type StorePrices = Record<string, Record<string, number>>;
export const samplePrices: StorePrices = {
  'No Frills': { chicken: 7.99, yogurt: 2.29, cream: 2.79, tomatoes: 1.49, ginger: 0.89, masala: 3.99, butter: 5.49, garlic: 0.79 },
  Walmart: { chicken: 8.47, yogurt: 2.47, cream: 2.97, tomatoes: 1.27, ginger: 0.97, masala: 2.47, butter: 5.27, garlic: 0.88 },
  'Real Canadian Superstore': { chicken: 8.29, yogurt: 2.39, cream: 2.89, tomatoes: 1.39, ginger: 0.79, masala: 3.49, butter: 5.39, garlic: 0.75 },
  Safeway: { chicken: 9.49, yogurt: 3.29, cream: 3.49, tomatoes: 1.99, ginger: 1.29, masala: 4.49, butter: 6.29, garlic: 1.19 },
};
export const sampleDistanceKm: Record<string, number> = {
  'No Frills': 2.1, Walmart: 4.3, 'Real Canadian Superstore': 3.1, Safeway: 1.2,
};
export const packSize: Record<string, string> = {
  chicken: '1 kg', yogurt: '750 g', cream: '473 ml', tomatoes: '796 ml', ginger: '1 root', masala: '40 g', butter: '454 g', garlic: '1 bulb',
};
