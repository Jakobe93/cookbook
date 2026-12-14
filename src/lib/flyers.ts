// Real grocery prices near the user, from Flipp's flyer search (the data behind the
// Flipp and reebee apps). Unofficial and free, no key. Two kinds of price come back:
//   flyer  - this week's sale price at a store near the postal code
//   online - Walmart.ca's everyday price, for things that aren't on sale
// We only send the postal code area (first three characters) and an ingredient name.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { toDeals, type Deal, type RawFlyer, type RawOnline } from './flyerMatch';

export { postalArea, searchTerm, type Deal } from './flyerMatch';

const ENDPOINT = 'https://backflipp.wishabi.com/flipp/items/search';
const CACHE_KEY = 'mise.flyers.v2';
const FRESH_MS = 12 * 60 * 60 * 1000;

type Cache = Record<string, { at: number; deals: Deal[] }>;
let memory: Cache | null = null;
async function loadCache(): Promise<Cache> {
  if (memory) return memory;
  try {
    memory = JSON.parse((await AsyncStorage.getItem(CACHE_KEY)) ?? '{}') as Cache;
  } catch {
    memory = {};
  }
  return memory!;
}
async function saveCache(c: Cache) {
  const now = Date.now();
  for (const k of Object.keys(c)) if (now - c[k].at > FRESH_MS * 4) delete c[k];
  await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(c)).catch(() => {});
}

async function lookup(area: string, term: string): Promise<Deal[]> {
  // The endpoint wants a full postal code; any code in the area gives that area's flyers.
  const url = `${ENDPOINT}?locale=en-ca&postal_code=${area}1A1&q=${encodeURIComponent(term)}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json()) as { items?: RawFlyer[]; ecom_items?: RawOnline[] };
    return toDeals(term, body.items ?? [], body.ecom_items ?? []);
  } finally {
    clearTimeout(timer);
  }
}

export type PriceResult = { term: string; deals: Deal[]; failed?: boolean };

/** Looks up every term near the area, a few at a time, using a 12-hour cache. */
export async function findPrices(
  area: string,
  terms: string[],
  onProgress?: (done: number, total: number) => void,
): Promise<Record<string, PriceResult>> {
  const cache = await loadCache();
  const unique = [...new Set(terms.filter(Boolean))];
  const out: Record<string, PriceResult> = {};
  let done = 0;
  let queue = 0;
  const work = async () => {
    while (queue < unique.length) {
      const term = unique[queue++];
      const key = `${area}|${term}`;
      const hit = cache[key];
      if (hit && Date.now() - hit.at < FRESH_MS) {
        out[term] = { term, deals: hit.deals };
      } else {
        try {
          const deals = await lookup(area, term);
          cache[key] = { at: Date.now(), deals };
          out[term] = { term, deals };
        } catch {
          out[term] = { term, deals: hit?.deals ?? [], failed: !hit };
        }
      }
      onProgress?.(++done, unique.length);
    }
  };
  await Promise.all([work(), work(), work()]);
  await saveCache(cache);
  return out;
}

export function untilLabel(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `until ${d.toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' })}`;
}
