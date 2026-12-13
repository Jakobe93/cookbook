import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Linking } from 'react-native';
import { useApp } from './store';
import { checkForUpdate, type UpdateResult } from './updates';

type Ctx = {
  result: UpdateResult | null;
  checking: boolean;
  check: () => Promise<void>;
  install: () => void;
};

const UpdateContext = createContext<Ctx | null>(null);
const TWELVE_HOURS = 12 * 60 * 60 * 1000;

export function UpdateProvider({ children }: { children: ReactNode }) {
  const { ready, state, update } = useApp();
  const [result, setResult] = useState<UpdateResult | null>(null);
  const [checking, setChecking] = useState(false);

  const check = useCallback(async () => {
    setChecking(true);
    const r = await checkForUpdate();
    setResult(r);
    setChecking(false);
    update({ lastUpdateCheck: Date.now() });
  }, [update]);

  // Quietly check on launch, at most twice a day, if the setting is on.
  useEffect(() => {
    if (!ready || !state.autoUpdateCheck) return;
    if (Date.now() - state.lastUpdateCheck < TWELVE_HOURS) return;
    check();
    // only on first ready
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const install = useCallback(() => {
    if (result?.status === 'available') Linking.openURL(result.url).catch(() => {});
  }, [result]);

  return <UpdateContext.Provider value={{ result, checking, check, install }}>{children}</UpdateContext.Provider>;
}

export function useUpdates() {
  const ctx = useContext(UpdateContext);
  if (!ctx) throw new Error('useUpdates needs UpdateProvider');
  return ctx;
}
