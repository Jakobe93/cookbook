import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

// The project URL and publishable key are meant to ship in the app: they only allow what the
// database's row level security lets a signed-in or signed-out person do. Never put the secret
// key here; it lives only in the SUPABASE_SECRET_KEY GitHub secret.
export const SUPABASE_URL = 'https://lnhqqenalecogxonxfly.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_D2BWGhcH2Vo6GoMZ2JkGPw_0kEmO3MD';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});

// Refresh the sign-in only while the app is open.
AppState.addEventListener('change', (s) => {
  if (s === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});

export type Account = { session: Session | null; premium: boolean; loading: boolean };

/** The signed-in person (if any) and whether their account has Premium. */
export function useAccount(): Account & { refresh: () => void } {
  const [session, setSession] = useState<Session | null>(null);
  const [premium, setPremium] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); }).catch(() => setLoading(false));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const id = session?.user.id;
    if (!id) { setPremium(false); return; }
    let live = true;
    supabase.from('profiles').select('premium').eq('id', id).maybeSingle()
      .then(({ data }) => { if (live) setPremium(!!data?.premium); });
    return () => { live = false; };
  }, [session?.user.id, tick]);

  return { session, premium, loading, refresh: () => setTick((t) => t + 1) };
}

/** Supabase's error text, in plain words where we know a better one. */
export function authMessage(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/invalid login credentials/i.test(m)) return 'That email and password don\'t match an account.';
  if (/already registered|already exists/i.test(m)) return 'There\'s already an account with that email. Sign in instead.';
  if (/password should be at least/i.test(m)) return 'Use a password of at least 8 characters.';
  if (/email not confirmed/i.test(m)) return 'Confirm your email first, using the link we sent you.';
  if (/rate limit/i.test(m)) return 'Too many tries. Wait a few minutes and try again.';
  if (/network|fetch/i.test(m)) return 'No connection. Check your internet and try again.';
  return m;
}
