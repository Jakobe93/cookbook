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
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadNutrition } from './nutrition.mjs';
import { loadTools } from './tools.mjs';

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

// Prep tags (data/prep/*.txt), one line per dish, tags split by " ; ":
//   chili-con-carne | keeps 4 ; freezes ; twice ; ahead 2 @1: Chop the onion, pepper and garlic
//   keeps N            days it keeps in the fridge once cooked (0: eat it right away)
//   freezes [months]   freezes well once cooked (3 months unless given)
//   twice              as good or better on a second night (cook once, eat twice)
//   ahead N [@steps]: task          can be done up to N days before cooking (0: earlier the same day)
//   window A-Bh [@steps]: task      must start between B and A hours before cooking (marinate, soak, rise)
//   thaw: name / nothaw: name       override which ingredients need thawing
// @steps lists the recipe steps the task covers (1-based), so cook mode and back-timing can skip them.
const prepDir = join(root, 'data/prep');
const prep = {};
const parseSteps = (s, r, where) => {
  if (!s) return undefined;
  const out = [];
  for (const bit of s.split(',')) {
    const [a, b] = bit.split('-').map(Number);
    for (let k = a; k <= (b || a); k++) {
      if (!(k >= 1 && k <= r.steps.length)) errors.push(`${where}: no step ${k}`);
      else out.push(k);
    }
  }
  return out;
};
for (const file of readdirSync(prepDir).filter((f) => f.endsWith('.txt')).sort()) {
  readFileSync(join(prepDir, file), 'utf8').split(/\r?\n/).forEach((line, n) => {
    const where = `prep/${file}:${n + 1}`;
    const l = line.trim();
    if (!l || l.startsWith('//')) return;
    const bar = l.indexOf('|');
    const id = l.slice(0, bar).trim();
    const r = recipes[id];
    if (bar < 0) { errors.push(`${where}: expected "id | tags"`); return; }
    if (!r) { errors.push(`${where}: no recipe "${id}"`); return; }
    if (prep[id]) { errors.push(`${where}: "${id}" tagged twice`); return; }
    const p = {};
    for (const tag of l.slice(bar + 1).split(' ; ').map((t) => t.trim()).filter(Boolean)) {
      let m;
      if ((m = /^keeps (\d+)$/.exec(tag))) p.keeps = Number(m[1]);
      else if ((m = /^freezes(?: (\d+))?$/.exec(tag))) p.freezes = Number(m[1] ?? 3);
      else if (tag === 'twice') p.twice = true;
      else if ((m = /^ahead (\d+)(?: @([\d,-]+))?: (.+)$/.exec(tag))) {
        if (Number(m[1]) > 7) errors.push(`${where}: ahead more than 7 days`);
        (p.ahead ??= []).push({ days: Number(m[1]), steps: parseSteps(m[2], r, where), text: m[3] });
      } else if ((m = /^window (\d+(?:\.\d+)?)-(\d+)h(?: @([\d,-]+))?: (.+)$/.exec(tag))) {
        const [min, max] = [Number(m[1]), Number(m[2])];
        if (!(max > min)) errors.push(`${where}: window must run from fewer to more hours`);
        (p.windows ??= []).push({ min, max, steps: parseSteps(m[3], r, where), text: m[4] });
      } else if ((m = /^(no)?thaw: (.+)$/.exec(tag))) {
        const name = m[2].toLowerCase();
        if (!r.ingredients.some((i) => i.name.toLowerCase().includes(name))) errors.push(`${where}: no ingredient like "${m[2]}"`);
        (p[m[1] ? 'nothaw' : 'thaw'] ??= []).push(name);
      } else errors.push(`${where}: unknown tag "${tag}"`);
    }
    if (p.keeps === undefined) errors.push(`${where}: needs "keeps N"`);
    if (p.twice && !(p.keeps >= 3)) errors.push(`${where}: "twice" needs keeps 3 or more`);
    for (const t of [...(p.ahead ?? []), ...(p.windows ?? [])]) for (const s of t.steps ?? []) {
      if (!(t.steps.length && s)) errors.push(`${where}: bad steps`);
    }
    prep[id] = p;
  });
}
const untagged = library.filter((d) => recipes[d.id] && !prep[d.id]);
if (process.argv[2] !== 'todo' && process.env.ALLOW_UNTAGGED !== '1' && untagged.length) {
  errors.push(`${untagged.length} dish(es) have no prep tags, e.g. ${untagged.slice(0, 5).map((d) => d.id).join(', ')}`);
}

// Recipe checks (data/checks/*.txt): each dish compared against well-rated published recipes.
//   # butter-chicken
//   src RecipeTin Eats | https://www.recipetineats.com/butter-chicken/
//   fix Cream 180 ml -> 250 ml (all three sources use 250-300 ml for 900 g chicken)
//   ok  Ratios, oven temperature and times match
// Every checked dish needs at least two sources. "fix" lines record what changed in data/recipes,
// "ok" lines what was confirmed. Shown on the recipe page as "Checked against …".
const checksDir = join(root, 'data/checks');
const checks = {};
for (const file of readdirSync(checksDir).filter((f) => f.endsWith('.txt')).sort()) {
  let cur = null;
  readFileSync(join(checksDir, file), 'utf8').split(/\r?\n/).forEach((line, n) => {
    const where = `checks/${file}:${n + 1}`;
    const l = line.trim();
    if (!l || l.startsWith('//')) return;
    let m;
    if ((m = /^# (\S+)$/.exec(l))) {
      if (!recipes[m[1]]) errors.push(`${where}: no recipe "${m[1]}"`);
      if (checks[m[1]]) errors.push(`${where}: "${m[1]}" checked twice`);
      cur = checks[m[1]] = { sources: [], fixes: [], ok: [], where };
    } else if (!cur) errors.push(`${where}: expected "# id" first`);
    else if ((m = /^src (.+?) \| (https:\/\/\S+)$/.exec(l))) cur.sources.push({ site: m[1], url: m[2] });
    else if ((m = /^fix (.+)$/.exec(l))) cur.fixes.push(m[1]);
    else if ((m = /^ok (.+)$/.exec(l))) cur.ok.push(m[1]);
    else errors.push(`${where}: expected "src Site | https://…", "fix …" or "ok …"`);
  });
}
for (const [id, c] of Object.entries(checks)) {
  if (c.sources.length < 2) errors.push(`${c.where}: "${id}" needs at least two sources`);
  if (!c.fixes.length && !c.ok.length) errors.push(`${c.where}: "${id}" needs a "fix" or "ok" line`);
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
const prepOrdered = Object.fromEntries(library.filter((d) => prep[d.id]).map((d) => [d.id, prep[d.id]]));
writeFileSync(join(root, 'src/data/prep.json'), JSON.stringify(prepOrdered) + '\n');
const checksOrdered = Object.fromEntries(library.filter((d) => checks[d.id]).map((d) => [d.id, checks[d.id].sources]));
writeFileSync(join(root, 'src/data/checks.json'), JSON.stringify(checksOrdered) + '\n');
// Kitchen tools (src/data/tools.json): found in the steps by data/tool-rules.txt, fixed per recipe in data/tools.txt.
const tools = loadTools(root);
errors.push(...tools.errors);
for (const id of Object.keys(tools.fixes)) if (!recipes[id]) errors.push(`data/tools.txt: "${id}" has no recipe`);
const toolsOut = {};
for (const d of library) { const r = recipes[d.id]; if (!r) continue; const t = tools.toolsFor(d.id, r); if (t.length) toolsOut[d.id] = t; }
writeFileSync(join(root, 'src/data/tools.json'), JSON.stringify(toolsOut) + '\n');
// Where to find harder ingredients in Canada (src/data/finding.json): data/availability.tsv rates every
// ingredient name 1 (any supermarket), 2 (bigger stores / ethnic grocers) or 3 (specialty: swap given).
// Only 2 and 3 reach the app, per recipe and ingredient key, so recipes themselves stay as published.
const availFile = join(root, 'data/availability.tsv');
const finding = {};
const unrated = new Set();
if (existsSync(availFile)) {
  const avail = new Map();
  readFileSync(availFile, 'utf8').split('\n').forEach((line, n) => {
    if (!line.trim() || line.startsWith('//')) return;
    const [name, level, where = '', swap = ''] = line.split('\t');
    if (!['1', '2', '3'].includes(level)) return errors.push(`availability.tsv:${n + 1}: level must be 1, 2 or 3`);
    if (level === '3' && !swap.trim()) errors.push(`availability.tsv:${n + 1}: level 3 needs a swap`);
    avail.set(name.trim(), [Number(level), where.trim(), swap.trim()]);
  });
  const norm = (s) => s.replace(/\s*\(.*?\)/g, '').split(',')[0].trim().toLowerCase();
  for (const d of library) {
    const r = recipes[d.id]; if (!r) continue;
    for (const i of r.ingredients) {
      const a = avail.get(norm(i.name));
      if (!a) unrated.add(norm(i.name));
      if (a && a[0] >= 2) (finding[d.id] ??= {})[i.key] = a;
    }
  }
}
writeFileSync(join(root, 'src/data/finding.json'), JSON.stringify(finding) + '\n');
if (existsSync(availFile) && unrated.size) console.log(`Not rated in data/availability.tsv (${unrated.size}): ${[...unrated].slice(0, 12).join('; ')}`);
// Search aliases (src/data/aka.json): brands named as shopping hints in ingredients, e.g.
// "Chili-lime seasoning (like Tajín)", plus data/aka.txt lines "id | Ritz, butter crackers".
// Lowercased and accent-free, so "tajin" finds Tajín.
const fold = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const aka = {};
const addAka = (id, words) => { if (!recipes[id]) return; const cur = new Set((aka[id] ?? '').split(' | ').filter(Boolean)); for (const w of words) cur.add(fold(w.trim())); aka[id] = [...cur].filter(Boolean).join(' | '); };
for (const [id, r] of Object.entries(recipes)) {
  for (const i of r.ingredients) for (const m of i.name.matchAll(/\(like ([^)]+)\)/g)) addAka(id, m[1].split(/ or |, /));
}
for (const line of readFileSync(join(root, 'data/aka.txt'), 'utf8').split('\n')) {
  if (!line.trim() || line.startsWith('//')) continue;
  const [id, words] = line.split('|').map((x) => x.trim());
  if (!recipes[id]) errors.push(`data/aka.txt: "${id}" has no recipe`);
  else addAka(id, words.split(','));
}
const akaOrdered = Object.fromEntries(library.filter((d) => aka[d.id]).map((d) => [d.id, aka[d.id]]));
writeFileSync(join(root, 'src/data/aka.json'), JSON.stringify(akaOrdered) + '\n');
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }

const byKind = {};
for (const d of missing) byKind[d.kind] = (byKind[d.kind] ?? 0) + 1;
console.log(`Wrote ${Object.keys(ordered).length} recipes to src/data/recipes.json (${sectioned} with ingredient sections, ${described} described, ${Object.keys(perServing).length} with nutrition, ${Object.keys(prepOrdered).length} with prep tags, ${Object.keys(checksOrdered).length} checked against published recipes, ${Object.keys(toolsOut).length} with a tool list)`);
console.log(missing.length ? `Still to write: ${JSON.stringify(byKind)}` : 'Every dish has a recipe.');
