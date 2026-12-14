// The pantry: ingredients the user always has. Recipes name the same thing many ways
// ("Butter, melted", "Butter (sauce)", "Eggs"), so everything is compared by baseName.
import { library, type Dish } from './library';
import { recipes, type Ingredient } from './recipes';

const SIZE = /^(?:(?:extra[- ])?large|small|medium|jumbo|ripe|very ripe|cold|warm|hot|softened|room[- ]temperature)\s+/;

/** "Butter, melted" → "butter", "Large eggs" → "egg", "Tomatoes (diced)" → "tomato". */
export function baseName(name: string) {
  let n = name.toLowerCase().split(',')[0].replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
  while (SIZE.test(n)) n = n.replace(SIZE, '');
  if (/(tomato|potato)es$/.test(n)) n = n.slice(0, -2);
  else if (/leaves$/.test(n)) n = n.replace(/leaves$/, 'leaf');
  else if (/[^o]ies$/.test(n) && !/cookies$/.test(n)) n = n.replace(/ies$/, 'y');
  else if (/[^s]s$/.test(n) && !/(hummus|couscous|asparagus|molasses|swiss|grits|lentils?|oats|greens|brussels sprouts)$/.test(n)) n = n.slice(0, -1);
  return n;
}

/** Things most kitchens keep, offered as one-tap adds. */
export const COMMON = [
  'butter', 'egg', 'milk', 'all-purpose flour', 'sugar', 'brown sugar', 'onion', 'garlic', 'long-grain rice', 'soy sauce',
  'dijon mustard', 'ketchup', 'mayonnaise', 'honey', 'maple syrup', 'baking powder', 'baking soda', 'vanilla extract',
  'ground cinnamon', 'ground cumin', 'chili powder', 'smoked paprika', 'dried oregano', 'garlic powder', 'chicken broth',
  'cornstarch', 'parmesan', 'cheddar', 'lemon',
];

const needs = (i: Ingredient) => !i.staple && i.unit !== 'taste';

/** Every ingredient in the recipes, most used first, for the pantry search. */
export function allIngredients() {
  const count = new Map<string, { name: string; n: number }>();
  for (const r of Object.values(recipes)) {
    for (const i of r.ingredients) {
      if (!needs(i)) continue;
      const b = baseName(i.name);
      const e = count.get(b) ?? { name: b, n: 0 };
      e.n++;
      count.set(b, e);
    }
  }
  return [...count.values()].sort((a, b) => b.n - a.n);
}

export type Makeable = { dish: Dish; have: number; need: number; missing: string[] };

/** Dishes you can make with what's in the pantry, fewest missing ingredients first. */
export function whatCanIMake(pantry: string[], maxMissing = 3): Makeable[] {
  const have = new Set(pantry);
  const out: Makeable[] = [];
  for (const dish of library) {
    const r = recipes[dish.id];
    if (!r || dish.kind === 'drink') continue;
    const list = [...new Set(r.ingredients.filter(needs).map((i) => baseName(i.name)))];
    if (list.length < 2) continue;
    const missing = list.filter((b) => !have.has(b));
    if (missing.length > maxMissing) continue;
    out.push({ dish, have: list.length - missing.length, need: list.length, missing });
  }
  return out.sort((a, b) => a.missing.length - b.missing.length || b.have - a.have || a.dish.minutes - b.dish.minutes);
}
