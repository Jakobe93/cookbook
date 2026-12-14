import Feather from '@expo/vector-icons/Feather';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Body, Button, Card, Chip, IconButton, Label, Screen } from '@/components/ui';
import { findPrices, postalArea, searchTerm, untilLabel, type Deal, type PriceResult } from '@/lib/flyers';
import { getDish } from '@/lib/library';
import { recipes } from '@/lib/recipes';
import { storeSplit } from '@/lib/storeSplit';
import { useApp, useTheme } from '@/lib/store';
import { F } from '@/lib/theme';

type Want = { id: string; name: string; aisle?: string; listId?: string };

// Shows real prices near the user's postal code for either one recipe's ingredients
// (?dish=id&have=keys) or everything still unchecked on the grocery list.
export default function Prices() {
  const { dish: dishId, have } = useLocalSearchParams<{ dish?: string; have?: string }>();
  const c = useTheme();
  const { state, update } = useApp();
  const area = postalArea(state.postal);
  const [postal, setPostal] = useState(state.postal);
  const [results, setResults] = useState<Record<string, PriceResult> | null>(null);
  const [progress, setProgress] = useState<[number, number]>([0, 0]);
  const [loading, setLoading] = useState(false);

  const dish = dishId ? getDish(dishId) : undefined;
  const wants: Want[] = useMemo(() => {
    if (dish) {
      const skip = (have ?? '').split(',');
      return (recipes[dish.id]?.ingredients ?? [])
        .filter((i) => !i.staple && !skip.includes(i.key))
        .map((i) => ({ id: i.key, name: i.name, aisle: i.aisle }));
    }
    return state.list.filter((i) => !i.done).map((i) => ({ id: i.id, name: i.name ?? i.text.split(' · ')[0], aisle: i.aisle, listId: i.id }));
  }, [dish, have, state.list]);

  const run = useCallback(async () => {
    if (!area || !wants.length) return;
    setLoading(true);
    setProgress([0, wants.length]);
    const out = await findPrices(area, wants.map((w) => searchTerm(w.name)), (d, t) => setProgress([d, t]));
    setResults(out);
    setLoading(false);
  }, [area, wants]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetches once when the screen opens
    run();
    // Only when the area changes; list edits made from this screen shouldn't refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [area]);

  const hidden = new Set(state.hiddenStores);
  const dealsFor = (w: Want): Deal[] => (results?.[searchTerm(w.name)]?.deals ?? []).filter((d) => !hidden.has(d.store));

  // Which store has the most of the list on sale this week.
  const storeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    if (!results) return [];
    for (const w of wants) {
      const stores = new Set((results[searchTerm(w.name)]?.deals ?? []).filter((d) => d.kind === 'flyer').map((d) => d.store));
      stores.forEach((s) => counts.set(s, (counts.get(s) ?? 0) + 1));
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [results, wants]);
  const topStore = storeCounts.find(([s]) => !hidden.has(s));

  const split = useMemo(() => (results ? storeSplit(wants.map(dealsFor)) : null), [results, wants, state.hiddenStores]); // eslint-disable-line react-hooks/exhaustive-deps
  const found = wants.filter((w) => dealsFor(w).length);
  const missing = wants.filter((w) => results && !dealsFor(w).length);
  const failed = results ? Object.values(results).filter((r) => r.failed).length : 0;

  const pick = (w: Want, d: Deal) => {
    if (!w.listId) return;
    const tag = `${d.store} · ${d.priceText}`;
    update((s) => ({ list: s.list.map((i) => (i.id === w.listId ? { ...i, deal: i.deal === tag ? undefined : tag } : i)) }));
  };
  const chosen = (w: Want) => state.list.find((i) => i.id === w.listId)?.deal;
  const toggleStore = (store: string) =>
    update((s) => ({ hiddenStores: s.hiddenStores.includes(store) ? s.hiddenStores.filter((x) => x !== store) : [...s.hiddenStores, store] }));

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <IconButton icon="chevron-left" label="Back" onPress={() => router.back()} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.display, fontSize: 28, lineHeight: 28, color: c.text }}>{area ? `PRICES NEAR ${area}` : 'PRICES NEAR YOU'}</Text>
        <Text numberOfLines={1} style={{ fontFamily: F.body, fontSize: 13, color: c.muted }}>
          {dish ? dish.name : 'Your grocery list'} · {wants.length} items
        </Text>
      </View>
      {area && !loading ? <IconButton icon="refresh-cw" label="Check again" onPress={run} /> : null}
    </View>
  );

  if (!area) {
    const ok = postalArea(postal);
    return (
      <Screen style={{ padding: 20, gap: 16 }}>
        {header}
        <Card style={{ padding: 16, gap: 10 }}>
          <Text style={{ fontFamily: F.display, fontSize: 20, color: c.text }}>WHERE DO YOU SHOP?</Text>
          <Body style={{ color: c.muted }}>Enter your postal code, or just the first three characters. Only those three are used to find flyers near you.</Body>
          <TextInput value={postal} onChangeText={setPostal} autoCapitalize="characters" maxLength={7} placeholder="P7C" placeholderTextColor={c.muted}
            style={{ minHeight: 50, borderRadius: 12, backgroundColor: c.field, paddingHorizontal: 14, fontFamily: F.bodySemi, fontSize: 18, color: c.text, letterSpacing: 2 }} />
          <Button label="Find prices" icon="search" disabled={!ok} onPress={() => update({ postal: ok! })} />
        </Card>
      </Screen>
    );
  }

  if (!wants.length) {
    return (
      <Screen style={{ padding: 20, gap: 16 }}>
        {header}
        <Card style={{ padding: 16, gap: 8 }}>
          <Text style={{ fontFamily: F.display, fontSize: 20, color: c.text }}>NOTHING TO PRICE</Text>
          <Body style={{ color: c.muted }}>{dish ? 'You have everything for this one.' : 'Your list is empty or all checked off.'}</Body>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 14 }}>
        {header}

        {loading || !results ? (
          <Card style={{ padding: 18, gap: 10, alignItems: 'center' }}>
            <ActivityIndicator color={c.link} />
            <Body style={{ color: c.muted }}>Checking this week&apos;s flyers… {progress[0]} of {progress[1]}</Body>
          </Card>
        ) : (
          <>
            {split?.one ? (
              <Card style={{ padding: 16, gap: 12 }}>
                <Label style={{ fontSize: 12 }}>Where to shop</Label>
                <View style={{ gap: 2 }}>
                  <Text style={{ fontFamily: F.display, fontSize: 28, lineHeight: 30, color: c.text }}>{split.one.stores[0].toUpperCase()}</Text>
                  <Body style={{ fontSize: 14, color: c.muted }}>
                    {`All in one stop: about $${split.one.total.toFixed(2)}, with ${split.one.onSale} ${split.one.onSale === 1 ? 'item' : 'items'} on sale.`}
                    {split.everyday > split.one.total ? ` That's $${(split.everyday - split.one.total).toFixed(2)} under everyday prices.` : ''}
                  </Body>
                </View>
                {split.two ? (
                  <View style={{ gap: 2, paddingTop: 10, borderTopWidth: 1, borderTopColor: c.line }}>
                    <Text style={{ fontFamily: F.display, fontSize: 20, color: c.money }}>{`SPLIT IT: ${split.two.stores.join(' + ').toUpperCase()}`}</Text>
                    <Body style={{ fontSize: 14, color: c.muted }}>
                      {`About $${split.two.total.toFixed(2)}, saving $${(split.one.total - split.two.total).toFixed(2)} more if you make two stops.`}
                    </Body>
                  </View>
                ) : null}
                <Text style={{ fontFamily: F.body, fontSize: 12, lineHeight: 17, color: c.muted }}>
                  {`Based on the ${split.priced} of ${split.items} items with a price. Items not on sale are counted at Walmart.ca's everyday price, and package sizes vary, so totals are a guide.`}
                </Text>
              </Card>
            ) : null}

            <Card style={{ padding: 16, gap: 10 }}>
              <Label style={{ fontSize: 12 }}>Most of your list on sale</Label>
              <Text style={{ fontFamily: F.display, fontSize: 30, lineHeight: 32, color: c.text }}>{topStore ? topStore[0].toUpperCase() : 'NO FLYER DEALS'}</Text>
              <Body style={{ fontSize: 14, color: c.muted }}>
                {topStore ? `${topStore[1]} of ${wants.length} items are in their flyer this week.` : 'Nothing on your list is in a flyer near you this week.'}
                {` Prices found for ${found.length} of ${wants.length}.`}
              </Body>
              {storeCounts.length ? (
                <View style={{ gap: 6 }}>
                  <Text style={{ fontFamily: F.body, fontSize: 12, color: c.muted }}>Tap a store to hide or show its deals</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {storeCounts.map(([s, n]) => <Chip key={s} label={`${s} ${n}`} on={!hidden.has(s)} onPress={() => toggleStore(s)} />)}
                  </View>
                </View>
              ) : null}
            </Card>
            {failed ? (
              <Card style={{ padding: 12, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <Feather name="wifi-off" size={18} color={c.muted} />
                <Body style={{ flex: 1, fontSize: 13, color: c.muted }}>{failed} items couldn&apos;t be checked. Check your connection and tap refresh.</Body>
              </Card>
            ) : null}

            {found.map((w) => {
              const deals = dealsFor(w).slice(0, 3);
              const mine = chosen(w);
              return (
                <Card key={w.id} style={{ overflow: 'hidden' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 6 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.aisle[w.aisle ?? ''] ?? c.muted }} />
                    <Text style={{ flex: 1, fontFamily: F.bodySemi, fontSize: 16, color: c.text }}>{w.name}</Text>
                  </View>
                  {deals.map((d) => {
                    const tag = `${d.store} · ${d.priceText}`;
                    const on = mine === tag;
                    return (
                      <Pressable key={`${d.store}${d.product}${d.price}`} onPress={w.listId ? () => pick(w, d) : undefined}
                        accessibilityRole={w.listId ? 'button' : undefined} accessibilityState={w.listId ? { selected: on } : undefined}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 9, borderTopWidth: 1, borderTopColor: c.line, backgroundColor: on ? c.accentSoft : 'transparent' }}>
                        <View style={{ flex: 1, gap: 1 }}>
                          <Text style={{ fontFamily: F.bodySemi, fontSize: 14, color: c.text }}>{d.store}</Text>
                          <Text numberOfLines={1} style={{ fontFamily: F.body, fontSize: 12, color: c.muted }}>{d.product}</Text>
                          <Text style={{ fontFamily: F.label, fontSize: 11, letterSpacing: 1, color: d.kind === 'flyer' ? c.money : c.muted }}>
                            {d.kind === 'flyer' ? `FLYER ${untilLabel(d.until).toUpperCase()}` : 'EVERYDAY ONLINE PRICE'}
                          </Text>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={{ fontFamily: F.display, fontSize: 20, color: c.text }}>{d.priceText}</Text>
                          {d.was && d.was > d.price ? <Text style={{ fontFamily: F.body, fontSize: 11, color: c.muted, textDecorationLine: 'line-through' }}>${d.was.toFixed(2)}</Text> : null}
                        </View>
                        {w.listId ? <Feather name={on ? 'check-circle' : 'circle'} size={18} color={on ? c.link : c.line} /> : null}
                      </Pressable>
                    );
                  })}
                </Card>
              );
            })}

            {missing.length ? (
              <Card style={{ padding: 14, gap: 6 }}>
                <Label style={{ fontSize: 12 }}>Not found this week</Label>
                <Body style={{ fontSize: 14 }}>{missing.map((m) => m.name).join(' · ')}</Body>
              </Card>
            ) : null}

            <Body style={{ fontSize: 12, color: c.muted }}>
              Flyer prices are this week&apos;s sales near {area}, from Flipp. Everyday prices are Walmart.ca&apos;s. Sizes differ, so read the product name.
              {dish ? '' : ' Tap a price to note where you\'ll buy it on your list.'}
            </Body>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
