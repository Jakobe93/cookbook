import Feather from '@expo/vector-icons/Feather';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { DishRow } from '@/components/DishCard';
import { Body, Card, Chip, IconButton, Label, Screen, Segmented } from '@/components/ui';
import { allIngredients, COMMON, whatCanIMake } from '@/lib/pantry';
import { useApp, useTheme } from '@/lib/store';
import { F } from '@/lib/theme';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function Pantry() {
  const c = useTheme();
  const { state, update } = useApp();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<'have' | 'make'>(params.tab === 'make' ? 'make' : 'have');
  const [query, setQuery] = useState('');
  const [missing, setMissing] = useState(1);

  const pantry = state.pantry;
  const has = (x: string) => pantry.includes(x);
  const toggle = (x: string) => update((s) => ({ pantry: s.pantry.includes(x) ? s.pantry.filter((p) => p !== x) : [...s.pantry, x].sort() }));

  const all = useMemo(() => allIngredients(), [state.custom]); // eslint-disable-line react-hooks/exhaustive-deps
  const q = query.trim().toLowerCase();
  const matches = q ? all.filter((i) => i.name.includes(q) && !has(i.name)).slice(0, 12) : [];
  const starters = COMMON.filter((x) => !has(x));
  const makeable = useMemo(() => (tab === 'make' ? whatCanIMake(pantry, missing) : []), [tab, pantry, missing, state.custom]); // eslint-disable-line react-hooks/exhaustive-deps

  const header = (
    <View style={{ padding: 20, paddingBottom: 8, gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconButton icon="chevron-left" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <Text style={{ flex: 1, fontFamily: F.display, fontSize: 28, lineHeight: 28, color: c.text }}>PANTRY</Text>
      </View>
      <Segmented<'have' | 'make'> options={[{ id: 'have', label: `At home (${pantry.length})` }, { id: 'make', label: 'What can I make?' }]} value={tab} onChange={setTab} />
    </View>
  );

  if (tab === 'make') {
    return (
      <Screen>
        <FlatList
          data={makeable}
          keyExtractor={(m) => m.dish.id}
          ListHeaderComponent={
            <>
              {header}
              <View style={{ paddingHorizontal: 20, paddingBottom: 12, gap: 10 }}>
                <Body style={{ fontSize: 14, color: c.muted }}>
                  Recipes you can make from your pantry, counting salt, oil and other basics as already at home.
                </Body>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {[0, 1, 2, 3].map((n) => (
                    <Chip key={n} label={n === 0 ? 'Nothing missing' : `Up to ${n} missing`} on={missing === n} onPress={() => setMissing(n)} />
                  ))}
                </View>
              </View>
            </>
          }
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          renderItem={({ item }) => (
            <View style={{ paddingHorizontal: 20, gap: 4 }}>
              <DishRow dish={item.dish} saved={state.saved.includes(item.dish.id)} />
              <Text style={{ fontFamily: F.body, fontSize: 13, color: item.missing.length ? c.muted : c.link, paddingHorizontal: 4 }}>
                {item.missing.length ? `Need: ${item.missing.join(', ')}` : `You have all ${item.need} ingredients`}
              </Text>
            </View>
          )}
          ListEmptyComponent={
            <View style={{ padding: 20 }}>
              <Card style={{ padding: 16, gap: 8 }}>
                <Text style={{ fontFamily: F.display, fontSize: 18, color: c.text }}>{pantry.length ? 'NOTHING CLOSE YET' : 'YOUR PANTRY IS EMPTY'}</Text>
                <Body style={{ color: c.muted }}>
                  {pantry.length ? 'Allow more missing ingredients above, or add more of what you have at home.' : 'Add what you have at home first, then come back here.'}
                </Body>
                {!pantry.length ? (
                  <Pressable onPress={() => setTab('have')} accessibilityRole="button">
                    <Text style={{ fontFamily: F.bodySemi, color: c.link }}>Add pantry items</Text>
                  </Pressable>
                ) : null}
              </Card>
            </View>
          }
          contentContainerStyle={{ paddingBottom: 40 }}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <FlatList
        data={pantry}
        keyExtractor={(x) => x}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <>
            {header}
            <View style={{ paddingHorizontal: 20, paddingBottom: 12, gap: 12 }}>
              <Body style={{ fontSize: 14, color: c.muted }}>
                What you always keep at home. Weekly grocery lists leave these off, and recipes tick them as already in your kitchen.
              </Body>
              <View style={{ minHeight: 50, borderRadius: 12, backgroundColor: c.field, borderWidth: 1, borderColor: c.line, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Feather name="plus" size={18} color={c.muted} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Add an ingredient"
                  placeholderTextColor={c.muted}
                  autoCorrect={false}
                  accessibilityLabel="Search ingredients to add"
                  style={{ flex: 1, fontFamily: F.body, fontSize: 15, color: c.text, paddingVertical: 10 }}
                />
                {query ? <Feather name="x" size={18} color={c.muted} onPress={() => setQuery('')} accessibilityLabel="Clear" /> : null}
              </View>
              {q ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {matches.length ? matches.map((m) => <Chip key={m.name} label={cap(m.name)} icon="plus" onPress={() => { toggle(m.name); setQuery(''); }} />)
                    : <Body style={{ color: c.muted, fontSize: 14 }}>No recipe uses that. Try a shorter word.</Body>}
                </View>
              ) : starters.length ? (
                <View style={{ gap: 8 }}>
                  <Label>Common basics</Label>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {starters.map((x) => <Chip key={x} label={cap(x)} icon="plus" onPress={() => toggle(x)} />)}
                  </View>
                </View>
              ) : null}
              {pantry.length ? <Label style={{ marginTop: 6 }}>{`At home · ${pantry.length}`}</Label> : null}
            </View>
          </>
        }
        renderItem={({ item }) => (
          <View style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
            <Card style={{ minHeight: 52, paddingLeft: 14, flexDirection: 'row', alignItems: 'center' }}>
              <Feather name="check" size={16} color={c.link} />
              <Text style={{ flex: 1, marginLeft: 10, fontFamily: F.bodyMedium, fontSize: 15, color: c.text }}>{cap(item)}</Text>
              <Pressable onPress={() => toggle(item)} accessibilityRole="button" accessibilityLabel={`Remove ${item}`} hitSlop={6}
                style={{ width: 48, height: 52, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name="x" size={18} color={c.muted} />
              </Pressable>
            </Card>
          </View>
        )}
        contentContainerStyle={{ paddingBottom: 40 }}
      />
    </Screen>
  );
}
