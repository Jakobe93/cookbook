// Turns data/seed/*.csv (exported from the Meal-Kit Recipe Library sheet) into
// src/data/library.json, the recipe list the app ships with.
// Run: npm run data
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.length > 1);
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

const list = (s) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : []);
const slug = (s) =>
  s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const kinds = [
  ['meals.csv', 'meal'], ['snacks.csv', 'snack'], ['desserts.csv', 'dessert'],
  ['sides.csv', 'side'], ['drinks.csv', 'drink'],
];

const out = [];
const ids = new Set();
for (const [file, kind] of kinds) {
  for (const r of parseCsv(readFileSync(join(root, 'data/seed', file), 'utf8'))) {
    let id = slug(r.Dish);
    if (ids.has(id)) throw new Error(`Duplicate dish: ${r.Dish}`);
    ids.add(id);
    out.push({
      id,
      name: r.Dish,
      kind,
      group: r.Collection || r.Category,
      mealTypes: list(r['Meal type']),
      occasions: list(r.Occasion),
      cuisine: r.Cuisine,
      protein: r['Main protein'] || '',
      minutes: Number(r['Time (min)']),
      cost: Number(r['Cost per serving (CAD)']),
      tags: list(r['Diet tags']),
      pairs: list(r['Pairs well with']).map(slug),
    });
  }
}

for (const d of out) for (const p of d.pairs) if (!ids.has(p)) throw new Error(`${d.name} pairs with missing side ${p}`);

writeFileSync(join(root, 'src/data/library.json'), JSON.stringify(out));
console.log(`Wrote ${out.length} dishes to src/data/library.json`);
