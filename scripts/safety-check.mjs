// Food-safety sweep over every recipe: flags steps that cook raw meat, poultry, fish, shellfish or eggs
// without a way to tell they're done, whole birds below 82°C, ground meat with no "no pink"/71°C,
// steak doneness written as plain text instead of a doneness token, and marinate steps shorter than
// the prep window. Run after `node scripts/build-recipes.mjs`:  node scripts/safety-check.mjs [--all]
import { readFileSync } from 'node:fs';

const recipes = JSON.parse(readFileSync(new URL('../src/data/recipes.json', import.meta.url)));
const prep = JSON.parse(readFileSync(new URL('../src/data/prep.json', import.meta.url)));

const COOKED = /cooked|smoked|cured|canned|deli|rotisserie|prosciutto|salami|pepperoni|ham\b|bacon bits|jerky|anchov|leftover|tuna \(|sardines|lox|smoked salmon|crab meat|imitation|bacon|roast turkey|roast beef|roast pork|corned|pastrami|spam|fish cake|drippings|sushi-grade|guanciale|pancetta|peameal|back bacon|lobster shells|cocktail sausage|hot dog|lap cheong|chinese sausage/i;
// Whole cuts of beef and lamb are safe once the outside is seared, so they only need a doneness cue when a token or word asks for one.
const WHOLE_RED = /steak|sirloin|striploin|ribeye|rib-eye|flank|skirt|short rib|eye of round|tenderloin|brisket|chuck roast|lamb (leg|shoulder|chop|rack)/i;
const POULTRY = /chicken|turkey|duck|cornish|hen\b|quail/i;
const GROUND = /ground|mince|sausage|chorizo|meatball|burger|patt(y|ies)/i;
const FISH = /salmon|trout|cod|halibut|tilapia|haddock|walleye|pickerel|pollock|snapper|bass|mahi|tuna|swordfish|fish|sole|perch|whitefish|arctic char|sablefish/i;
const SHELL = /shrimp|prawn|scallop|mussel|clam|lobster|crab|calamari|squid|oyster/i;
const DONE = /°C|no longer pink|until pink|turn pink|pink and|\{(red|redfinal|pork|duck|venison|fish)(:\d+)?\}|no pink|opaque|flakes|cooked through|open\b|until (it'?s )?done|set\b|firm|juices run clear|falls? apart|fall-apart|fork-tender|very tender|tender|shred/i;
const COOK = /\b(cook|sear|fry|roast|bake|grill|broil|simmer|braise|poach|sauté|saute|brown|steam|stir-fry|air-fry|smoke)\w*/i;

const issues = [];
const add = (id, kind, msg) => issues.push({ id, kind, msg });

for (const [id, r] of Object.entries(recipes)) {
  const raw = r.ingredients.filter((i) => i.aisle === 'Meat' && !COOKED.test(i.name));
  const text = r.steps.map((s) => s.text).join(' ');
  if (!raw.length) continue;
  const names = raw.map((i) => i.name).join(', ');

  // 1. Raw protein with no doneness cue anywhere in the method.
  const needs = raw.filter((i) => !(WHOLE_RED.test(i.name) && !/pork|ground/i.test(i.name)));
  if (needs.length && COOK.test(text) && !DONE.test(text)) add(id, 'no-doneness', needs.map((i) => i.name).join(', '));

  // 2. Whole birds below 82°C.
  if (raw.some((i) => /whole (chicken|turkey|duck)|spatchcock|cornish|turkey, thawed|whole turkey/i.test(i.name))) {
    const temps = [...text.matchAll(/(\d{2})°C/g)].map((m) => +m[1]).filter((t) => t >= 60 && t < 100);
    if (!temps.some((t) => t >= 82)) add(id, 'whole-bird', `temps: ${temps.join(', ') || 'none'}`);
  }

  // 3. Ground meat / sausage without "no pink", 71°C or 74°C.
  if (raw.some((i) => GROUND.test(i.name)) && !/no pink|no longer pink|7[14]°C|cooked through/i.test(text)) add(id, 'ground', names);

  // 4. Poultry with no 74/80/82 and no "cooked through".
  if (raw.some((i) => POULTRY.test(i.name) && !/duck/i.test(i.name)) && !/(7[4-9]|8[0-2])°C|cooked through|no pink|no longer pink|\{duck\}/i.test(text))
    add(id, 'poultry', names);

  // 5. Fish/shellfish with no flake/opaque/temperature cue (raw dishes like tataki or ceviche are listed for a look).
  if (raw.some((i) => FISH.test(i.name) || SHELL.test(i.name)) && !/flake|opaque|7[04]°C|\{fish\}|open|pink|cooked through|raw|rubbery/i.test(text))
    add(id, 'seafood', names);

  // 6. Steak doneness as plain words.
  if (/medium-rare|medium rare|rare\b/i.test(text) && !/\{red/.test(text)) add(id, 'doneness-text', 'medium-rare in text without a {red} token');

  // 7. Marinate/brine steps shorter than the prep window.
  for (const w of prep[id]?.windows ?? []) {
    if ((w.steps ?? []).some((n) => /hour|overnight|\bday\b|longer is better/i.test(r.steps[n - 1]?.text ?? ''))) continue;
    for (const n of w.steps ?? []) {
      const s = r.steps[n - 1];
      if (s?.timerMin && s.timerMin < w.min * 60 && /marin|brine|soak/i.test(s.title + s.text) && !/hour|overnight|\bday\b|longer is better/i.test(s.text) && !/noodle|mushroom|wrapper|rice paper/i.test(s.text)) add(id, 'marinade', `step ${n} timer ${s.timerMin} min, prep window ${w.min}-${w.max} h`);
    }
  }
}

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(issues));
  process.exit(0);
}
const by = {};
for (const i of issues) (by[i.kind] ??= []).push(i);
for (const [k, v] of Object.entries(by)) {
  console.log(`\n${k}: ${v.length}`);
  for (const i of process.argv.includes('--all') ? v : v.slice(0, 15)) console.log(`  ${i.id}: ${i.msg}`);
}
console.log(`\n${issues.length} issue(s) in ${new Set(issues.map((i) => i.id)).size} recipe(s)`);
