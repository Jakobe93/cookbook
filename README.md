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

### One-time setup for in-app updates

The app checks a **public** repo for new builds, because this repo is private and the app must
never hold a token.

1. Create a public repo named `cookbook-releases` and tick *Add a README* (it needs one commit).
2. Create a fine-grained token (GitHub → Settings → Developer settings → Fine-grained tokens):
   repository access *only* `cookbook-releases`, permission *Contents: Read and write*.
3. In this repo: Settings → Secrets and variables → Actions → New secret named
   `RELEASES_TOKEN` with that token.

Without the secret, builds still work; they just don't show up in the in-app update check.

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
  `github.com/Jakobe93/cookbook-releases/releases/download/`.
- **Signing:** CI currently signs with Expo's shared debug key so builds install over each
  other while testing. Switch to a private upload key (kept in Actions secrets) before giving
  the app to anyone else; Android will need one uninstall when that happens.
