import Feather from '@expo/vector-icons/Feather';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Body, Button, Card, IconButton, Label, Screen, Segmented } from '@/components/ui';
import { getDish, money } from '@/lib/library';
import { packOf, priceOf, recipes, sampleDistanceKm } from '@/lib/recipes';
import { useApp, useTheme } from '@/lib/store';
import { F } from '@/lib/theme';

type Mode = 'cheap' | 'value' | 'trips';
type Stop = { store: string; items: { key: string; name: string; aisle: string; price: number }[]; subtotal: number };

export default function Shop() {
  const { id, have } = useLocalSearchParams<{ id: string; have?: string }>();
  const dish = getDish(id ?? '');
  const full = dish ? recipes[dish.id] : undefined;
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { state, update } = useApp();
  const [mode, setMode] = useState<Mode>('cheap');

  const plans = useMemo(() => {
    if (!full) return null;
    const skip = (have ?? '').split(',').filter(Boolean);
    const items = full.ingredients.filter((i) => !i.staple && !skip.includes(i.key));
    const stores = state.stores.filter((s) => sampleDistanceKm[s] !== undefined);
    if (!stores.length || !items.length) return { items, stores, plans: null };
    const single = (s: string): Stop[] => {
      const rows = items.map((i) => ({ key: i.key, name: i.name, aisle: i.aisle, price: priceOf(s, i) }));
      return [{ store: s, items: rows, subtotal: rows.reduce((a, r) => a + r.price, 0) }];
    };
    const total = (st: Stop[]) => st.reduce((a, s) => a + s.subtotal, 0);
    const singles = stores.map(single);
    const bestSingle = singles.reduce((a, b) => (total(b) < total(a) ? b : a));
    const closest = single(stores.reduce((a, b) => (sampleDistanceKm[b] < sampleDistanceKm[a] ? b : a)));
    // Cheapest: the best split across at most two stores.
    let cheapest = bestSingle;
    for (let x = 0; x < stores.length; x++) {
      for (let y = x + 1; y < stores.length; y++) {
        const [a, b] = [stores[x], stores[y]];
        const stops: Stop[] = [{ store: a, items: [], subtotal: 0 }, { store: b, items: [], subtotal: 0 }];
        for (const i of items) {
          const pa = priceOf(a, i);
          const pb = priceOf(b, i);
          const s = pa <= pb ? stops[0] : stops[1];
          const price = Math.min(pa, pb);
          s.items.push({ key: i.key, name: i.name, aisle: i.aisle, price });
          s.subtotal += price;
        }
        const used = stops.filter((s) => s.items.length);
        if (total(used) < total(cheapest) - 0.001) cheapest = used;
      }
    }
    return { items, stores, plans: { cheap: cheapest, value: bestSingle, trips: closest }, total };
  }, [full, have, state.stores]);

  if (!dish || !full || !plans) {
    return (
      <Screen style={{ padding: 20, gap: 16 }}>
        <Body>Price compare needs a fully written recipe.</Body>
        <Button label="Back" kind="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <IconButton icon="chevron-left" label="Back" onPress={() => router.back()} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.display, fontSize: 28, lineHeight: 28, color: c.text }}>SHOP THIS RECIPE</Text>
        <Text style={{ fontFamily: F.body, fontSize: 13, color: c.muted }}>{dish.name} · {plans.items.length} items · Thunder Bay</Text>
      </View>
    </View>
  );

  if (!plans.plans) {
    return (
      <Screen style={{ padding: 20, gap: 16 }}>
        {header}
        <Card style={{ padding: 16, gap: 6 }}>
          <Text style={{ fontFamily: F.display, fontSize: 18, color: c.text }}>{plans.items.length ? 'NO STORES PICKED' : 'YOU HAVE EVERYTHING'}</Text>
          <Body style={{ color: c.muted }}>{plans.items.length ? 'Turn on at least one store in Settings › Stores.' : 'Nothing to buy for this one.'}</Body>
        </Card>
      </Screen>
    );
  }

  const stops = plans.plans[mode];
  const total = plans.total!(stops);
  const cheapTotal = plans.total!(plans.plans.cheap);
  const tripsTotal = plans.total!(plans.plans.trips);
  const km = stops.reduce((a, s) => a + (sampleDistanceKm[s.store] ?? 0), 0);
  const note =
    mode === 'cheap' ? (tripsTotal - cheapTotal > 0.005 ? `Saves ${money(tripsTotal - cheapTotal)} vs. the closest store` : 'Cheapest and closest are the same store')
      : mode === 'value' ? `${money(total - cheapTotal)} more than cheapest, in one trip`
        : `Quickest run, ${money(total - cheapTotal)} more than cheapest`;
  const good = mode !== 'trips';

  const addAll = () => {
    update((s) => ({
      list: [...s.list, ...stops.flatMap((st) => st.items.map((i) => ({ id: `${dish.id}-${i.key}-${Date.now()}`, text: [i.name, packOf(i.key), st.store].filter(Boolean).join(' · '), aisle: i.aisle, done: false, from: dish.name })))],
    }));
    router.push('/list');
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 120, gap: 14 }}>
        {header}
        <Segmented<Mode> options={[{ id: 'cheap', label: 'Cheapest' }, { id: 'value', label: 'Best value' }, { id: 'trips', label: 'Fewest trips' }]} value={mode} onChange={setMode} />
        <Card style={{ padding: 16, gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <View>
              <Label style={{ fontSize: 12 }}>Estimated total</Label>
              <Text style={{ fontFamily: F.display, fontSize: 50, lineHeight: 50, color: c.money }}>{money(total)}</Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 2 }}>
              <Text style={{ fontFamily: F.body, fontSize: 13, color: c.body }}>{stops.length} {stops.length === 1 ? 'stop' : 'stops'}</Text>
              <Text style={{ fontFamily: F.body, fontSize: 13, color: c.body }}>{km.toFixed(1)} km</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 10, backgroundColor: good ? c.accentSoft : c.field }}>
            <Feather name="tag" size={15} color={good ? c.link : c.muted} />
            <Text style={{ fontFamily: F.bodyMedium, fontSize: 14, color: good ? c.link : c.body, flex: 1 }}>{note}</Text>
          </View>
        </Card>

        {stops.map((s, n) => (
          <Card key={s.store} style={{ overflow: 'hidden' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderBottomWidth: 1, borderBottomColor: c.line }}>
              <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: F.display, fontSize: 17, color: c.onAccent }}>{n + 1}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: F.display, fontSize: 20, color: c.text }}>{s.store}</Text>
                <Text style={{ fontFamily: F.body, fontSize: 12, color: c.muted }}>{sampleDistanceKm[s.store]} km · {s.items.length} items</Text>
              </View>
              <Text style={{ fontFamily: F.display, fontSize: 21, color: c.text }}>{money(s.subtotal)}</Text>
            </View>
            {s.items.map((i) => (
              <View key={i.key} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 }}>
                <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.aisle[i.aisle] }} />
                <Text style={{ flex: 1, fontFamily: F.body, fontSize: 15, color: c.text }}>
                  {i.name}{packOf(i.key) ? <Text style={{ color: c.muted, fontSize: 13 }}> · {packOf(i.key)}</Text> : null}
                </Text>
                <Text style={{ fontFamily: F.display, fontSize: 17, color: c.text }}>{money(i.price)}</Text>
              </View>
            ))}
          </Card>
        ))}
        <Body style={{ fontSize: 12, color: c.muted }}>Sample prices for testing. Real Thunder Bay flyer prices come with the price finder.</Body>
      </ScrollView>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 12, backgroundColor: c.nav, borderTopWidth: 1, borderTopColor: c.navLine }}>
        <Button label="Add to my list" icon="check-square" onPress={addAll} />
      </View>
    </Screen>
  );
}
