// Kitchen tools per recipe, from data/tool-rules.txt (step text, or ingredient names for "ing" rules)
// plus per-recipe fixes in data/tools.txt ("id | + Tool ; - Tool"). See data/tool-rules.txt.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

// Sentences about the oven never mean a candy or deep-fry thermometer.
const NOT_IN_OVEN = new Set(['Candy thermometer', 'Deep-fry thermometer', 'Deep fryer or heavy pot']);

export function loadTools(root) {
  const errors = [];
  const rules = [];
  readFileSync(join(root, 'data/tool-rules.txt'), 'utf8').split('\n').forEach((line, n) => {
    if (!line.trim() || line.startsWith('//')) return;
    const parts = line.split(' | ');
    if (parts.length < 2) return errors.push(`tool-rules.txt:${n + 1}: expected "Tool | regex"`);
    const [tool, pat, where] = [parts[0].trim(), parts[1].trim(), (parts[2] || '').trim()];
    const flags = where.split(/\s+/);
    try { rules.push({ tool, re: new RegExp(pat, 'i'), ing: flags.includes('ing'), weak: flags.includes('weak'), used: 0 }); }
    catch (e) { errors.push(`tool-rules.txt:${n + 1}: ${e.message}`); }
  });
  const order = [...new Set(rules.map((r) => r.tool))];
  const fixes = {};
  const fixFile = join(root, 'data/tools.txt');
  if (existsSync(fixFile)) {
    readFileSync(fixFile, 'utf8').split('\n').forEach((line, n) => {
      if (!line.trim() || line.startsWith('//')) return;
      const [id, rest = ''] = line.split('|').map((x) => x.trim());
      fixes[id] = rest.split(';').map((x) => x.trim()).filter(Boolean).map((x) => {
        if (!/^[+-] /.test(x)) errors.push(`tools.txt:${n + 1}: start each change with "+ " or "- "`);
        return { add: x[0] === '+', tool: x.slice(2).trim() };
      });
    });
  }
  function toolsFor(id, recipe) {
    const found = new Set();
    const sentences = recipe.steps.flatMap((s) => `${s.title}. ${s.text}`.split(/(?<=[.!?])\s+/));
    const names = recipe.ingredients.map((i) => i.name);
    const STOVE = ['Saucepan', 'Large pot', 'Large skillet', 'Dutch oven or heavy pot', 'Wok', 'Griddle', 'Deep fryer or heavy pot', 'Cast-iron or oven-safe skillet', 'Slow cooker', 'Pressure cooker (like Instant Pot)'];
    const shallow = sentences.some((t) => /shallow|\d cm of (hot )?oil|frying pan|skillet/i.test(t));
    const blocked = (r) => r.weak && (r.tool === 'Blender' ? found.has('Food processor') || found.has('Immersion blender')
      : r.tool === 'Deep fryer or heavy pot' ? shallow
      : STOVE.some((t) => found.has(t)));
    for (const r of [...rules.filter((x) => !x.weak), ...rules.filter((x) => x.weak)]) {
      if (found.has(r.tool) || blocked(r)) continue;
      const hit = r.ing
        ? names.some((t) => r.re.test(t))
        : sentences.some((t) => r.re.test(t) && !(NOT_IN_OVEN.has(r.tool) && /\boven\b|\bbake\b|\broast\b/i.test(t)));
      if (hit) { found.add(r.tool); r.used++; }
    }
    for (const f of fixes[id] || []) f.add ? found.add(f.tool) : found.delete(f.tool);
    // An oven-safe skillet already covers the plain skillet; a heavy pot covers the large pot.
    if (found.has('Cast-iron or oven-safe skillet')) found.delete('Large skillet');
    if (found.has('Dutch oven or heavy pot')) found.delete('Large pot');
    if (found.has('Deep fryer or heavy pot')) found.delete('Dutch oven or heavy pot');
    if (found.has('Wok')) found.delete('Large skillet');
    if (found.has('Deep-fry thermometer')) found.delete('Candy thermometer');
    const rank = (t) => { const i = order.indexOf(t); return i < 0 ? 999 : i; };
    return [...found].sort((a, b) => rank(a) - rank(b));
  }
  return { toolsFor, errors, rules, fixes };
}
