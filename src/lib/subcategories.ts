// Subcategories for Browse, worked out from a dish's name, cuisine, protein and meal types so they also
// cover imported recipes. Meals get a dish type and a protein; desserts a flavour; snacks a style.
import type { Dish } from './library';
import { proteinGroup } from './library';

type Rule = [string, RegExp];

const MEAL_TYPES: Rule[] = [
  ['Pasta & noodles', /pasta|spaghetti|linguine|penne|lasagn|\bmac\b|macaroni|noodle|ramen|\bpho\b|lo mein|pad thai|udon|soba|gnocchi|ravioli|tortellini|orzo|ziti|carbonara|alfredo|bolognese|fettuccine|rigatoni|pappardelle|tagliatelle|bucatini|japchae|chow mein|pancit|laksa|vermicelli|pad see ew|kee mao|cacio|aglio|tantanmen|zha jiang|dan dan|stroganoff|tteokbokki|zoodle/i],
  ['Soups & stews', /soup|stew|chili\b|chowder|bisque|\bpho\b|ramen|gumbo|pozole|congee|goulash|bourguignon|tom kha|tom yum|laksa|minestrone|lohikeitto|caldo|ragout|cassoulet|jjigae|sancocho|borscht|arroz caldo|tortilla soup|étouffée|etouffee|chilli/i],
  ['Curries', /curry|tikka|masala|korma|vindaloo|rogan josh|\bdal\b|dahl|butter chicken|saag|madras|jalfrezi|panang|massaman|keema|makhani|rendang|adobo|mole\b/i],
  ['Tacos & wraps', /taco|burrito|wrap|quesadilla|enchilada|fajita|tostada|gyro|pita|tortilla(?! soup)|chimichanga|flauta|lettuce cups|arepa|pupusa/i],
  ['Bowls', /bowl|poke|bibimbap|donburi|buddha/i],
  ['Burgers & sandwiches', /burger|sandwich|\bsubs?\b|slider|melt|po'? ?boy|banh mi|\bblt\b|club\b|panini|grilled cheese|sloppy|hoagie|reuben|cuban|muffuletta|hot dog|cheesesteak|toastie|croque|musubi|sando/i],
  ['Salads', /salad/i],
  ['Stir-fries', /stir-fr|stir fr|fried rice|kung pao|general tso|orange chicken|sweet and sour|teriyaki|mongolian|cashew chicken|beef and broccoli|bulgogi|pad kra|chop suey|lo mein|honey garlic|sesame chicken|black pepper beef/i],
  ['Pizza & flatbreads', /pizza|flatbread|calzone|lahmacun|stromboli|naan\b|focaccia/i],
  ['Casseroles & bakes', /casserole|\bbake\b|baked ziti|lasagn|pot pie|shepherd|gratin|strata|moussaka|\bpies?\b|cottage pie|tourti|hotdish|parmigiana|cannelloni|manicotti|stuffed shells|enchilada/i],
  ['Sheet pan & roasts', /sheet[- ]pan|\broast|tray bake|traybake|porchetta|prime rib|kleftiko/i],
  ['Grill & skewers', /grill|skewer|kebab|kabob|souvlaki|satay|\bbbq\b|barbecue|yakitori|tawook|asada|kafta|galbi|jerk|churrasco|picanha/i],
  ['Skillets & one-pan', /skillet|one[- ]pan|one[- ]pot|sheet[- ]pan|tagine|hash\b/i],
  ['Dumplings & handhelds', /dumpling|wonton|gyoza|\bbao\b|potsticker|pierogi|empanada|samosa|spring roll|egg roll|donair|pakora/i],
  ['Meatballs & meatloaf', /meatball|meatloaf|kofta|kofte|frikadel/i],
  ['Stuffed & loaded', /stuffed|loaded|potato bar|baked potato/i],
  ['Rice & risotto', /risotto|paella|jambalaya|biryani|pilaf|\brice\b|arroz|congee|jollof/i],
  ['Slow cooker', /slow[- ]cooker|instant pot|crock ?pot|pressure/i],
  ['Breakfast & brunch', /pancake|waffle|omelet|omelette|frittata|\beggs?\b|benedict|\bhash\b|breakfast|french toast|shakshuka|huevos|quiche|crepe|crêpe|chilaquiles|\boats?\b|oatmeal|granola|porridge|bagel|brunch/i],
];

const DESSERT_FLAVOURS: Rule[] = [
  ['Chocolate', /chocolate|cocoa|brownie|fudge|mocha|oreo|black forest|devil|s'more|smore|nutella|truffle|ganache/i],
  ['Fruity', /apple|berr|lemon|lime|peach|cherry|banana|strawberr|blueberr|raspberr|mango|pineapple|orange|rhubarb|plum|coconut|\bdate|mincemeat|raisin|pear|fig|grape|citrus|key lime|cranberr|passion|kiwi|apricot|fruit|nectarine|watermelon/i],
  ['Caramel & maple', /caramel|toffee|butterscotch|dulce|maple|praline|sticky|butter tart|brown butter/i],
  ['Nutty', /peanut|pecan|almond|walnut|hazelnut|pistachio|\bnut|macadamia|cashew|baklava|praline|marzipan/i],
  ['Creamy', /cheesecake|cream|custard|pudding|mousse|tiramisu|panna|flan|crème|creme|trifle|parfait|éclair|eclair|cannoli|tres leches|pots? de/i],
  ['Spiced', /pumpkin|gingerbread|ginger|cinnamon|spice|chai|carrot cake|snickerdoodle|nutmeg|cardamom|molasses/i],
  ['No-bake', /no-bake|no bake|ice cream|popsicle|ice pop|sorbet|gelato|frozen|icebox|semifreddo|granita|bark\b|truffle|fudge|mousse|panna/i],
  ['Classic & vanilla', /vanilla|sugar cookie|shortbread|pound cake|angel food|butter cake|sponge|madeleine|meringue|pavlova|doughnut|donut|cookie|cupcake|blondie/i],
];

const SNACK_STYLES: Rule[] = [
  ['Cheesy', /chees|queso|nacho|parmesan|cheddar|mozzarella|brie|feta|halloumi|ricotta|pimento|fondue/i],
  ['Spicy', /spicy|buffalo|jalape|chili|chile|sriracha|cajun|\bhot\b|harissa|chipotle|gochujang|nashville|firecracker/i],
  ['Sweet', /sweet|honey|chocolate|cinnamon|caramel|fruit|berr|apple|banana|maple|date|kettle corn|granola|energy|trail mix|cookie|muffin|yogurt|smoothie|s'more/i],
  ['Protein-packed', /egg|chicken|tuna|hummus|edamame|turkey|jerky|bean|chickpea|meatball|shrimp|salmon|sausage|beef|ham|prosciutto|protein|cottage|lentil/i],
  ['Veggie', /veg|cucumber|carrot|zucchini|kale|cauliflower|broccoli|spinach|avocado|salsa|guac|pepper|tomato|mushroom|beet|sweet potato|crudit|pickle|olive|caprese|bruschetta/i],
];

const pick = (rules: Rule[], text: string) => rules.filter(([, re]) => re.test(text)).map(([name]) => name);

/** The protein chip a meal belongs to. */
export function proteinChip(d: Dish): string {
  if (!d.protein || d.protein === 'None') return 'Vegetarian';
  const g = proteinGroup(d.protein);
  return g === 'Plant & eggs' ? 'Vegetarian' : g;
}

const cache = new Map<string, string[]>();

/** A dish's subcategories, in the order the chips show them. */
export function subcategories(d: Dish): string[] {
  const hit = cache.get(d.id);
  if (hit) return hit;
  const text = `${d.name} ${d.cuisine}`.replace(/&/g, 'and');
  let subs: string[];
  if (d.kind === 'meal') {
    // Breakfast comes from the meal type, not the name, so egg fried rice and egg curry stay out of it.
    subs = pick(MEAL_TYPES, d.name.replace(/&/g, 'and')).filter((x) => x !== 'Breakfast & brunch');
    if (d.mealTypes.includes('Breakfast')) subs.unshift('Breakfast & brunch');
    if (!subs.length) subs = ['Plated mains'];
  } else if (d.kind === 'dessert') {
    subs = pick(DESSERT_FLAVOURS, text);
    if (!subs.length) subs = ['Classic & vanilla'];
  } else if (d.kind === 'snack') {
    subs = pick(SNACK_STYLES, text);
    if (!subs.length) subs = ['Savoury'];
  } else subs = [];
  cache.set(d.id, subs);
  return subs;
}

/** Chip order for a kind (only names that have at least one dish are shown). */
export const SUB_ORDER: Record<string, string[]> = {
  meal: [...MEAL_TYPES.map(([n]) => n), 'Plated mains'],
  dessert: DESSERT_FLAVOURS.map(([n]) => n),
  snack: [...SNACK_STYLES.map(([n]) => n), 'Savoury'],
};
export const PROTEIN_CHIPS = ['Chicken & turkey', 'Beef', 'Pork', 'Fish & seafood', 'Lamb', 'Vegetarian'];
