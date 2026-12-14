import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { defaultPrefs, setCustomDishes, type Dish, type Prefs } from './library';
import { setCustomRecipes, type FullRecipe } from './recipes';
import { defaultRoutine, type Routine } from './prep';
import { defaultDoneness, type Doneness } from './doneness';
import { palettes, type Palette } from './theme';

// Everything the app remembers lives on the phone only (AsyncStorage).
// Network calls: the update check, and flyer price lookups, which send only
// the postal code area (e.g. P7C) and an ingredient name.

/** key/amount/unit are set for items that came from a recipe, so weekly lists can merge them.
 *  week marks items added by "Add week to list", so re-adding replaces them instead of doubling. */
export type ListItem = {
  id: string; text: string; aisle?: string; done: boolean; from?: string;
  key?: string; name?: string; week?: string; deal?: string;
};
export type Slot = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type PlanSettings = {
  /** 0 = Sunday … 6 = Saturday. */
  groceryDay: number;
  slots: Slot[];
  /** Work lunches Monday to Friday only, or every day. */
  lunchDays: 'weekdays' | 'all';
  /** Cook one extra serving at dinner and pack it for the next day's lunch. */
  leftoverLunch: boolean;
  /** Pair each planned dinner with a side dish. */
  dinnerSides: boolean;
  reminder: boolean;
  reminderHour: number;
  /** Weekly grocery budget in dollars; null for none. */
  budget: number | null;
  /** Lean the plan toward this week's flyer sales near the postal code. */
  useSales: boolean;
};
export type PlanDay = {
  date: string; // YYYY-MM-DD
  meals: Partial<Record<Slot, string>>;
  locked: Slot[];
  /** Slots deliberately left empty (eating out, leftovers night). */
  skipped: Slot[];
  /** Side dish served with dinner. */
  side?: string;
  /** Why the planner picked a meal: "Chicken thighs on sale at Metro". */
  why?: Partial<Record<Slot, string>>;
  /** Eaten again from a double batch cooked earlier in the week (cook once, eat twice). */
  again?: Slot[];
  /** From the freezer stash: thawed and reheated, nothing to buy. */
  frozen?: Slot[];
  /** Cook a second batch to freeze. */
  double?: Slot[];
  /** The freezer stash has been counted down for this day's frozen meals. */
  settled?: boolean;
};
/** A recipe the user imported from a link. Works everywhere a built-in dish does. */
export type CustomRecipe = { dish: Dish; recipe: FullRecipe; addedAt: number };
export type WeekPlan = { start: string; days: PlanDay[]; seed: number };
/** A cook-mode countdown. notif is the scheduled notification that rings when it ends. */
export type CookTimer = { id: string; dish: string; label: string; endsAt: number; notif?: string };
export type ThemeChoice = 'system' | 'dark' | 'light';
export type Units = 'metric' | 'imperial';

export type AppState = {
  onboarded: boolean;
  prefs: Prefs;
  theme: ThemeChoice;
  saved: string[];
  list: ListItem[];
  stores: string[];
  units: Units;
  autoUpdateCheck: boolean;
  lastUpdateCheck: number;
  reduceMotion: boolean;
  /** Canadian postal code or its first three characters. Only the first three are sent. */
  postal: string;
  hiddenStores: string[];
  planSettings: PlanSettings;
  /** This week's plan and, once started, next week's. Older weeks are dropped. */
  plans: WeekPlan[];
  custom: CustomRecipe[];
  /** Ingredients always in the kitchen (pantry.ts baseName form). Left off weekly lists. */
  pantry: string[];
  /** 1 = loved it, -1 = not for us. The planner leans on these. */
  ratings: Record<string, 1 | -1>;
  notes: Record<string, string>;
  /** Newest first. */
  cooked: { id: string; at: number }[];
  timers: CookTimer[];
  /** Fresh things left over from last week's shop, to use up first. Gone after `until`. */
  leftovers: { name: string; until: number }[];
  /** Your week: work hours, dinner time, fresh or frozen meat, busy nights. */
  routine: Routine;
  /** Health Canada temperatures or chef doneness, and how the person likes beef and lamb. */
  doneness: Doneness;
  /** Cooked meals in the freezer, ready for busy nights. */
  freezer: { id: string; dish: string; servings: number; at: number }[];
  /** Prep jobs ticked off (prep.ts Job ids). Old ones are dropped with their week. */
  prepDone: string[];
};

export const defaultPlanSettings: PlanSettings = {
  groceryDay: 0, slots: ['lunch', 'dinner'], lunchDays: 'weekdays', leftoverLunch: false, dinnerSides: true, reminder: false, reminderHour: 9, budget: null, useSales: true,
};

const initial: AppState = {
  onboarded: false,
  prefs: defaultPrefs,
  theme: 'system',
  saved: [],
  list: [],
  stores: [],
  units: 'metric',
  autoUpdateCheck: true,
  lastUpdateCheck: 0,
  reduceMotion: false,
  postal: 'P7C',
  hiddenStores: [],
  planSettings: defaultPlanSettings,
  plans: [],
  custom: [],
  pantry: [],
  ratings: {},
  notes: {},
  cooked: [],
  timers: [],
  leftovers: [],
  routine: defaultRoutine,
  doneness: defaultDoneness,
  freezer: [],
  prepDone: [],
};

const KEY = 'mise.state.v1';

/** Fills in anything an older build (or an older backup) didn't have. */
export function hydrate(saved: Partial<AppState> & { plan?: WeekPlan | null }): AppState {
  const { plan, ...rest } = saved;
  const plans = rest.plans ?? (plan ? [plan] : []); // builds before b22 kept a single plan
  return { ...initial, ...rest, plans, prefs: { ...defaultPrefs, ...rest.prefs }, planSettings: { ...defaultPlanSettings, ...rest.planSettings }, routine: { ...defaultRoutine, ...rest.routine }, doneness: { ...defaultDoneness, ...rest.doneness } };
}

type Ctx = {
  ready: boolean;
  state: AppState;
  update: (patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)) => void;
  reset: () => void;
  /** Replaces everything with a restored backup (already checked by backup.ts). */
  restore: (s: Partial<AppState>) => void;
};

const AppContext = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(initial);
  const [ready, setReady] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((json) => {
        if (!json) return;
        setState(hydrate(JSON.parse(json)));
      })
      .catch(() => {})
      .finally(() => {
        loaded.current = true;
        setReady(true);
      });
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    const t = setTimeout(() => {
      AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [state]);

  // Imported recipes join the library before anything renders that might look them up.
  useMemo(() => {
    setCustomDishes(state.custom.map((x) => x.dish));
    setCustomRecipes(Object.fromEntries(state.custom.map((x) => [x.dish.id, x.recipe])));
  }, [state.custom]);

  const value = useMemo<Ctx>(
    () => ({
      ready,
      state,
      update: (patch) => setState((s) => ({ ...s, ...(typeof patch === 'function' ? patch(s) : patch) })),
      reset: () => setState({ ...initial }),
      restore: (saved) => setState(hydrate(saved)),
    }),
    [ready, state],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp needs AppProvider');
  return ctx;
}

export function useTheme(): Palette {
  const { state } = useApp();
  const system = useColorScheme();
  const mode = state.theme === 'system' ? (system === 'light' ? 'light' : 'dark') : state.theme;
  return palettes[mode];
}
