import Feather from '@expo/vector-icons/Feather';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { Body, Button, Card, IconButton, Screen, Segmented } from '@/components/ui';
import { useTheme } from '@/lib/store';
import { authMessage, supabase, useAccount } from '@/lib/supabase';
import { F } from '@/lib/theme';

type Mode = 'in' | 'up';

export default function AccountScreen() {
  const c = useTheme();
  const { session, premium, loading, refresh } = useAccount();
  const [mode, setMode] = useState<Mode>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const ready = emailOk && password.length >= 8 && !busy;

  const submit = async () => {
    setBusy(true);
    try {
      const creds = { email: email.trim().toLowerCase(), password };
      const { data, error } = mode === 'in' ? await supabase.auth.signInWithPassword(creds) : await supabase.auth.signUp(creds);
      if (error) throw error;
      if (mode === 'up' && !data.session) Alert.alert('Check your email', 'We sent you a link to confirm your account. Then come back and sign in.');
      setPassword('');
    } catch (e) {
      Alert.alert(mode === 'in' ? "Couldn't sign in" : "Couldn't make the account", authMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const signOut = () =>
    Alert.alert('Sign out?', 'Your recipes, plans and lists stay on this phone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => { supabase.auth.signOut().catch(() => {}); } },
    ]);

  const field = { minHeight: 52, borderRadius: 10, backgroundColor: c.field, borderWidth: 1, borderColor: c.line, paddingHorizontal: 14, fontFamily: F.body, fontSize: 16, color: c.text } as const;

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 18 }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconButton icon="chevron-left" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/settings'))} />
            <Text style={{ flex: 1, fontFamily: F.display, fontSize: 28, lineHeight: 28, color: c.text }}>ACCOUNT</Text>
          </View>

          {loading ? (
            <ActivityIndicator color={c.link} style={{ marginTop: 30 }} />
          ) : session ? (
            <>
              <Card style={{ padding: 18, gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Feather name="user" size={20} color={c.link} />
                  <Text style={{ flex: 1, fontFamily: F.bodySemi, fontSize: 16, color: c.text }} numberOfLines={1}>{session.user.email}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Feather name={premium ? 'star' : 'circle'} size={20} color={premium ? c.accent : c.muted} />
                  <Text style={{ flex: 1, fontFamily: F.body, fontSize: 15, color: c.body }}>{premium ? 'Premium is on for this account.' : 'Free account.'}</Text>
                </View>
              </Card>
              <Button label="Check Premium again" kind="secondary" icon="refresh-cw" onPress={refresh} />
              <Button label="Sign out" kind="danger" icon="log-out" onPress={signOut} />
            </>
          ) : (
            <>
              <Body style={{ color: c.muted }}>
                An account lets testers get Premium. Everything else in ReadyMade works without one, and your recipes and plans stay on this phone.
              </Body>
              <Segmented<Mode> options={[{ id: 'in', label: 'Sign in' }, { id: 'up', label: 'Create account' }]} value={mode} onChange={setMode} />
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="Email"
                placeholderTextColor={c.muted}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                keyboardType="email-address"
                textContentType="emailAddress"
                accessibilityLabel="Email"
                style={field}
              />
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder={mode === 'up' ? 'Password (8 or more characters)' : 'Password'}
                placeholderTextColor={c.muted}
                secureTextEntry
                autoCapitalize="none"
                autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
                textContentType={mode === 'up' ? 'newPassword' : 'password'}
                accessibilityLabel="Password"
                onSubmitEditing={ready ? submit : undefined}
                style={field}
              />
              <Button label={busy ? 'One moment…' : mode === 'in' ? 'Sign in' : 'Create account'} icon={mode === 'in' ? 'log-in' : 'user-plus'} disabled={!ready} onPress={submit} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
