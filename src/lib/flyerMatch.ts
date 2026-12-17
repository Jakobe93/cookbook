// Pure matching helpers for flyers.ts: no React Native imports, so they can be tested in Node.

export type Deal = {
  store: string;
  product: string;
  price: number;
  /** As the flyer prints it: "$3.99 /lb", "2 for $5". */
  priceText: string;
  kind: 'flyer' | 'online';
  was?: number;
  until?: string; // ISO date the flyer ends
};

const FSA = /^[ABCEGHJ-NPRSTVXY]\d[A-Z]/i;

/** "p7c 4v5" -> "P7C". Null if it isn't a Canadian postal code. */
export function postalArea(code: string): string | null {
  const t = code.replace(/\s+/g, '').toUpperCase();
  if (!FSA.test(t)) return null;
  if (t.length !== 3 && !/^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(t)) return null;
  return t.slice(0, 3);
}

// Words that describe prep or size, not the product on the shelf.
const DROP = new Set(
  'fresh large small medium ripe firm chopped minced diced sliced grated shredded crumbled cubed halved peeled cooked cold warm hot softened melted room temperature optional to taste for serving divided packed thinly finely roughly extra-virgin boneless skinless lean whole'.split(' '),
);

// Canadian flyers use different names for some things.
const SYNONYMS: Record<string, string> = {
  'heavy cream': 'whipping cream',
  'double cream': 'whipping cream',
  'green bell pepper': 'green pepper',
  'red bell pepper': 'red pepper',
  'yellow bell pepper': 'yellow pepper',
  'bell pepper': 'sweet pepper',
  'bell peppers': 'sweet peppers',
  scallions: 'green onions',
  'confectioners sugar': 'icing sugar',
  'powdered sugar': 'icing sugar',
  'all-purpose flour': 'flour',
  'long-grain rice': 'long grain rice',
};
const SPICES = /^(cinnamon|nutmeg|cumin|cardamom|ginger|cloves?|coriander|turmeric|allspice|paprika|mustard|black pepper|white pepper)$/;
const HERBS = /^(oregano|basil|thyme|rosemary|dill|parsley|sage|mint|tarragon|chives)$/;

/** "Chicken thighs, boneless" -> "chicken thighs"; "Black beans (540 ml can)" -> "black beans";
 *  "Sugar or honey" -> "sugar"; "Heavy cream" -> "whipping cream". */
export function searchTerm(ingredientName: string) {
  const base = ingredientName.split(/,|\(|\s+or\s+/i)[0].toLowerCase().replace(/[^a-z\s'-]/g, ' ');
  let words = base.split(/\s+/).filter((w) => w && !DROP.has(w));
  if (words[0] === 'ground' && SPICES.test(words.slice(1).join(' '))) words = words.slice(1);
  if (words[0] === 'dried' && HERBS.test(words.slice(1).join(' '))) words = words.slice(1);
  const term = words.join(' ').trim() || base.trim();
  return SYNONYMS[term] ?? term;
}

const stem = (w: string) =>
  w.replace(/ies$/, 'y').replace(/(oes|ches|shes|sses|xes)$/, (m) => m.slice(0, -2)).replace(/([^s])s$/, '$1');
const tokens = (s: string) => s.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((w) => w.length > 1).map(stem);

// Things that share a word with food but aren't groceries.
const NOT_FOOD = /\b(dog|cat|pet|kibble|litter|plant|seeds?|garden|planter|candle|shampoo|soap|lotion|toy|kit|scent|fragrance|freshener|tray|plates?|cups?|bowls?|containers?|utensils?)\b/i;

// Words that turn the thing you asked for into a different product ("garlic" -> "garlic salt",
// "milk" -> "chocolate milk"). A product is skipped if it has one of these that the search term doesn't.
const CHANGES_PRODUCT = new Set(
  ('salt powder sauce chips crisps snack snacks cookie cookies cracker crackers bread fingers soup juice drink milkshake ' +
    'chocolate flavoured flavored coconut almond oat soy dressing seasoning paste candy gum bar bars cereal cake pie pizza ' +
    'sandwich wrap dip spread oil vinegar extract syrup jam jelly yogurt ice cream frozen dessert pudding shake smoothie ' +
    'mix pasta noodles burger burgers nuggets strips patties sausage sausages broth stock bouillon pickled evaporated condensed ' +
    'bun buns roll rolls loaf bagel muffin apart aerosol chili')
    .split(' ')
    .map((w) => w.replace(/ies$/, 'y').replace(/(oes|ches|shes|sses|xes)$/, (m) => m.slice(0, -2)).replace(/([^s])s$/, '$1')),
);

function changesProduct(name: string, want: string[]) {
  const wanted = new Set(want);
  return tokens(name).some((w) => CHANGES_PRODUCT.has(w) && !wanted.has(w));
}

function hasAll(name: string, want: string[]) {
  const have = new Set(tokens(name));
  return want.every((w) => have.has(w));
}

export type RawFlyer = {
  name?: string; current_price?: number | null; original_price?: number | null; pre_price_text?: string | null;
  post_price_text?: string | null; sale_story?: string | null; merchant_name?: string; valid_to?: string; _L2?: string;
};
export type RawOnline = { name?: string; current_price?: number | null; original_price?: number | null; merchant?: string };

const money = (n: number) => `$${n % 1 ? n.toFixed(2) : n.toFixed(0)}`;

// Flyers near a postal code include restaurants, pharmacies, dollar and pet stores. ReadyMade sticks to groceries.
export const NOT_GROCER = /pizza|subway|harvey'?s|mcdonald|tim horton|a&w|wendy|kfc|burger|starbucks|swiss chalet|boston pizza|dairy queen|popeyes|shoppers drug|rexall|pharmaprix|jean coutu|london drugs|guardian|uniprix|familiprix|dollarama|dollar tree|pet valu|petsmart|global pet|canadian tire|home depot|lowe'?s|rona|staples|best buy|the brick|leon'?s|sport chek|winners|marshalls|michaels/i;

export function toDeals(term: string, flyer: RawFlyer[], online: RawOnline[]): Deal[] {
  const want = tokens(term);
  if (!want.length) return [];
  const deals: Deal[] = [];
  for (const f of flyer) {
    if (!f.name || !f.merchant_name || typeof f.current_price !== 'number' || NOT_GROCER.test(f.merchant_name)) continue;
    if (f._L2 && !/food|beverage/i.test(f._L2)) continue;
    if (NOT_FOOD.test(f.name) || !hasAll(f.name, want) || changesProduct(f.name, want)) continue;
    const pre = f.pre_price_text && !/^sale$/i.test(f.pre_price_text) ? `${f.pre_price_text} ` : '';
    const post = f.post_price_text && f.post_price_text.length < 24 ? ` ${f.post_price_text}` : '';
    deals.push({
      store: f.merchant_name,
      product: f.name,
      price: f.current_price,
      priceText: `${pre}${money(f.current_price)}${post}`.trim(),
      kind: 'flyer',
      was: f.original_price ?? undefined,
      until: f.valid_to,
    });
  }
  // One everyday price from Walmart.ca: the closest-named product that has every word.
  const walmart = online
    .filter((o) => o.merchant === 'Walmart' && o.name && typeof o.current_price === 'number' && !NOT_FOOD.test(o.name) && hasAll(o.name, want) && !changesProduct(o.name, want))
    .sort((a, b) => a.name!.length - b.name!.length)[0];
  if (walmart) {
    deals.push({ store: 'Walmart.ca', product: walmart.name!, price: walmart.current_price!, priceText: money(walmart.current_price!), kind: 'online' });
  }
  // Same flyer item can be listed twice; keep one per store and product.
  const seen = new Set<string>();
  return deals
    .filter((d) => {
      const k = `${d.store}|${d.product}|${d.price}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => (a.kind === b.kind ? a.price - b.price : a.kind === 'flyer' ? -1 : 1));
}

