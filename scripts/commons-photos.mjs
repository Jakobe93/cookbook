// Finds candidate photos on Wikimedia Commons for dishes that have no photo yet.
// Candidates are NOT used by the app: they go to candidates/ (pushed to the photo-candidates branch)
// so each one can be checked by eye before scripts/fetch-photos.mjs --adopt moves it into assets/.
//
//   node scripts/commons-photos.mjs            search every dish without a photo
//   LIMIT=50 node scripts/commons-photos.mjs   only the first 50 (for a test)
//   PASS=wiki node scripts/commons-photos.mjs      second pass: each dish's Wikipedia article photo (WIKI=1 also works)
//   PASS=cat ...                                   photos filed in the dish's own Commons category
//   PASS=wikidata ...                              the image on the dish's Wikidata entry (finds non-English names)
//   PASS=openverse ...                             Openverse (Flickr and other open collections); stops when its
//                                                  free anonymous quota runs out, the next run carries on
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
// Photos already turned down by eye for a dish, so no pass offers them again.
const REJECTS = path.join(ROOT, 'data/photo-rejects.json');
const rejects = fs.existsSync(REJECTS) ? JSON.parse(fs.readFileSync(REJECTS, 'utf8')) : {};

const UA = 'ReadyMadeCookbook/1.0 (https://github.com/Jakobe93/cookbook; recipe app photo credits)';
const API = 'https://commons.wikimedia.org/w/api.php';
const WIDTH = 560;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const LICENCE_OK = /^(cc0|public domain|pd|cc by(-sa)? \d(\.\d)?( [a-z]+)?|cc by(-sa)?)$/i;
const BAD_TITLE = /\b(map|logo|diagram|chart|menu|sign|label|packag|poster|book|cover|stamp|coin|flag|drawing|illustration|clip ?art|icon|screenshot|advert|recipe card|restaurant front|storefront|shop front|market stall|vending|statue|painting|museum|frozen|swanson|hungry man|tv dinner|microwave|box(ed)? meal)\b/i;
const STOP = new Set(['with', 'and', 'the', 'a', 'of', 'in', 'on', 'style', 'easy', 'classic', 'homemade', 'quick', 'simple', 'best', 'my', 'mini', 'big', 'batch', 'one', 'pan', 'sheet', 'skillet', 'instant', 'pot', 'slow', 'cooker', 'air', 'fryer', 'baked', 'freezer', 'make', 'ahead', 'prep', 'bowls', 'bowl', 'jars', 'kit', 'packs', 'boxes', 'box', 'for', 'two', 'or']);

// Same stem for singular and plural: joe/joes, pie/pies, berry/berries, sandwich/sandwiches, tomato/tomatoes.
const stem = (w) => w.replace(/([^s])s$/, '$1').replace(/e$/, '').replace(/y$/, 'i');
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

const PASS = process.env.PASS || (process.env.WIKI ? 'wiki' : '');

// Licence and credit of one Commons file, or null if it is not a usable photo.
async function commonsFile(file) {
  const j = await api({ action: 'query', titles: `File:${file}`, prop: 'imageinfo', iiprop: 'url|extmetadata|mime|size', iiurlwidth: String(WIDTH) });
  await sleep(250);
  const ii = j?.query?.pages?.[0]?.imageinfo?.[0];
  if (!ii || !/jpeg|png|webp/.test(ii.mime) || ii.width < 400) return null;
  const em = ii.extmetadata ?? {};
  const licence = strip(em.LicenseShortName?.value);
  if (!LICENCE_OK.test(licence)) return null;
  const title = file.replace(/\.[a-z]+$/i, '');
  if (BAD_TITLE.test(title)) return null;
  return { title, thumb: ii.thumburl, page: ii.descriptionurl, licence, licenceUrl: strip(em.LicenseUrl?.value), by: strip(em.Artist?.value).slice(0, 80) || 'Unknown author' };
}

const enough = (want, title) => { const have = new Set(words(title)); return want.filter((w) => have.has(w)).length >= Math.min(want.length, 2); };

// Pass "cat": a Commons category named after the dish, then the first good photo filed in it.
async function fromCategory(dish) {
  for (const q of queries(dish.name)) {
    const want = words(q);
    if (!want.length) continue;
    const j = await api({ action: 'query', list: 'search', srnamespace: '14', srsearch: q, srlimit: '3' });
    await sleep(250);
    for (const hit of j?.query?.search ?? []) {
      const cat = hit.title.replace(/^Category:/, '');
      if (!enough(want, cat) || BAD_TITLE.test(cat) || words(cat).length > want.length + 2) continue;
      const m = await api({ action: 'query', list: 'categorymembers', cmtitle: hit.title, cmtype: 'file', cmlimit: '15' });
      await sleep(250);
      for (const f of m?.query?.categorymembers ?? []) {
        if (!/\.(jpe?g|png|webp)$/i.test(f.title)) continue;
        const c = await commonsFile(f.title.replace(/^File:/, ''));
        if (c) return { ...c, query: q, category: cat, others: [] };
      }
    }
  }
  return null;
}

// Pass "wikidata": the entry for the dish (any language's name), if it is food and has an image.
const FOODISH = /\b(dish|food|soup|stew|cake|bread|dessert|drink|beverage|pastry|cookie|biscuit|sauce|salad|snack|confection|pudding|sweet|noodle|curry|dumpling|pie|tart|candy|porridge|cuisine|sandwich|tea|coffee|condiment|dip|fritter|pancake|rice|meal|appetizer|street food|delicacy)\b/i;
async function fromWikidata(dish) {
  for (const q of queries(dish.name)) {
    const want = words(q);
    if (!want.length) continue;
    const r = await fetch(`https://www.wikidata.org/w/api.php?${new URLSearchParams({ format: 'json', action: 'wbsearchentities', search: q, language: 'en', uselang: 'en', type: 'item', limit: '5' })}`, { headers: { 'User-Agent': UA } });
    await sleep(250);
    if (!r.ok) continue;
    const hits = ((await r.json()).search ?? []).filter((h) => FOODISH.test(h.description ?? '') && enough(want, `${h.label} ${(h.aliases ?? []).join(' ')} ${h.match?.text ?? ''}`));
    if (!hits.length) continue;
    const e = await fetch(`https://www.wikidata.org/w/api.php?${new URLSearchParams({ format: 'json', action: 'wbgetentities', ids: hits.map((h) => h.id).join('|'), props: 'claims' })}`, { headers: { 'User-Agent': UA } });
    await sleep(250);
    if (!e.ok) continue;
    const ents = (await e.json()).entities ?? {};
    for (const h of hits) {
      const file = ents[h.id]?.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
      if (!file) continue;
      const c = await commonsFile(file);
      if (c) return { ...c, query: q, article: `${h.label} (${h.id})`, others: [] };
    }
  }
  return null;
}

// Pass "openverse": openly licensed photos from Flickr and other collections, credited to their source.
let ovStopped = false;
const OV_LIC = { cc0: 'CC0', pdm: 'Public domain', by: 'CC BY', 'by-sa': 'CC BY-SA' };
async function fromOpenverse(dish) {
  for (const q of queries(dish.name)) {
    const want = words(q);
    if (!want.length || ovStopped) continue;
    const r = await fetch(`https://api.openverse.org/v1/images/?${new URLSearchParams({ q, license: 'cc0,pdm,by,by-sa', category: 'photograph', page_size: '20', mature: 'false' })}`, { headers: { 'User-Agent': UA } });
    if (r.status === 429 || r.status === 401 || r.status === 403) { ovStopped = true; console.log(`Openverse quota reached (HTTP ${r.status}); stopping this pass.`); return null; }
    await sleep(1500);
    if (!r.ok) continue;
    const scored = [];
    for (const h of (await r.json()).results ?? []) {
      const title = strip(h.title);
      if (!title || BAD_TITLE.test(title) || !enough(want, `${title}`)) continue;
      if ((h.width && h.width < 480) || (h.height && h.height < 320)) continue;
      const have = new Set(words(title));
      const licence = `${OV_LIC[h.license] ?? h.license.toUpperCase()}${h.license_version && !/^(cc0|pdm)$/.test(h.license) ? ' ' + h.license_version : ''}`;
      const via = h.source === 'flickr' ? 'Flickr' : String(h.source || h.provider || 'Openverse').replace(/_/g, ' ').replace(/^./, (x) => x.toUpperCase());
      scored.push({ score: want.filter((w) => have.has(w)).length * 10 - (h.width && h.height ? Math.abs(h.width / h.height - 1.4) : 1), title, thumb: h.thumbnail || h.url, page: h.foreign_landing_url, licence, licenceUrl: h.license_url, by: strip(h.creator).slice(0, 80) || 'Unknown author', site: 'cc', via, pid: `openverse:${h.id}` });
    }
    scored.sort((a, b) => b.score - a.score);
    if (scored.length) { const { score, ...c } = scored[0]; return { ...c, query: q, others: scored.slice(1, 4).map((s) => s.page) }; }
  }
  return null;
}

async function find(dish) {
  if (PASS === 'cat') return fromCategory(dish);
  if (PASS === 'wikidata') return fromWikidata(dish);
  if (PASS === 'openverse') return fromOpenverse(dish);
  if (PASS === 'wiki') return fromWikipedia(dish);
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
const tried = PASS ? (meta[`__${PASS}`] ??= {}) : meta;
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
// RETRY=1 searches again dishes this pass found nothing for before (after a matching fix).
const todo = dishes.filter((d) => (!ONLY || ONLY.has(d.id)) && !fs.existsSync(path.join(ROOT, 'assets/photos', `${d.id}.webp`)) && (process.env.RETRY ? tried[d.id] !== true : !(d.id in tried)));
const limit = Number(process.env.LIMIT || todo.length);
let found = 0, n = 0;
for (const d of todo.slice(0, limit)) {
  if (ovStopped) break;
  n++;
  try {
    let c = await find(d);
    if (c && (rejects[d.id] ?? []).includes(c.title)) c = null;
    if (!c) { if (!ovStopped) tried[d.id] = null; continue; }
    const r = await fetch(c.thumb, { headers: { 'User-Agent': UA } });
    if (!r.ok) { tried[d.id] = null; continue; }
    if (!/^image\//.test(r.headers.get('content-type') ?? '')) { tried[d.id] = null; continue; }
    const buf = Buffer.from(await r.arrayBuffer());
    await sharp(buf).resize({ width: WIDTH, withoutEnlargement: true }).webp({ quality: 62 }).toFile(path.join(OUT, `${d.id}.webp`));
    if (PASS) tried[d.id] = true;
    meta[d.id] = { name: d.name, ...c, pass: PASS || 'commons' };
    found++;
    await sleep(250);
  } catch (e) {
    console.log(`${d.id}: ${e.message}`);
  }
  if (n % 100 === 0) { fs.writeFileSync(META, JSON.stringify(meta, null, 1)); console.log(`${n}/${Math.min(limit, todo.length)} searched, ${found} candidates`); }
}
fs.writeFileSync(META, JSON.stringify(meta, null, 1));
console.log(`Done: ${n} searched, ${found} candidates`);
