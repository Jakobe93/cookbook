// Upload the dish photos in assets/photos to the public "photos" bucket in Supabase Storage,
// then record which ones are hosted in data/photos-remote.json. The app loads a hosted photo
// from Supabase (saved on the phone after the first view) and still bundles any photo that
// isn't uploaded yet, so a photo is never missing in between.
//
// File names carry a hash of the photo ("<dish>-<hash>.webp"), so a changed photo gets a new
// name and phones never keep showing the old one. Old files are left in the bucket, because
// older app builds still point at them.
//
//   SUPABASE_SECRET_KEY=... node scripts/upload-photos.mjs
//
// The secret key comes only from the SUPABASE_SECRET_KEY GitHub secret. Never print it.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIR = path.join(ROOT, 'assets/photos');
const MANIFEST = path.join(ROOT, 'data/photos-remote.json');
const PROJECT_URL = 'https://lnhqqenalecogxonxfly.supabase.co';
const BUCKET = 'photos';

const KEY = process.env.SUPABASE_SECRET_KEY;
if (!KEY) {
  console.error('SUPABASE_SECRET_KEY is not set.');
  process.exit(1);
}
const sb = createClient(PROJECT_URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });

const { data: buckets, error: listErr } = await sb.storage.listBuckets();
if (listErr) throw new Error(`Couldn't list buckets: ${listErr.message}`);
if (!buckets.some((b) => b.id === BUCKET)) {
  const { error } = await sb.storage.createBucket(BUCKET, { public: true, allowedMimeTypes: ['image/webp'], fileSizeLimit: '1MB' });
  if (error) throw new Error(`Couldn't create the bucket: ${error.message}`);
  console.log(`Created the public "${BUCKET}" bucket`);
}

// Everything already in the bucket.
const have = new Set();
for (let offset = 0; ; offset += 1000) {
  const { data, error } = await sb.storage.from(BUCKET).list('', { limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } });
  if (error) throw new Error(`Couldn't list the bucket: ${error.message}`);
  for (const f of data) have.add(f.name);
  if (data.length < 1000) break;
}

const manifest = {};
const todo = [];
for (const file of fs.readdirSync(DIR).filter((f) => f.endsWith('.webp')).sort()) {
  const id = file.slice(0, -5);
  const buf = fs.readFileSync(path.join(DIR, file));
  const name = `${id}-${crypto.createHash('sha1').update(buf).digest('hex').slice(0, 10)}.webp`;
  if (have.has(name)) manifest[id] = name;
  else todo.push({ id, name, buf });
}
console.log(`${Object.keys(manifest).length} already uploaded, ${todo.length} to upload`);

let failed = 0;
const worker = async () => {
  for (let t = todo.shift(); t; t = todo.shift()) {
    const { error } = await sb.storage.from(BUCKET).upload(t.name, t.buf, { contentType: 'image/webp', cacheControl: '31536000', upsert: false });
    if (error && !/exists/i.test(error.message)) { failed++; console.log(`  ${t.id}: ${error.message}`); continue; }
    manifest[t.id] = t.name;
  }
};
await Promise.all(Array.from({ length: 6 }, worker));

const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)));
fs.writeFileSync(MANIFEST, JSON.stringify(sorted, null, 1) + '\n');
console.log(`Hosted: ${Object.keys(sorted).length} photos${failed ? `, ${failed} failed (still bundled in the app)` : ''}`);
