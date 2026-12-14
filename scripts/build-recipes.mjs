// Turns the hand-written recipe files in data/recipes/*.txt into
// src/data/recipes.json and checks them against the library.
//
//   npm run recipes            build and check
//   npm run recipes -- todo 40 list the next 40 dishes without a recipe
//
// File format (one file holds many recipes):
//
//   # butter-chicken | 4 | Easy             <- library id | serves | Easy/Medium/Hard
//   Chicken thighs | 900 g | M              <- name | amount unit | aisle
//   Salt | taste | S
//   - Marinate | 20 | Toss the chicken...   <- step title | timer minutes (or blank) | text
//
// Amounts: a number (2, 1.5, 1/2, 1 1/2) and a unit: g ml tsp tbsp cup cloves pinch,
// no unit for a count (Eggs | 3), or "taste".
// Aisles: M meat & seafood, D dairy & eggs, V produce, P pantry, F frozen, B bakery,
// S staple (salt, pepper, oil, water: assumed at home, kept off the shopping list).
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadNutrition } from './nutrition.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const library = JSON.parse(readFileSync(join(root, 'src/data/library.json'), 'utf8'));
const byId = new Map(library.map((d) => [d.id, d]));

const AISLE = { M: 'Meat', D: 'Dairy', V: 'Produce', P: 'Pantry', F: 'Frozen', B: 'Bakery', S: 'Pantry' };
const UNITS = new Set(['', 'g', 'ml', 'tsp', 'tbsp', 'cup', 'cloves', 'pinch']);
const UNIT_ALIAS = { clove: 'cloves', cups: 'cup', kg: 'kg', l: 'l' };
const LEVELS = new Set(['Easy', 'Medium', 'Hard']);

const slug = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function parseAmount(raw, where, errors) {
  const t = raw.trim();
  if (t === 'taste') return { amount: 0, unit: 'taste' };
  if (t === 'pinch') return { amount: 1, unit: 'pinch' };
  const m = /^(\d+(?:\.\d+)?)(?:\s+(\d+)\/(\d+)|\/(\d+))?\s*([a-z]*)$/i.exec(t);
  if (!m) { errors.push(`${where}: bad amount "${raw}"`); return { amount: 0, unit: '' }; }
  let amount = Number(m[1]);
  if (m[2]) amount += Number(m[2]) / Number(m[3]);
  if (m[4]) amount = amount / Number(m[4]);
  let unit = m[5].toLowerCase();
  unit = UNIT_ALIAS[unit] ?? unit;
  if (unit === 'kg') { amount *= 1000; unit = 'g'; }
  if (unit === 'l') { amount *= 1000; unit = 'ml'; }
  if (!UNITS.has(unit)) errors.push(`${where}: unknown unit "${unit}"`);
  if (!(amount > 0)) errors.push(`${where}: amount must be above 0`);
  return { amount: Math.round(amount * 1000) / 1000, unit };
}

function parseFile(file, text, out, errors) {
  let cur = null;
  text.split(/\r?\n/).forEach((line, n) => {
    const where = `${file}:${n + 1}`;
    const l = line.trim();
    if (!l || l.startsWith('//')) return;
    if (l.startsWith('# ')) {
      const [id, serves, level] = l.slice(2).split('|').map((s) => s.trim());
      if (!byId.has(id)) errors.push(`${where}: "${id}" is not in the library`);
      if (out[id]) errors.push(`${where}: "${id}" is written twice`);
      if (!(Number(serves) > 0)) errors.push(`${where}: serves must be a number`);
      if (!LEVELS.has(level)) errors.push(`${where}: level must be Easy, Medium or Hard`);
      cur = { serves: Number(serves), level, ingredients: [], steps: [] };
      out[id] = cur;
      cur._where = where;
      return;
    }
    if (!cur) { errors.push(`${where}: line before any "# id" header`); return; }
    if (l.startsWith('- ')) {
      const [title, timer, ...rest] = l.slice(2).split('|').map((s) => s.trim());
      const text = rest.join('|').trim();
      if (!title || !text) errors.push(`${where}: step needs a title and text`);
      const step = { title, text };
      if (timer) {
        const t = Number(timer);
        if (!Number.isInteger(t) || t <= 0 || t > 720) errors.push(`${where}: timer must be whole minutes`);
        else step.timerMin = t;
      }
      cur.steps.push(step);
      return;
    }
    const parts = l.split('|').map((s) => s.trim());
    if (parts.length !== 3) { errors.push(`${where}: ingredient needs "name | amount | aisle"`); return; }
    const [name, amt, aisle] = parts;
    if (!AISLE[aisle]) errors.push(`${where}: unknown aisle "${aisle}"`);
    const { amount, unit } = parseAmount(amt, where, errors);
    let key = slug(name);
    while (cur.ingredients.some((i) => i.key === key)) key += '-2';
    const ing = { key, name, amount, unit, aisle: AISLE[aisle] ?? 'Pantry' };
    if (aisle === 'S') ing.staple = true;
    cur.ingredients.push(ing);
  });
}

const dir = join(root, 'data/recipes');
const recipes = {};
const errors = [];
for (const f of readdirSync(dir).filter((f) => f.endsWith('.txt')).sort()) {
  parseFile(f, readFileSync(join(dir, f), 'utf8'), recipes, errors);
}

for (const [id, r] of Object.entries(recipes)) {
  const d = byId.get(id);
  const min = d?.kind === 'drink' ? 2 : 3;
  if (r.ingredients.length < min) errors.push(`${r._where}: only ${r.ingredients.length} ingredients`);
  if (r.steps.length < 2) errors.push(`${r._where}: needs at least 2 steps`);
  delete r._where;
}

// Ingredient sections (data/sections.txt): "id | Sauce: 3-7,9 | To serve: 10". Unlisted ingredients join
// the first section. Ingredients are reordered so each section's items sit together.
const secFile = join(root, 'data/sections.txt');
let sectioned = 0;
readFileSync(secFile, 'utf8').split(/\r?\n/).forEach((line, n) => {
  const where = `sections.txt:${n + 1}`;
  const l = line.trim();
  if (!l || l.startsWith('//')) return;
  const [id, ...parts] = l.split('|').map((s) => s.trim());
  const r = recipes[id];
  if (!r) { errors.push(`${where}: no recipe "${id}"`); return; }
  if (parts.length < 2) { errors.push(`${where}: needs at least two sections`); return; }
  const groupOf = new Array(r.ingredients.length).fill(null);
  const names = [];
  for (const part of parts) {
    const m = /^([^:]{1,32}):\s*([\d,\s-]+)$/.exec(part);
    if (!m) { errors.push(`${where}: bad section "${part}"`); continue; }
    const name = m[1].trim();
    if (names.includes(name)) errors.push(`${where}: "${name}" twice`);
    names.push(name);
    for (const bit of m[2].split(',').map((x) => x.trim()).filter(Boolean)) {
      const [a, b] = bit.split('-').map(Number);
      for (let k = a; k <= (b || a); k++) {
        if (!(k >= 1 && k <= r.ingredients.length)) { errors.push(`${where}: ${id} has no ingredient ${k}`); continue; }
        if (groupOf[k - 1]) errors.push(`${where}: ingredient ${k} (${r.ingredients[k - 1].name}) is in two sections`);
        groupOf[k - 1] = name;
      }
    }
  }
  r.ingredients.forEach((ing, k) => { ing.group = groupOf[k] ?? names[0]; });
  r.ingredients = names.flatMap((nm) => r.ingredients.filter((i) => i.group === nm));
  if (r.ingredients.some((i) => !names.includes(i.group))) errors.push(`${where}: lost an ingredient`);
  sectioned++;
});

// Descriptions (data/descriptions/*.txt): "id | A sentence or two about the dish."
const descDir = join(root, 'data/descriptions');
let described = 0;
for (const file of readdirSync(descDir).filter((f) => f.endsWith('.txt')).sort()) {
  readFileSync(join(descDir, file), 'utf8').split(/\r?\n/).forEach((line, n) => {
    const where = `${file}:${n + 1}`;
    const l = line.trim();
    if (!l || l.startsWith('//')) return;
    const bar = l.indexOf('|');
    const id = l.slice(0, bar).trim();
    const text = l.slice(bar + 1).trim();
    const r = recipes[id];
    if (bar < 0 || !text) { errors.push(`${where}: expected "id | text"`); return; }
    if (!r) { errors.push(`${where}: no recipe "${id}"`); return; }
    if (r.description) errors.push(`${where}: "${id}" described twice`);
    if (text.length > 400) errors.push(`${where}: description over 400 characters`);
    r.description = text;
    described++;
  });
}
const undescribed = library.filter((d) => recipes[d.id] && !recipes[d.id].description);
if (process.argv[2] !== 'todo' && process.env.ALLOW_UNDESCRIBED !== '1' && undescribed.length) {
  errors.push(`${undescribed.length} dish(es) have no description, e.g. ${undescribed.slice(0, 5).map((d) => d.id).join(', ')}`);
}

const missing = library.filter((d) => !recipes[d.id]);

if (process.argv[2] === 'todo') {
  const n = Number(process.argv[3] ?? 40);
  for (const d of missing.slice(0, n)) {
    console.log(`${d.id} | ${d.name} | ${d.kind}/${d.group} | ${d.cuisine} | ${d.protein || '-'} | ${d.minutes}m | ${d.tags.join(',')}`);
  }
  console.log(`${missing.length} still to write`);
  process.exit(0);
}

if (errors.length) {
  console.error(errors.slice(0, 60).join('\n'));
  console.error(`${errors.length} problem(s)`);
  process.exit(1);
}

// Nutrition estimates per serving (scripts/nutrition.mjs), written beside the recipes.
const nutrition = loadNutrition(root);
errors.push(...nutrition.errors);
const unmatched = new Map();
const perServing = {};
for (const d of library) {
  const r = recipes[d.id];
  const est = r ? nutrition.estimate(r, unmatched) : null;
  if (est) perServing[d.id] = est;
}
if (process.argv[2] === 'nutrition') {
  const top = [...unmatched].sort((a, b) => b[1] - a[1]).slice(0, Number(process.argv[3] ?? 60));
  console.log(top.map(([n, g]) => `${n}: ${Math.round(g)} g/serving across recipes`).join('\n'));
  console.log(`Counted items weighed by guess (100 g): ${[...nutrition.fallbacks].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ×${v}`).join(', ')}`);
  console.log(`Unused rules: ${nutrition.rules.filter((r) => !r.used).map((r) => r.line).join(', ') || 'none'}`);
}

// Same order as the library, so the output is stable.
const ordered = Object.fromEntries(library.filter((d) => recipes[d.id]).map((d) => [d.id, recipes[d.id]]));
writeFileSync(join(root, 'src/data/recipes.json'), JSON.stringify(ordered) + '\n');
writeFileSync(join(root, 'src/data/nutrition.json'), JSON.stringify(perServing) + '\n');
const byKind = {};
for (const d of missing) byKind[d.kind] = (byKind[d.kind] ?? 0) + 1;
console.log(`Wrote ${Object.keys(ordered).length} recipes to src/data/recipes.json (${sectioned} with ingredient sections, ${described} described, ${Object.keys(perServing).length} with nutrition)`);
console.log(missing.length ? `Still to write: ${JSON.stringify(byKind)}` : 'Every dish has a recipe.');
