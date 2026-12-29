import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type Session } from '@supabase/supabase-js';
import { useEffect, useState, useSyncExternalStore } from 'react';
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

// One shared copy of the sign-in for the whole app. The saved session is read from the phone,
// so a signed-in person gets straight in, offline too.
type SessionState = { session: Session | null; ready: boolean };
let current: SessionState = { session: null, ready: false };
const listeners = new Set<() => void>();
const publish = (session: Session | null) => {
  current = { session, ready: true };
  listeners.forEach((f) => f());
};
// Supabase's own getSession() answers "no session" when the hour-long token has run out and it
// can't be reached (no signal in a store, or the project is down). That isn't a sign-out, so the
// copy saved on the phone decides: Supabase deletes that copy itself when a sign-in really ends.
const STORAGE_KEY = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`;
async function savedSession(): Promise<Session | null> {
  try {
    const s = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY)) ?? 'null') as Session | null;
    return s?.refresh_token && s.user?.id ? s : null;
  } catch {
    return null;
  }
}
// Straight in from the saved copy, without waiting on the network.
savedSession().then((s) => { if (!current.ready) publish(s); });
supabase.auth.onAuthStateChange((event, s) => {
  if (s || event === 'SIGNED_OUT') publish(s);
  else savedSession().then(publish);
});

export function useSession(): SessionState {
  return useSyncExternalStore(
    (f) => { listeners.add(f); return () => listeners.delete(f); },
    () => current,
  );
}

/** The signed-in person (if any) and whether their account has Premium. */
export function useAccount() {
  const { session, ready } = useSession();
  const [premium, setPremium] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = session?.user.id;
    if (!id) { setPremium(false); return; }
    let live = true;
    supabase.from('profiles').select('premium').eq('id', id).maybeSingle()
      .then(({ data }) => { if (live) setPremium(!!data?.premium); });
    return () => { live = false; };
  }, [session?.user.id, tick]);

  return { session, premium, loading: !ready, refresh: () => setTick((t) => t + 1) };
}

/** Deletes the signed-in person's account (supabase/02-delete-account.sql), then signs out. */
export async function deleteMyAccount() {
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw error;
  await supabase.auth.signOut().catch(() => {});
}

/** Supabase's error text, in plain words where we know a better one. */
export function authMessage(e: unknown): string {
  const m = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
  if (/invalid login credentials/i.test(m)) return 'That email and password don\'t match an account.';
  if (/already registered|already exists/i.test(m)) return 'There\'s already an account with that email. Sign in instead.';
  if (/password should be at least|weak password/i.test(m)) return 'Use a password of at least 8 characters.';
  if (/email not confirmed/i.test(m)) return 'Confirm your email first, using the link we sent you.';
  if (/token has expired|invalid.*(otp|token)|otp.*(expired|invalid)/i.test(m)) return 'That code is wrong or has expired. Ask for a new one.';
  if (/rate limit|too many|security purposes/i.test(m)) return 'Too many tries. Wait a few minutes and try again.';
  if (/address not authorized|email_address_not_authorized/i.test(m)) return 'Password reset emails aren\'t switched on yet. Email us and we\'ll reset it.';
  if (/could not find the function|delete_my_account/i.test(m)) return 'Deleting accounts isn\'t switched on yet. Email us and we\'ll delete it.';
  if (/network|fetch/i.test(m)) return 'No connection. Check your internet and try again.';
  return m;
}
