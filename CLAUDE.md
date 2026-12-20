# ReadyMade (cookbook app)

Expo / React Native app. Recipes live in `data/recipes/*.txt`; source notes in `data/checks/`.
After changing recipe data run `npm run -s data && npm run -s recipes`, then
`node scripts/safety-check.mjs` and `node scripts/ratio-check.mjs --all`, and commit `data/` and
`src/data/` together (CI fails if `src/data` is out of date).

## Recipe rule: one-to-one with the source (Jakobe, 2026-12-19)

Every recipe is the original published recipe, 1-to-1: same ingredients, amounts, method and doneness.
It is credited to that source in `data/checks/`, and a second published recipe of the same dish is used
only to verify it. Never change a recipe to suit a safety or diet preference of ours:

- Alcohol stays as the source has it, with the alcohol-free swap in brackets in the ingredient name,
  e.g. `Dry white wine (or vegetable broth + 1 tsp lemon juice) | 1/4 cup | P`.
- Runny yolks, raw yolks and raw-egg desserts stay as the source makes them; the step ends with
  "For young kids, pregnancy or older adults, cook until the yolk is firm." or
  "This uses raw eggs; for young kids, pregnancy or older adults, use pasteurized eggs."
- Raw fish stays raw as the dish is made, using sushi-grade fish frozen first (Health Canada guidance).
- Safety information is added (meat and fish temperatures, storage times), never by changing how the
  source cooks the dish.
- The Drinks list is non-alcoholic by design (mocktails, sodas, smoothies).
- Dish names stay generic; brand names appear only as "(like X)" hints on ingredients.

## Canada-wide ingredients

`data/availability.tsv` rates every ingredient name: 1 any Canadian supermarket (small towns included),
2 bigger stores / Bulk Barn / Costco / an ethnic grocer (where-to-find hint), 3 specialty or import only
(swap required). The app shows the hint under the ingredient; the recipe itself stays as published.
Rate any new ingredient name when recipes are added (the build lists names with no rating).

## Supabase (project "Ready Made App")

- The app holds only the project URL and the publishable key (`src/lib/supabase.ts`); both are meant
  to be public. The secret key lives only in the `SUPABASE_SECRET_KEY` GitHub secret. Never ask Jakobe
  to paste the secret key, the service_role key or the database password into a chat or a file.
- Database changes are SQL files in `supabase/`, numbered in order. Jakobe runs them in the SQL Editor.
  Every table has row level security on.
- Accounts: email + password. `profiles.premium` is set only by Jakobe (SQL Editor or Table Editor);
  the app can read its own row and change nothing.
- Photos: `.github/workflows/upload-photos.yml` uploads `assets/photos` to the public `photos` bucket
  and writes `data/photos-remote.json`. `src/data/photos.ts` loads a photo from Supabase only when the
  hosted copy matches the file's hash; any other photo stays bundled in the app.
