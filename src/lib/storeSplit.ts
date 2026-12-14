// Which store to shop at, or which two: totals for the list using this week's flyer prices,
// with Walmart.ca's everyday price standing in for anything a store doesn't have on sale.
// Pure, so it can be tested in Node.
import type { Deal } from './flyerMatch';

export type StoreTotal = { stores: string[]; total: number; onSale: number };
export type Split = { one: StoreTotal | null; two: StoreTotal | null; everyday: number; priced: number; items: number };

/** items: each list item's deals (already filtered to the stores the user shops at). */
export function storeSplit(items: Deal[][]): Split {
  // Cheapest flyer price per store per item, and the everyday fallback.
  const rows = items.map((deals) => {
    const at = new Map<string, number>();
    for (const d of deals) if (d.kind === 'flyer') at.set(d.store, Math.min(at.get(d.store) ?? Infinity, d.price));
    const online = deals.filter((d) => d.kind === 'online').map((d) => d.price);
    const fallback = online.length ? Math.min(...online) : at.size ? Math.max(...at.values()) : null;
    return { at, fallback };
  });
  const priced = rows.filter((r) => r.fallback !== null);
  const stores = [...new Set(priced.flatMap((r) => [...r.at.keys()]))];
  const everyday = priced.reduce((t, r) => t + r.fallback!, 0);
  const totalFor = (pick: string[]): StoreTotal => {
    let total = 0;
    let onSale = 0;
    for (const r of priced) {
      const sale = Math.min(...pick.map((s) => r.at.get(s) ?? Infinity));
      if (sale < Infinity && sale <= r.fallback!) {
        total += sale;
        onSale++;
      } else total += r.fallback!;
    }
    return { stores: pick, total: Math.round(total * 100) / 100, onSale };
  };
  const ones = stores.map((s) => totalFor([s])).sort((a, b) => a.total - b.total || b.onSale - a.onSale);
  const pairs: StoreTotal[] = [];
  for (let i = 0; i < stores.length; i++) for (let j = i + 1; j < stores.length; j++) pairs.push(totalFor([stores[i], stores[j]]));
  pairs.sort((a, b) => a.total - b.total || b.onSale - a.onSale);
  const one = ones[0] ?? null;
  // A second stop is only worth suggesting if it saves at least $3 and 5%.
  const best2 = pairs[0];
  const two = one && best2 && one.total - best2.total >= Math.max(3, one.total * 0.05) ? best2 : null;
  return { one, two, everyday: Math.round(everyday * 100) / 100, priced: priced.length, items: items.length };
}
