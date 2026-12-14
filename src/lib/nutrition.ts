// Per-serving nutrition estimates, built from Health Canada's Canadian Nutrient File by
// `npm run recipes` (scripts/nutrition.mjs). Missing for dishes too few ingredients could be matched for.
import data from '@/data/nutrition.json';

export type Nutrition = { kcal: number; protein: number; carb: number; fat: number; fibre: number; sugar: number; sodium: number; satfat: number };

const table = data as unknown as Record<string, number[]>;

export function nutritionFor(id: string): Nutrition | null {
  const v = table[id];
  if (!v) return null;
  const [kcal, protein, carb, fat, fibre, sugar, sodium, satfat] = v;
  return { kcal, protein, carb, fat, fibre, sugar, sodium, satfat };
}
