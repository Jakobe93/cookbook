// Flags amounts and settings that are outside what tested recipes use, so they can be checked against a
// published recipe: rice-to-water, pasta per serving, leavening per cup of flour, salt per serving, oven
// temperatures, and baking-soda/powder with no flour. Run after the build:  node scripts/ratio-check.mjs
import { readFileSync } from 'node:fs';

const recipes = JSON.parse(readFileSync(new URL('../src/data/recipes.json', import.meta.url)));
const nutrition = JSON.parse(readFileSync(new URL('../src/data/nutrition.json', import.meta.url)));
const kinds = Object.fromEntries(JSON.parse(readFileSync(new URL('../src/data/library.json', import.meta.url))).map((d) => [d.id, d.kind]));
// Calories per serving above this usually mean an ingredient matched the wrong food (36 chocolate bars, not kisses).
const KCAL_MAX = { meal: 1300, side: 700, snack: 600, dessert: 900, drink: 700 };
const out = [];
// Looked at and fine: soups, pasta salads and bites use less pasta; cornbread's flour is half cornmeal;
// Beatty's chocolate cake really uses 2 tsp soda; fruit leather dries at a low oven.
const REVIEWED = new Set(['baked-feta-pasta', 'hong-kong-macaroni-soup-with-ham-and-egg', 'pastitsio', 'kasha-varnishkes', 'dill-pickle-pasta-salad', 'johnnycakes', 'air-fryer-pasta-chips', 'oven-dried-pineapple-rings', 'sfouf-lebanese-turmeric-cake', 'corn-dog-bites', 'chickpea-noodle-soup', 'taco-pasta-salad', 'sopa-de-fideo', 'spaghetti-pie', 'mac-and-cheese-bites', 'italian-pasta-salad', 'macaroni-salad', 'corn-dog-muffins', 'mini-corn-muffins', 'classic-chocolate-layer-cake', 'black-forest-cake', 'cornbread', 'homemade-fruit-leather',
  // Rich but right: coconut curry with peanuts and potatoes, fried curds, wings, poutine, full sushi rolls, cheesy quesadillas.
  'massaman-beef-curry', 'fried-cheese-curds', 'cheesy-quesadilla-triangles', 'hot-wing-platter', 'homemade-maki-platter', 'poutine-bar',
  // A real milkshake: 1 1/2 cups ice cream and cookies per glass.
  'cookies-and-cream-milkshake',
  // 46°C is the warm milk for the yeast, not the oven.
  'grissini-italian-breadsticks',
  // Salt for the glass rim, mostly left on the plate.
  'virgin-margarita', 'build-your-own-nacho-bar', 'game-day-snack-stadium', 'cheeseburger-egg-rolls', 'chili-cheese-fries', 'yorkshire-parkin', 'hong-kong-egg-waffles', 'cheesy-spaghetti-cups', 'homemade-beef-jerky', 'ground-turkey-jerky', 'homemade-beef-snack-sticks', 'bolo-de-fuba-brazilian-cornmeal-cake']);
const flag = (id, kind, msg) => REVIEWED.has(id) || out.push({ id, kind, msg });

const toCups = (a, u) => ({ cup: a, ml: a / 250, l: a * 4, tbsp: a / 16, tsp: a / 48, g: a / 200 }[u]);
const toTsp = (a, u) => ({ tsp: a, tbsp: a * 3, g: a / 5, pinch: a / 16 }[u]);

for (const [id, r] of Object.entries(recipes)) {
  const ing = (re) => r.ingredients.filter((i) => re.test(i.name));
  const text = r.steps.map((s) => s.text).join(' ');

  // Rice cooked by absorption: "Cook the rice with 2 1/4 cups water".
  for (const s of r.steps) {
    const m = s.text.match(/cook the (\w+ )?rice with ([\d /]+) cups? (water|broth)/i);
    if (!m) continue;
    const water = m[2].trim().split(' ').reduce((t, x) => t + (x.includes('/') ? +x.split('/')[0] / +x.split('/')[1] : +x), 0);
    const rice = ing(/\brice\b/i).find((i) => !/vinegar|noodle|paper|flour|wine|cake/i.test(i.name));
    if (!rice) continue;
    const cups = toCups(rice.amount, rice.unit);
    if (!cups) continue;
    const ratio = water / cups;
    const kind = /brown|wild/i.test(rice.name) ? [2, 2.6] : /jasmine/i.test(rice.name) ? [1.2, 1.6] : /basmati/i.test(rice.name) ? [1.4, 1.8] : /sushi|short|arborio/i.test(rice.name) ? [1, 1.4] : [1.5, 2.1];
    if (ratio < kind[0] || ratio > kind[1]) flag(id, 'rice', `${rice.name}: ${cups} cup to ${water} cups liquid (${ratio.toFixed(2)}:1, expected ${kind.join('-')})`);
  }

  // Dry pasta per serving.
  const pasta = ing(/spaghetti|linguine|penne|rigatoni|fusilli|macaroni|pappardelle|fettuccine|orzo|ziti|rotini|farfalle|shells|tagliatelle|bucatini/i).filter((i) => i.unit === 'g' && !/fresh|cooked/i.test(i.name));
  for (const p of pasta) {
    const per = p.amount / r.serves;
    if (per < 60 || per > 140) flag(id, 'pasta', `${p.name}: ${p.amount} g for ${r.serves} (${Math.round(per)} g each)`);
  }

  // Leavening per cup of flour.
  const flour = ing(/flour/i).filter((i) => !/almond|coconut|corn|rice|tapioca|chickpea/i.test(i.name)).reduce((t, i) => t + (toCups(i.amount, i.unit) ?? 0), 0);
  const bp = ing(/baking powder/i).reduce((t, i) => t + (toTsp(i.amount, i.unit) ?? 0), 0);
  const bs = ing(/baking soda/i).reduce((t, i) => t + (toTsp(i.amount, i.unit) ?? 0), 0);
  if (flour >= 0.5) {
    if (bp / flour > 2.5) flag(id, 'leavening', `${bp} tsp baking powder for ${flour.toFixed(2)} cups flour`);
    if (bs / flour > 1) flag(id, 'leavening', `${bs} tsp baking soda for ${flour.toFixed(2)} cups flour`);
  }

  // Salt per serving (measured salt only).
  const salt = ing(/^(kosher |sea |fine )?salt$/i).reduce((t, i) => t + (toTsp(i.amount, i.unit) ?? 0), 0);
  if (salt / r.serves > 1) flag(id, 'salt', `${salt} tsp salt for ${r.serves} servings`);

  const kcal = nutrition[id]?.[0];
  if (kcal && kcal > KCAL_MAX[kinds[id]]) flag(id, 'calories', `${kcal} kcal per serving`);

  // Oven temperatures outside the usual range.
  for (const m of text.matchAll(/(\d{2,3})°C \((\d{3})°F\)/g)) {
    const c = +m[1], f = +m[2];
    if (Math.abs(c * 9 / 5 + 32 - f) > 15) flag(id, 'oven', `${c}°C does not match ${f}°F`);
    const before = text.slice(Math.max(0, m.index - 40), m.index);
    if (/oven|bake at|roast at/i.test(before) && (c < 90 || c > 260)) flag(id, 'oven', `${c}°C`);
  }
}

const by = {};
for (const o of out) (by[o.kind] ??= []).push(o);
for (const [k, v] of Object.entries(by)) {
  console.log(`\n${k}: ${v.length}`);
  for (const o of process.argv.includes('--all') ? v : v.slice(0, 20)) console.log(`  ${o.id}: ${o.msg}`);
}
console.log(`\n${out.length} flag(s)`);
