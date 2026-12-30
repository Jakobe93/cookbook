import { Redirect, router } from 'expo-router';
import { Image, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Body, Button, Screen } from '@/components/ui';
import { library } from '@/lib/library';
import { useApp, useTheme } from '@/lib/store';
import { useSession } from '@/lib/supabase';
import { F } from '@/lib/theme';

const MARK = { dark: require('../../assets/brand/mark-dark.png'), light: require('../../assets/brand/mark-light.png') };

/** First screen for anyone not signed in: see a planned week first (the account comes at the end), or sign in. */
export default function Welcome() {
  const c = useTheme();
  const { state } = useApp();
  const { session, ready } = useSession();
  const insets = useSafeAreaInsets();
  if (ready && session) return <Redirect href={state.onboarded ? '/' : '/onboarding'} />;

  return (
    <Screen>
      <View style={{ flex: 1, paddingHorizontal: 24, paddingBottom: insets.bottom + 24 }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
          <Image source={c.dark ? MARK.dark : MARK.light} style={{ width: 190, height: 190 }} accessibilityIgnoresInvertColors accessible={false} />
          <Text accessibilityRole="header" style={{ fontFamily: F.display, fontSize: 52, lineHeight: 52, letterSpacing: 1, color: c.text }}>READYMADE</Text>
          <Text style={{ fontFamily: F.bodyMedium, fontSize: 18, lineHeight: 26, color: c.link, textAlign: 'center' }}>Made by you. Ready when you are.</Text>
          <Body style={{ color: c.muted, textAlign: 'center', maxWidth: 300 }}>
            {`${library.length.toLocaleString()} dishes, a weekly plan around your grocery day, and a list priced at stores near you.`}
          </Body>
        </View>
        <View style={{ gap: 12 }}>
          <Button label={state.onboarded ? 'Back to my week' : 'See my first week'} icon="arrow-right" onPress={() => router.push(state.onboarded ? '/first-week' : '/onboarding')} />
          <Button label="I already have an account" kind="secondary" onPress={() => router.push({ pathname: '/account', params: { mode: 'in' } })} />
        </View>
      </View>
    </Screen>
  );
}
