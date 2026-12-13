import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { defaultPrefs, type Prefs } from './library';
import { palettes, type Palette } from './theme';

// Everything the app remembers lives on the phone only (AsyncStorage).
// Nothing is sent anywhere; the only network call is the update check.

export type ListItem = { id: string; text: string; aisle?: string; done: boolean; from?: string };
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
};

export const STORES = ['No Frills', 'Walmart', 'Real Canadian Superstore', 'Safeway'];

const initial: AppState = {
  onboarded: false,
  prefs: defaultPrefs,
  theme: 'system',
  saved: [],
  list: [],
  stores: [...STORES],
  units: 'metric',
  autoUpdateCheck: true,
  lastUpdateCheck: 0,
  reduceMotion: false,
};

const KEY = 'mise.state.v1';

type Ctx = {
  ready: boolean;
  state: AppState;
  update: (patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)) => void;
  reset: () => void;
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
        const saved = JSON.parse(json) as Partial<AppState>;
        setState({ ...initial, ...saved, prefs: { ...defaultPrefs, ...saved.prefs } });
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

  const value = useMemo<Ctx>(
    () => ({
      ready,
      state,
      update: (patch) => setState((s) => ({ ...s, ...(typeof patch === 'function' ? patch(s) : patch) })),
      reset: () => setState({ ...initial }),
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
