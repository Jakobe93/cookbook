# ReadyMade

*Made by you. Ready when you are.*

A cookbook and grocery app: 1,000 meals plus snacks, desserts, sides and drinks, a grocery list
that sorts itself by aisle, and price comparison across Thunder Bay stores.

Built with Expo (React Native). It ships as its own Android app (an APK), not through Expo Go.

## Getting the app on your phone

Every push to `main` builds a new APK in GitHub Actions (about 15–25 minutes).

1. **First install:** open the latest run under **Actions → Android APK** and download the APK
   from *Artifacts*, or grab it from this repo's **Releases**. Open it on the phone and allow
   "install unknown apps" for your browser or Files app when Android asks.
2. **After that:** Settings → Updates → *Check for updates* in the app. It downloads the newest
   build and Android installs it over the old one, keeping your saved recipes and list.

### How updates find new builds

The app reads this repo's latest release, which works because the repo is public and needs no
token in the app. If the repo is ever made private:

1. Create a public repo `cookbook-releases` with a README (it needs one commit).
2. Make a fine-grained token with access to only that repo, *Contents: Read and write*, and save
   it here as the Actions secret `RELEASES_TOKEN`. CI then copies each APK there.
3. Change `extra.updatesRepo` in `app.json` to `Jakobe93/cookbook-releases`.

## Working on it

```sh
npm install
npm run typecheck
npm run data      # rebuild src/data/library.json from data/seed/*.csv
npm run recipes   # rebuild src/data/recipes.json, nutrition.json and prep.json (and check them)
npm run icons     # re-render the icons from assets/brand/mark.svg (needs Playwright)
npm run android   # local build to a connected phone (needs Android Studio)
```

| Where | What |
|---|---|
| `data/seed/*.csv` | The dish library (exported from the Meal-Kit Recipe Library sheet) |
| `data/recipes/*.txt` | Every recipe: ingredients and steps (format at the top of `scripts/build-recipes.mjs`) |
| `data/sections.txt` | Ingredient sections ("Sauce", "Dough") for recipes with parts |
| `data/descriptions/*.txt` | The one- or two-sentence description of each dish |
| `data/prep/*.txt` | Prep tags for every dish: how long it keeps, freezing, make-ahead jobs, timed windows, thawing (format in `scripts/build-recipes.mjs`) |
| `data/nutrition-rules.txt`, `data/cnf/` | Ingredient → Canadian Nutrient File food, for per-serving nutrition estimates |
| `src/lib/recipes.ts` | Loads the built recipes |
| `src/lib/store.tsx` | Everything the app saves on the phone |
| `src/lib/updates.ts` | The update check |
| `src/app/` | Screens (expo-router: one file per route) |

## Security

Today the app has no server and no accounts: preferences, saved recipes and the grocery list
stay on the phone (AsyncStorage). Prices are samples.

Rules, adapted from the nxt-md guides, for everything we add:

- **No secrets in the app or in git.** Anything shipped in the APK can be read by anyone who
  has it. API keys (TheMealDB, a price source) live on the server. A key that ever lands in
  git is rotated, not just deleted.
- **The server decides.** When accounts arrive, the phone asks and the server checks: who you
  are, what you may read or change (per-user row-level access), prices, totals.
- **Imported web content is untrusted.** The "paste a recipe link" importer runs on the
  server, fetches only public `http(s)` addresses (no internal or private addresses, size and
  time limits), and its text is shown as plain text, never as HTML or code.
- **Accounts:** limited login attempts, passwords hashed by the auth provider, and a delete
  my account button that really deletes. Only collect the diet and allergy data the features
  need.
- **Updates:** the app only downloads APKs from
  the releases of the repo in `app.json` (`extra.updatesRepo`).
- **Signing:** CI currently signs with Expo's shared debug key so builds install over each
  other while testing. Switch to a private upload key (kept in Actions secrets) before giving
  the app to anyone else; Android will need one uninstall when that happens.

## Prices and the weekly plan

- **Prices** come from Flipp's flyer search (the data behind the Flipp and reebee apps): this week's sale
  prices at stores near the postal code set in Settings, anywhere in Canada, plus Walmart.ca's everyday price.
  It's unofficial and needs no key; only the postal code area (e.g. `P7C`) and ingredient names are sent.
  Matching lives in `src/lib/flyerMatch.ts` (pure, testable in Node); fetching and the 12-hour cache in `src/lib/flyers.ts`.
- **Weekly plan** (`src/lib/plan.ts`, Plan tab): the week starts on the grocery day. Filling it avoids the same protein
  two nights running, spreads cuisines, and reuses fresh ingredients. "Add week to list" merges every recipe into one
  list scaled to the household; re-adding replaces the week's items instead of doubling them.
- **Reminders** (`src/lib/reminders.ts`): optional weekly notifications, scheduled on the phone.
- **Sales and budget** (`src/lib/sales.ts`): before planning, ReadyMade checks ~40 common ingredients in flyers near the postal
  code; dishes using them score higher (each deal counts for two meals at most), and a weekly budget steers toward cheaper
  dishes. Each pick can carry a reason ("Chicken thighs on sale at No Frills"). Settings → Weekly plan.
- **Store split** (`src/lib/storeSplit.ts`): the prices screen totals the list for the best single store and, when it saves at
  least $3 and 5%, the best pair. Items not on sale count at Walmart.ca's everyday price.
- **Leftovers**: ticked-off fresh items from an earlier week are offered on the Plan tab; the ones you tap get used first, once each.
- **Taste** (`tasteOf` in `src/lib/plan.ts`): "Loved it" dishes come up more, "Not for us" dishes never do, and
  anything marked cooked in the last two weeks takes a back seat.
- **Pantry** (`src/lib/pantry.ts`): ingredients always at home are left off weekly lists and pre-ticked on recipes;
  "What can I make?" ranks recipes by how few ingredients are missing.

## Cooking and sharing

- **Cook mode** (`src/app/cook/[id].tsx`): one step at a time, screen kept awake, step timers that ring through a
  local notification (`src/lib/timers.ts`) even with the phone locked. Exact timing on Android 12+ needs "Alarms and
  reminders", which cook mode offers to turn on.
- **Safety sweep** (`node scripts/safety-check.mjs`, after the recipe build): flags raw meat, poultry, fish or
  shellfish with no way to tell it's done, whole birds under 82°C, ground meat with no "no pink", steak doneness
  written as words instead of a token, and marinades with no fridge time. It should report 0 issues.
- **Subcategories** (`src/lib/subcategories.ts`): Browse chips worked out from each dish's name and meal type, so
  imported recipes get them too. Meals get a dish type (pasta, curries, bowls…) and a protein; desserts a flavour;
  snacks a style.
- **Doneness** (`src/lib/doneness.ts`, on the recipe page and in Settings): Health Canada's safe internal temperatures
  (the default) or chef doneness, plus a level for beef and lamb. Recipe steps write `{red}`, `{red:N}`, `{redfinal}`,
  `{pork}`, `{duck}`, `{venison}` or `{fish}` (salmon and trout) where the temperature goes. In chef mode, a step whose
  temperature is below Health Canada's gets a one-line note with their number. Poultry, ground meat and other fish
  stay fixed at the safe temperature.
- **Share to ReadyMade**: Chrome's or YouTube's Share → ReadyMade opens the importer with the link (expo-share-intent, Android only).
- **Import** (`src/lib/importParse.ts`): recipe pages (JSON-LD), YouTube (the recipe link in the description, else the
  description itself), TikTok (the caption, via oEmbed), and pasted text (`parseRecipeText`).
- **Backup** (`src/lib/backup.ts`, Settings → Your data): everything as one JSON file the user saves wherever they like;
  restoring replaces what's on the phone. Use it before the signing-key switch, which needs a reinstall.
- **Grocery list** shares as plain text grouped by aisle (`src/lib/shareList.ts`).

## Getting ahead

`src/lib/prep.ts` (pure, testable in Node) turns the week's plan and the routine in Settings → Your week into timed jobs;
`src/app/prep.tsx` is the Get ahead screen and `schedulePrep` in `src/lib/reminders.ts` the notifications.

- **Thawing** follows Health Canada's "Safely defrosting foods": in the fridge, about 24 hours for most meat and 24 hours
  per 2.5 kg for poultry, started at a moment you're home (before work, when you get home, or the evening check), with spare
  time so it's done before cooking. In "Bought fresh" mode, meat that won't keep until its night is frozen on grocery day
  and thawed from there. An "Is it thawed?" check comes three hours before cooking, with the cold-water method as the backup.
- **Prep Day**: make-ahead jobs that would start on grocery day are grouped an hour after shopping.
- **Tonight, for tomorrow**: other make-ahead jobs and marinades land the evening before.
- **Ready at**: each recipe counts back from your dinner time ("Start the rice at 5:33").
- **Cook once, eat twice**: dishes that keep three days or more can come back two nights later (Settings).
- **Freezer stash**: "Double it" on a plan cooks twice as much and freezes half; busy nights use the stash first,
  else a dish ready in 25 minutes or less.

## Brand names and search aliases

Dish names stay generic ("Homemade Chocolate Sandwich Cookies"). Ingredients name the generic product
first, then the brand most shoppers know as a hint: `Chili-lime seasoning (like Tajín)`. Every brand in a
`(like …)` hint, plus the lines in `data/aka.txt` (`id | Oreo, Oreos`), goes into `src/data/aka.json`,
which Browse search reads. Search ignores accents, so "tajin" finds Tajín.

