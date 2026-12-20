// Finds candidate photos on Wikimedia Commons for dishes that have no photo yet.
// Candidates are NOT used by the app: they go to candidates/ (pushed to the photo-candidates branch)
// so each one can be checked by eye before scripts/fetch-photos.mjs --adopt moves it into assets/.
//
//   node scripts/commons-photos.mjs            search every dish without a photo
//   LIMIT=50 node scripts/commons-photos.mjs   only the first 50 (for a test)
//   WIKI=1 node scripts/commons-photos.mjs     second pass: each dish's Wikipedia article photo
//
// Only freely licensed files are kept (public domain, CC0, CC BY, CC BY-SA); the author, licence and
// file page are saved so the app can credit them.

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const lib = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/library.json'), 'utf8'));
const dishes = Array.isArray(lib) ? lib : lib.dishes ?? Object.values(lib);
const OUT = path.join(ROOT, 'candidates');
fs.mkdirSync(OUT, { recursive: true });
const META = path.join(OUT, 'candidates.json');
const meta = fs.existsSync(META) ? JSON.parse(fs.readFileSync(META, 'utf8')) : {};

const UA = 'ReadyMadeCookbook/1.0 (https://github.com/Jakobe93/cookbook; recipe app photo credits)';
const API = 'https://commons.wikimedia.org/w/api.php';
const WIDTH = 560;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const LICENCE_OK = /^(cc0|public domain|pd|cc by(-sa)? \d(\.\d)?( [a-z]+)?|cc by(-sa)?)$/i;
const BAD_TITLE = /\b(map|logo|diagram|chart|menu|sign|label|packag|poster|book|cover|stamp|coin|flag|drawing|illustration|clip ?art|icon|screenshot|advert|recipe card|restaurant front|storefront|shop front|market stall|vending|statue|painting|museum|frozen|swanson|hungry man|tv dinner|microwave|box(ed)? meal)\b/i;
const STOP = new Set(['with', 'and', 'the', 'a', 'of', 'in', 'on', 'style', 'easy', 'classic', 'homemade', 'quick', 'simple', 'best', 'my', 'mini', 'big', 'batch', 'one', 'pan', 'sheet', 'skillet', 'instant', 'pot', 'slow', 'cooker', 'air', 'fryer', 'baked', 'freezer', 'make', 'ahead', 'prep', 'bowls', 'bowl', 'jars', 'kit', 'packs', 'boxes', 'box', 'for', 'two', 'or']);

const stem = (w) => w.replace(/(ies)$/, 'y').replace(/(es|s)$/, '');
const words = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map(stem);
const strip = (html) => String(html ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

// Search phrasings, most specific first: the native name in front of the brackets, then the English one inside.
function queries(name) {
  const out = [];
  const m = name.match(/^(.*?)\s*\((.*)\)\s*$/);
  if (m) { out.push(m[1], m[2]); } else out.push(name);
  return [...new Set(out.map((q) => q.replace(/&/g, 'and').trim()).filter(Boolean))];
}

async function api(params) {
  const url = `${API}?${new URLSearchParams({ format: 'json', formatversion: '2', ...params })}`;
  for (let tries = 0; tries < 3; tries++) {
    const r = await fetch(url, { headers: { 'User-Agent': UA } });
    if (r.ok) return r.json();
    await sleep(2000 * (tries + 1));
  }
  return null;
}

// Second pass (WIKI=1): the lead photo of the dish's Wikipedia article, chosen by its editors.
async function fromWikipedia(dish) {
  for (const q of queries(dish.name)) {
    const want = words(q);
    if (!want.length) continue;
    const r = await fetch(`https://en.wikipedia.org/w/api.php?${new URLSearchParams({ format: 'json', formatversion: '2', action: 'query', generator: 'search', gsrsearch: q, gsrlimit: '3', prop: 'pageimages', piprop: 'name' })}`, { headers: { 'User-Agent': UA } });
    await sleep(250);
    if (!r.ok) continue;
    const pages = ((await r.json())?.query?.pages ?? []).sort((a, b) => a.index - b.index);
    for (const p of pages) {
      const have = new Set(words(p.title));
      if (want.filter((w) => have.has(w)).length < Math.min(want.length, 2) || !p.pageimage) continue;
      const j = await api({ action: 'query', titles: `File:${p.pageimage}`, prop: 'imageinfo', iiprop: 'url|extmetadata|mime|size', iiurlwidth: String(WIDTH) });
      await sleep(250);
      const ii = j?.query?.pages?.[0]?.imageinfo?.[0];
      if (!ii || !/jpeg|png|webp/.test(ii.mime) || ii.width < 400) continue;
      const em = ii.extmetadata ?? {};
      const licence = strip(em.LicenseShortName?.value);
      if (!LICENCE_OK.test(licence)) continue;
      return { title: p.pageimage.replace(/\.[a-z]+$/i, ''), thumb: ii.thumburl, page: ii.descriptionurl, licence, licenceUrl: strip(em.LicenseUrl?.value), by: strip(em.Artist?.value).slice(0, 80) || 'Unknown author', query: q, article: p.title, others: [] };
    }
  }
  return null;
}

async function find(dish) {
  if (process.env.WIKI) return fromWikipedia(dish);
  for (const q of queries(dish.name)) {
    const want = words(q);
    if (!want.length) continue;
    const j = await api({ action: 'query', generator: 'search', gsrnamespace: '6', gsrsearch: `${q} filetype:bitmap`, gsrlimit: '12', prop: 'imageinfo', iiprop: 'url|extmetadata|mime|size', iiurlwidth: String(WIDTH) });
    await sleep(250);
    const pages = j?.query?.pages ?? [];
    const scored = [];
    for (const p of pages) {
      const ii = p.imageinfo?.[0];
      if (!ii || !/jpeg|png|webp/.test(ii.mime) || ii.width < 480 || ii.height < 320) continue;
      const em = ii.extmetadata ?? {};
      const licence = strip(em.LicenseShortName?.value);
      if (!LICENCE_OK.test(licence)) continue;
      const title = p.title.replace(/^File:/, '').replace(/\.[a-z]+$/i, '');
      if (BAD_TITLE.test(title)) continue;
      const have = new Set(words(title));
      const hits = want.filter((w) => have.has(w)).length;
      // every main word of a one- or two-word name; at least two words of longer names
      if (hits < Math.min(want.length, 2)) continue;
      scored.push({ score: hits * 10 - Math.abs(ii.width / ii.height - 1.4), title, thumb: ii.thumburl, page: ii.descriptionurl, licence, licenceUrl: strip(em.LicenseUrl?.value), by: strip(em.Artist?.value).slice(0, 80) || 'Unknown author' });
    }
    scored.sort((a, b) => b.score - a.score);
    if (scored.length) return { ...scored[0], query: q, others: scored.slice(1, 4).map((s) => s.page) };
  }
  return null;
}

const sharp = (await import('sharp')).default;
const tried = process.env.WIKI ? (meta.__wiki ??= {}) : meta;
const todo = dishes.filter((d) => !fs.existsSync(path.join(ROOT, 'assets/photos', `${d.id}.webp`)) && !(d.id in tried));
const limit = Number(process.env.LIMIT || todo.length);
let found = 0, n = 0;
for (const d of todo.slice(0, limit)) {
  n++;
  try {
    const c = await find(d);
    if (!c) { tried[d.id] = null; continue; }
    const r = await fetch(c.thumb, { headers: { 'User-Agent': UA } });
    if (!r.ok) { tried[d.id] = null; continue; }
    const buf = Buffer.from(await r.arrayBuffer());
    await sharp(buf).resize({ width: WIDTH, withoutEnlargement: true }).webp({ quality: 62 }).toFile(path.join(OUT, `${d.id}.webp`));
    if (process.env.WIKI) { meta.__wiki[d.id] = true; meta[d.id] = { name: d.name, ...c }; } else meta[d.id] = { name: d.name, ...c };
    found++;
    await sleep(250);
  } catch (e) {
    console.log(`${d.id}: ${e.message}`);
  }
  if (n % 100 === 0) { fs.writeFileSync(META, JSON.stringify(meta, null, 1)); console.log(`${n}/${Math.min(limit, todo.length)} searched, ${found} candidates`); }
}
fs.writeFileSync(META, JSON.stringify(meta, null, 1));
console.log(`Done: ${n} searched, ${found} candidates`);
