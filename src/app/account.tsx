import Feather from '@expo/vector-icons/Feather';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Body, Button, Card, Divider, IconButton, Label, Row, Screen } from '@/components/ui';
import { useApp, useTheme } from '@/lib/store';
import { authMessage, deleteMyAccount, supabase, useAccount } from '@/lib/supabase';
import { F } from '@/lib/theme';
import { commitAutofill } from '../../modules/autofill';

type Mode = 'up' | 'in' | 'reset';
const MARK = { dark: require('../../assets/brand/mark-dark.png'), light: require('../../assets/brand/mark-light.png') };
const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

/**
 * Create account, sign in, reset a password with an emailed code, and (signed in) the account
 * itself: Premium, change password, sign out, delete account. Accounts are required, so signing
 * out or deleting goes back to the Welcome screen.
 */
export default function AccountScreen() {
  const params = useLocalSearchParams<{ mode?: Mode }>();
  const { session, premium, loading, refresh } = useAccount();
  const [mode, setMode] = useState<Mode | null>(params.mode ?? null);

  if (loading) return <Shell title="Account"><ActivityIndicator style={{ marginTop: 40 }} /></Shell>;
  if (mode === 'reset') return <Reset initialEmail={session?.user.email ?? ''} signedIn={!!session} onDone={() => (session ? setMode(null) : setMode('in'))} />;
  if (!session || mode) return <SignInOrUp mode={mode === 'in' ? 'in' : 'up'} onMode={setMode} />;
  return <Signed email={session.user.email ?? ''} premium={premium} refresh={refresh} onChangePassword={() => setMode('reset')} />;
}

function Shell({ title, back, children }: { title: string; back?: () => void; children: ReactNode }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 20, paddingBottom: insets.bottom + 24, gap: 18 }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconButton icon="chevron-left" label="Back" onPress={back ?? (() => (router.canGoBack() ? router.back() : router.replace('/welcome')))} />
            <Text accessibilityRole="header" style={{ flex: 1, fontFamily: F.display, fontSize: 28, lineHeight: 28, color: c.text, textTransform: 'uppercase' }}>{title}</Text>
          </View>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function Field({ label, value, onChange, kind, onSubmit, autoFocus }: {
  label: string; value: string; onChange: (v: string) => void; kind: 'email' | 'password' | 'new-password' | 'code'; onSubmit?: () => void; autoFocus?: boolean;
}) {
  const c = useTheme();
  const [shown, setShown] = useState(false);
  const secret = (kind === 'password' || kind === 'new-password') && !shown;
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontFamily: F.bodySemi, fontSize: 13, color: c.muted }}>{label}</Text>
      <View>
        <TextInput
          value={value}
          onChangeText={onChange}
          onSubmitEditing={onSubmit}
          autoFocus={autoFocus}
          accessibilityLabel={label}
          placeholder={kind === 'email' ? 'you@example.com' : kind === 'new-password' ? '8 or more characters' : kind === 'code' ? 'Code from the email' : 'Your password'}
          placeholderTextColor={c.muted}
          secureTextEntry={secret}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType={kind === 'email' ? 'email-address' : kind === 'code' ? 'number-pad' : 'default'}
          autoComplete={kind === 'email' ? 'email' : kind === 'new-password' ? 'new-password' : kind === 'code' ? 'one-time-code' : 'current-password'}
          textContentType={kind === 'email' ? 'emailAddress' : kind === 'new-password' ? 'newPassword' : kind === 'code' ? 'oneTimeCode' : 'password'}
          maxLength={kind === 'code' ? 8 : undefined}
          style={{
            minHeight: 52, borderRadius: 10, backgroundColor: c.field, borderWidth: 1, borderColor: c.line, paddingHorizontal: 14,
            paddingRight: kind === 'password' || kind === 'new-password' ? 52 : 14,
            fontFamily: kind === 'code' ? F.bodySemi : F.body, fontSize: kind === 'code' ? 22 : 16, letterSpacing: kind === 'code' ? 6 : 0, color: c.text,
          }}
        />
        {kind === 'password' || kind === 'new-password' ? (
          <Pressable onPress={() => setShown((s) => !s)} accessibilityRole="button" accessibilityLabel={shown ? 'Hide password' : 'Show password'} hitSlop={4}
            style={{ position: 'absolute', right: 4, top: 4, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Feather name={shown ? 'eye-off' : 'eye'} size={20} color={c.muted} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function SignInOrUp({ mode, onMode }: { mode: 'up' | 'in'; onMode: (m: Mode) => void }) {
  const c = useTheme();
  const { state } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const up = mode === 'up';
  const ready = emailOk(email) && password.length >= (up ? 8 : 1) && !busy;

  const submit = async () => {
    if (!ready) return;
    setBusy(true);
    try {
      const creds = { email: email.trim().toLowerCase(), password };
      const { data, error } = up ? await supabase.auth.signUp(creds) : await supabase.auth.signInWithPassword(creds);
      if (error) throw error;
      if (!data.session) {
        Alert.alert('Check your email', 'We sent you a link to confirm your account. Then come back and sign in.');
        onMode('in');
        return;
      }
      commitAutofill();
      // Clear the first-run screens, so Back from Home doesn't return to them.
      if (router.canDismiss()) router.dismissAll();
      router.replace(state.onboarded ? '/' : '/onboarding');
    } catch (e) {
      Alert.alert(up ? "Couldn't make the account" : "Couldn't sign in", authMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title={up ? 'Create account' : 'Sign in'}>
      {up ? (
        <View style={{ gap: 14 }}>
          {state.onboarded ? (
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {Array.from({ length: 7 }, (_, n) => <View key={n} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: c.accent }} />)}
            </View>
          ) : null}
          <View style={{ gap: 6 }}>
            {state.onboarded ? <Label>Last step</Label> : null}
            <Body>{state.onboarded ? "Your week is ready. Make a free account and it's yours." : "One free account for ReadyMade. Next, a few quick questions so we suggest meals you'll actually cook."}</Body>
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Image source={c.dark ? MARK.dark : MARK.light} style={{ width: 64, height: 64 }} accessible={false} />
          <Text style={{ flex: 1, fontFamily: F.display, fontSize: 34, lineHeight: 34, color: c.text }}>WELCOME BACK</Text>
        </View>
      )}
      <Field label="Email" value={email} onChange={setEmail} kind="email" />
      <Field label="Password" value={password} onChange={setPassword} kind={up ? 'new-password' : 'password'} onSubmit={submit} />
      {up ? (
        <Pressable onPress={() => onMode('in')} accessibilityRole="link" style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
          <Text style={{ fontFamily: F.bodyMedium, fontSize: 14, color: c.link }}>Already have an account? Sign in</Text>
        </Pressable>
      ) : (
        <Pressable onPress={() => onMode('reset')} accessibilityRole="link" style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-end' }}>
          <Text style={{ fontFamily: F.bodyMedium, fontSize: 14, color: c.link }}>Forgot password?</Text>
        </Pressable>
      )}
      <View style={{ flex: 1, minHeight: 12 }} />
      <Button label={busy ? 'One moment…' : up ? 'Create account' : 'Sign in'} icon={up ? 'arrow-right' : undefined} disabled={!ready} onPress={submit} />
      {up ? (
        <Text style={{ fontFamily: F.body, fontSize: 12, lineHeight: 18, color: c.muted, textAlign: 'center' }}>By creating an account you agree to the Terms and Privacy Policy at ready-made.ca.</Text>
      ) : (
        <Pressable onPress={() => onMode('up')} accessibilityRole="link" style={{ minHeight: 44, justifyContent: 'center', alignItems: 'center' }}>
          <Text style={{ fontFamily: F.bodyMedium, fontSize: 15, color: c.link }}>New here? Create an account</Text>
        </Pressable>
      )}
    </Shell>
  );
}

function Reset({ initialEmail, signedIn, onDone }: { initialEmail: string; signedIn: boolean; onDone: () => void }) {
  const c = useTheme();
  const [email, setEmail] = useState(initialEmail);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase());
      if (error) throw error;
      setSent(true);
    } catch (e) {
      Alert.alert("Couldn't send the code", authMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    setBusy(true);
    try {
      const v = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'recovery' });
      if (v.error) throw v.error;
      const u = await supabase.auth.updateUser({ password });
      if (u.error) throw u.error;
      commitAutofill();
      Alert.alert('Password changed', signedIn ? 'Use the new one next time you sign in.' : "You're signed in.");
      if (signedIn) onDone();
      else router.replace('/');
    } catch (e) {
      Alert.alert("Couldn't change the password", authMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title={signedIn ? 'Change password' : 'Reset password'} back={onDone}>
      <Body>
        {sent ? `We sent a code to ${email.trim()}. Type it here, then pick a new password.` : "Enter your account's email. We'll send a code; type it here, then pick a new password."}
      </Body>
      {sent ? (
        <>
          <Field label="Code" value={code} onChange={(v) => setCode(v.replace(/\D/g, ''))} kind="code" autoFocus />
          <Field label="New password" value={password} onChange={setPassword} kind="new-password" onSubmit={code.length >= 6 && password.length >= 8 ? save : undefined} />
          <Pressable onPress={send} disabled={busy} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
            <Text style={{ fontFamily: F.bodyMedium, fontSize: 14, color: c.link }}>Send a new code</Text>
          </Pressable>
        </>
      ) : (
        <Field label="Email" value={email} onChange={setEmail} kind="email" onSubmit={emailOk(email) ? send : undefined} />
      )}
      <View style={{ flex: 1, minHeight: 12 }} />
      {sent ? (
        <Button label={busy ? 'One moment…' : 'Save new password'} disabled={busy || code.length < 6 || password.length < 8} onPress={save} />
      ) : (
        <Button label={busy ? 'One moment…' : 'Send the code'} disabled={busy || !emailOk(email)} onPress={send} />
      )}
    </Shell>
  );
}

function Signed({ email, premium, refresh, onChangePassword }: { email: string; premium: boolean; refresh: () => void; onChangePassword: () => void }) {
  const c = useTheme();
  const [busy, setBusy] = useState(false);

  const signOut = () =>
    Alert.alert('Sign out?', 'Your recipes, plans and lists stay on this phone for when you sign back in.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => { supabase.auth.signOut().catch(() => {}); router.replace('/welcome'); } },
    ]);
  const remove = () =>
    Alert.alert('Delete your account?', 'This deletes your ReadyMade account and Premium for good. Recipes and plans on this phone stay until you reset the app.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete account', style: 'destructive', onPress: async () => {
          setBusy(true);
          try {
            await deleteMyAccount();
            router.replace('/welcome');
          } catch (e) {
            Alert.alert("Couldn't delete the account", authMessage(e));
          } finally {
            setBusy(false);
          }
        },
      },
    ]);

  return (
    <Shell title="Account">
      <Card style={{ overflow: 'hidden' }}>
        <Row
          icon={premium ? 'star' : 'user'}
          title={email}
          detail="Signed in on this phone"
          right={premium ? (
            <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: c.selLine, backgroundColor: c.accentSoft }}>
              <Text style={{ fontFamily: F.label, fontSize: 13, letterSpacing: 1, color: c.selText }}>PREMIUM</Text>
            </View>
          ) : undefined}
        />
        <Divider />
        <Row icon="refresh-cw" title={premium ? 'Premium is on' : 'Free account'} detail="Tap to check again" onPress={refresh} />
        <Divider />
        <Row icon="lock" title="Change password" onPress={onChangePassword} />
        <Divider />
        <Row icon="log-out" title="Sign out" detail="Your recipes and plans stay on this phone" danger onPress={signOut} />
        <Divider />
        <Row icon="trash-2" title={busy ? 'Deleting…' : 'Delete account'} detail="Removes your account for good" danger onPress={busy ? undefined : remove} />
      </Card>
    </Shell>
  );
}
