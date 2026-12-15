import raw from '@/data/library.json';

export type Kind = 'meal' | 'snack' | 'dessert' | 'side' | 'drink';

export type Dish = {
  id: string;
  name: string;
  kind: Kind;
  /** Collection for meals, category for everything else. */
  group: string;
  mealTypes: string[];
  occasions: string[];
  cuisine: string;
  protein: string;
  minutes: number;
  cost: number;
  tags: string[];
  pairs: string[];
  /** Imported recipes only: photo URL and the page it came from. */
  image?: string;
  source?: string;
};

const builtIn = raw as Dish[];
/** Built-in dishes plus the user's imported ones (see setCustomDishes). */
export const library: Dish[] = [...builtIn];
const byId = new Map(library.map((d) => [d.id, d]));
export const getDish = (id: string) => byId.get(id);

/** Called by the app state whenever imported recipes change. */
export function setCustomDishes(custom: Dish[]) {
  library.length = 0;
  library.push(...builtIn, ...custom);
  byId.clear();
  for (const d of library) byId.set(d.id, d);
}

export const MY_RECIPES = 'My Recipes';
/** "~$4.20" for built-in dishes; imported recipes have no estimate. */
export const costLabel = (d: Dish) => (d.cost > 0 ? `~$${d.cost.toFixed(2)}` : '');

export const KINDS: { id: Kind; label: string }[] = [
  { id: 'meal', label: 'Meals' },
  { id: 'snack', label: 'Snacks' },
  { id: 'dessert', label: 'Desserts' },
  { id: 'side', label: 'Sides' },
  { id: 'drink', label: 'Drinks' },
];

export const COLLECTIONS = [
  'Quick & Easy', 'Budget', 'Family-Friendly', 'Calorie-Smart', 'Low-Carb / Keto',
  'Plant-Based', 'Gluten-Free', 'Restaurant-Style', 'Meal Prep', 'Takeout Fakeout',
];

export const DIETS = ['Vegetarian', 'Vegan', 'Gluten-free', 'Dairy-free', 'Low-carb'];

export const PROTEIN_GROUPS: Record<string, string[]> = {
  'Chicken & turkey': ['Chicken', 'Ground chicken', 'Chicken sausage', 'Turkey', 'Ground turkey', 'Cornish hen', 'Duck'],
  Beef: ['Beef', 'Ground beef', 'Veal', 'Venison'],
  Pork: ['Pork', 'Ground pork', 'Pork sausage', 'Ham', 'Pepperoni', 'Deli meats', 'Hot dogs'],
  'Fish & seafood': ['Salmon', 'Cod', 'Trout', 'Walleye', 'Halibut', 'Swordfish', 'White fish', 'Haddock', 'Tilapia',
    'Tuna', 'Black cod', 'Whitefish', 'Arctic char', 'Sea bass', 'Catfish', 'Smoked salmon', 'Mixed seafood', 'Shrimp',
    'Scallops', 'Lobster', 'Crab', 'Mussels', 'Clams', 'Octopus', 'Sardines', 'Imitation crab'],
  Lamb: ['Lamb', 'Ground lamb'],
};

export function proteinGroup(protein: string): string {
  for (const [g, list] of Object.entries(PROTEIN_GROUPS)) if (list.includes(protein)) return g;
  return 'Plant & eggs';
}

export type Prefs = {
  diets: string[];
  proteins: string[];
  household: number;
  maxMinutes: number | null;
  budget: number | null;
  styles: string[];
};

export const defaultPrefs: Prefs = {
  diets: [], proteins: [], household: 2, maxMinutes: null, budget: null, styles: [],
};

/** A dish meets the diet rules if it carries every tag picked (vegan counts as vegetarian). */
export function fitsDiet(d: Dish, diets: string[]) {
  return diets.every((t) => d.tags.includes(t) || (t === 'Vegetarian' && d.tags.includes('Vegan')));
}

export function fitsPrefs(d: Dish, p: Prefs) {
  if (!fitsDiet(d, p.diets)) return false;
  if (d.kind === 'meal' && p.proteins.length && !p.proteins.includes(proteinGroup(d.protein))) return false;
  if (p.maxMinutes && d.minutes > p.maxMinutes) return false;
  if (p.budget && d.cost > p.budget) return false;
  return true;
}

/** Same order all day, new order tomorrow. */
export function dailyShuffle<T>(items: T[], salt = 0): T[] {
  const day = new Date();
  let seed = day.getFullYear() * 1000 + day.getMonth() * 40 + day.getDate() + salt * 7919;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function mealSlot(now = new Date()): 'Breakfast' | 'Lunch' | 'Dinner' {
  const h = now.getHours();
  if (h < 11) return 'Breakfast';
  if (h < 15) return 'Lunch';
  return 'Dinner';
}

export function money(n: number) {
  return `$${n.toFixed(2)}`;
}

export function minutesLabel(m: number) {
  if (m < 60) return `${m} min`;
  // Multi-day steeps and rests (shrubs, cured snacks) read as days, not "170 h 17 min".
  if (m >= 1440) { const d = Math.round(m / 1440); return `${d} day${d === 1 ? '' : 's'}`; }
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}
