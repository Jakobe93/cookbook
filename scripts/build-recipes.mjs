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

// Same order as the library, so the output is stable.
const ordered = Object.fromEntries(library.filter((d) => recipes[d.id]).map((d) => [d.id, recipes[d.id]]));
writeFileSync(join(root, 'src/data/recipes.json'), JSON.stringify(ordered) + '\n');
const byKind = {};
for (const d of missing) byKind[d.kind] = (byKind[d.kind] ?? 0) + 1;
console.log(`Wrote ${Object.keys(ordered).length} recipes to src/data/recipes.json`);
console.log(missing.length ? `Still to write: ${JSON.stringify(byKind)}` : 'Every dish has a recipe.');
