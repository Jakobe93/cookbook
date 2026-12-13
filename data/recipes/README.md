# Recipes

Every dish in the library has a recipe here, written in our own words. The file format is at the
top of `scripts/build-recipes.mjs`. After editing, run `npm run recipes`; it checks every file and
lists what is missing (`npm run recipes -- todo 30` shows the next 30).

House style:

- Meals serve 4 unless the dish is naturally a different size (a sheet pan of bars serves 16,
  a smoothie serves 2). Snacks and desserts say what one batch makes.
- Metric weights for meat, cheese and most vegetables (`g`), `ml` for liquids, `tsp`/`tbsp`/`cup`
  for spices, baking and small amounts, counts for things bought whole (Eggs | 3, Onion | 1).
- Salt, pepper, cooking oil and water are `S` (staple): pre-ticked as "in your kitchen" and kept
  off the shopping list. Everything else gets its real aisle.
- Respect the dish's diet tags: Gluten-Free uses tamari, GF pasta or corn tortillas; Vegan has no
  dairy, eggs or honey; Dairy-free has no butter, milk or cheese.
- 3 to 6 steps. A short title, one or two plain sentences, and a timer on anything that cooks,
  bakes, rests or chills. The timers should roughly add up to the dish's listed time.
- Say what done looks like ("until golden", "until a toothpick comes out clean") rather than only
  a time.
