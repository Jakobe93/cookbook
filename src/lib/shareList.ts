// The grocery list as plain text, for texting or emailing to whoever is doing the shopping.
import type { ListItem } from './store';

export const AISLES = ['Produce', 'Bakery', 'Meat', 'Dairy', 'Frozen', 'Pantry', 'Other'];

/** Items still to buy, grouped by aisle in store-walk order. Null if there's nothing to buy. */
export function listText(list: ListItem[]) {
  const left = list.filter((i) => !i.done);
  if (!left.length) return null;
  const known = new Set(AISLES);
  const parts = AISLES.map((a) => {
    const items = left.filter((i) => (known.has(i.aisle ?? 'Other') ? (i.aisle ?? 'Other') : 'Other') === a);
    if (!items.length) return '';
    return `${a.toUpperCase()}\n${items.map((i) => `☐ ${i.text}${i.deal ? ` (deal: ${i.deal})` : ''}`).join('\n')}`;
  }).filter(Boolean);
  return `Grocery list (${left.length} ${left.length === 1 ? 'item' : 'items'})\n\n${parts.join('\n\n')}\n\nFrom ReadyMade`;
}
