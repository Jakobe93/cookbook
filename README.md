# Mise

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
npm run icons     # re-render the icons from assets/brand/mark.svg (needs Playwright)
npm run android   # local build to a connected phone (needs Android Studio)
```

| Where | What |
|---|---|
| `data/seed/*.csv` | The dish library (exported from the Meal-Kit Recipe Library sheet) |
| `src/lib/recipes.ts` | Full recipes (ingredients and steps); only a sample so far |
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
