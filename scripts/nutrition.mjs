// Per-serving nutrition estimates from Health Canada's Canadian Nutrient File (data/cnf/),
// using the ingredient rules in data/nutrition-rules.txt. Called by build-recipes.mjs.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const COLS = ['kcal', 'protein', 'carb', 'fat', 'fibre', 'sugar', 'sodium', 'satfat'];
/** Below this share of the recipe's weight matched to CNF foods, no estimate is shown. */
export const MIN_COVERAGE = 0.85;

// Same as baseName in src/lib/pantry.ts (a test checks they agree).
const SIZE = /^(?:(?:extra[- ])?large|small|medium|jumbo|ripe|very ripe|cold|warm|hot|softened|room[- ]temperature)\s+/;
export function baseName(name) {
  let n = name.toLowerCase().split(',')[0].replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
  while (SIZE.test(n)) n = n.replace(SIZE, '');
  if (/(tomato|potato)es$/.test(n)) n = n.slice(0, -2);
  else if (/leaves$/.test(n)) n = n.replace(/leaves$/, 'leaf');
  else if (/[^o]ies$/.test(n) && !/cookies$/.test(n)) n = n.replace(/ies$/, 'y');
  else if (/[^s]s$/.test(n) && !/(hummus|couscous|asparagus|molasses|swiss|grits|lentils?|oats|greens|brussels sprouts)$/.test(n)) n = n.slice(0, -1);
  return n;
}

function csv(file) {
  const [head, ...rows] = readFileSync(file, 'utf8').trim().split(/\r?\n/);
  const cols = head.split(',');
  return rows.map((line) => {
    const out = [];
    let cur = '', q = false;
    for (const ch of line) {
      if (ch === '"') q = !q;
      else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur);
    return Object.fromEntries(cols.map((c, i) => [c, out[i]]));
  });
}

const ML = { cup: 250, tbsp: 15, tsp: 5, ml: 1 };
// Weights that include bones: about 70% is eaten.
const BONE = /bone-in|whole chicken|whole turkey|drumstick|chicken wing|duck leg|shank|\bribs?\b|t-bone|porterhouse|cornish hen|chicken piece|thighs and drumsticks|drumsticks and thighs|rack of lamb|lamb rib|ham hock|turkey leg/i;
const NOT_EACH = /slice|piece|leaf|wedge|ring|\bpat\b|\bstick\b|serving|bunch|bulb|sprig|loaf|package|\bcake\b|\bpie\b|pizza|\bcan\b|\bjar\b|\bbottle\b|\bbox\b|\bbag\b|\bcup\b|\d+ml|\d+g\b|1\/2|half|mini|extra small|cherry/;

export function loadNutrition(root) {
  const food = new Map(csv(join(root, 'data/cnf/nutrients.csv')).map((r) => [Number(r.id), COLS.map((c) => Number(r[c]) || 0)]));
  const names = new Map(csv(join(root, 'data/cnf/foods.csv')).map((r) => [Number(r.id), r.name]));
  const measures = new Map();
  for (const r of csv(join(root, 'data/cnf/measures.csv'))) {
    const id = Number(r.id);
    if (!measures.has(id)) measures.set(id, []);
    measures.get(id).push({ m: r.measure, g: Number(r.grams) });
  }
  const rules = [];
  const errors = [];
  readFileSync(join(root, 'data/nutrition-rules.txt'), 'utf8').split(/\r?\n/).forEach((line, n) => {
    const l = line.trim();
    if (!l || l.startsWith('//')) return;
    const parts = l.split(' | ').map((s) => s.trim());
    const id = Number(parts[1]);
    if (parts.length < 2 || !Number.isInteger(id)) return errors.push(`nutrition-rules.txt:${n + 1}: expected "pattern | id"`);
    if (id && !food.has(id)) return errors.push(`nutrition-rules.txt:${n + 1}: no CNF food ${id}`);
    const opt = Object.fromEntries((parts[2] ?? '').split(/\s+/).filter(Boolean).map((o) => o.split('=')).map(([k, v]) => [k, Number(v)]));
    if (opt.canid && !food.has(opt.canid)) return errors.push(`nutrition-rules.txt:${n + 1}: no CNF food ${opt.canid}`);
    let re;
    try { re = new RegExp(parts[0]); } catch { return errors.push(`nutrition-rules.txt:${n + 1}: bad pattern`); }
    rules.push({ re, id, opt, line: n + 1, used: 0 });
  });

  const density = (id, opt) => {
    if (opt.ml) return opt.ml;
    const ms = measures.get(id) ?? [];
    for (const want of ['250ml', '125ml', '100ml', '15ml', '5ml']) {
      const m = ms.find((x) => x.m.startsWith(want));
      if (m) return m.g / parseInt(want, 10);
    }
    return 1;
  };
  const fallbacks = new Map();
  const eachGrams = (id, opt, name, orig = '') => {
    // "small=" / "large=" / "xl=" on a rule weigh a sized item ("Small flour tortillas | 8").
    if (opt.xl && /^extra[- ]large\b/i.test(orig)) return opt.xl;
    if (opt.large && /^large\b/i.test(orig)) return opt.large;
    if (opt.small && /^small\b/i.test(orig)) return opt.small;
    if (opt.each) return opt.each;
    const ms = measures.get(id) ?? [];
    if (/slice/.test(name)) return ms.find((x) => /^1 (medium |thin |regular )?slice/.test(x.m))?.g ?? 25;
    const ok = ms.filter((x) => /^1 /.test(x.m) && !NOT_EACH.test(x.m) && x.g <= 350);
    const g = (ok.find((x) => /medium/.test(x.m)) ?? ok.find((x) => /\blarge\b/.test(x.m) && !/extra/.test(x.m)) ?? ok[0])?.g;
    if (g) return g;
    fallbacks.set(name, (fallbacks.get(name) ?? 0) + 1);
    return 100;
  };
  // Rough weight of anything unmatched, only to judge how much of a recipe is covered.
  const guessGrams = (ing) => (ing.unit === 'g' ? ing.amount : ML[ing.unit] ? ing.amount * ML[ing.unit] : ing.unit === 'cloves' ? ing.amount * 4 : ing.unit === 'pinch' ? 0.3 : ing.unit === 'taste' ? 0 : ing.amount * 80);

  /** Per serving: [kcal, protein g, carb g, fat g, fibre g, sugar g, sodium mg, saturated fat g], or null if too little matched. */
  function estimate(recipe, unmatched) {
    const sum = new Array(COLS.length).fill(0);
    let known = 0, unknown = 0;
    for (const ing of recipe.ingredients) {
      if (ing.unit === 'taste') continue;
      const b = baseName(ing.name);
      const rule = rules.find((r) => r.re.test(b));
      if (!rule) {
        const g = guessGrams(ing);
        // A pinch of this or a teaspoon of that doesn't change the estimate.
        if (g >= 6 && !/^(tsp|pinch)$/.test(ing.unit)) {
          unknown += g;
          unmatched?.set(b, (unmatched.get(b) ?? 0) + g / recipe.serves);
        }
        continue;
      }
      rule.used++;
      let g;
      if (ing.unit === 'g') g = ing.amount * (BONE.test(ing.name) ? 0.7 : 1);
      else if (ML[ing.unit]) g = ing.amount * ML[ing.unit] * (rule.id ? density(rule.id, rule.opt) : 1);
      else if (ing.unit === 'cloves') g = ing.amount * ((measures.get(rule.id) ?? []).find((x) => /^1 clove/.test(x.m))?.g ?? 4);
      else if (ing.unit === 'pinch') g = 0.3;
      else {
        // "Black beans (540 ml can) | 1": a can, weighed by its size (drained, for beans).
        // Also "Cake mix, 432 g box | 1" and "Pineapple, 540 ml can | 1".
        const can = /(\d+)\s*(ml|g)\s+(cans?|tins?|box(?:es)?|jars?|packages?|bags?|tubs?)\b/i.exec(ing.name);
        g = ing.amount * (!rule.id ? 0 : can ? Number(can[1]) * (can[2].toLowerCase() === 'g' ? 1 : rule.opt.can ?? 0.9) : eachGrams(rule.id, rule.opt, b, ing.name));
      }
      known += g;
      if (!rule.id) continue;
      const canned = rule.opt.canid && /\d+\s*ml (cans?|tins?)\b/i.test(ing.name);
      const per = food.get(canned ? rule.opt.canid : rule.id);
      const use = rule.opt.use ?? 1;
      per.forEach((v, k) => { sum[k] += (v * g * use) / 100; });
    }
    if (!known || known / (known + unknown) < MIN_COVERAGE) return null;
    const s = recipe.serves || 1;
    return sum.map((v, k) => (k === 0 || k === 6 ? Math.round(v / s) : Math.round((v / s) * 10) / 10));
  }

  return { estimate, rules, errors, names, fallbacks };
}
