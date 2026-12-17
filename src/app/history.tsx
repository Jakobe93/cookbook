import Feather from '@expo/vector-icons/Feather';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { DishRow } from '@/components/DishCard';
import { Body, Card, IconButton, Screen, Segmented } from '@/components/ui';
import { getDish } from '@/lib/library';
import { useApp, useTheme } from '@/lib/store';
import { F } from '@/lib/theme';

type Tab = 'cooked' | 'loved' | 'not';

export default function History() {
  const c = useTheme();
  const { state, update } = useApp();
  const [tab, setTab] = useState<Tab>('cooked');

  const rated = (v: 1 | -1) => Object.entries(state.ratings).filter(([, r]) => r === v).map(([id]) => getDish(id)).filter((d) => !!d);
  const cooked = state.cooked.map((e) => ({ ...e, dish: getDish(e.id) })).filter((e) => !!e.dish);
  const remove = (at: number) => update((s) => ({ cooked: s.cooked.filter((x) => x.at !== at) }));

  const header = (
    <View style={{ padding: 20, paddingBottom: 12, gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconButton icon="chevron-left" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <Text style={{ flex: 1, fontFamily: F.display, fontSize: 28, lineHeight: 28, color: c.text }}>COOKED AND RATED</Text>
      </View>
      <Segmented<Tab> options={[{ id: 'cooked', label: 'Cooked' }, { id: 'loved', label: 'Loved' }, { id: 'not', label: 'Not for us' }]} value={tab} onChange={setTab} />
      <Body style={{ fontSize: 14, color: c.muted }}>
        {tab === 'cooked' ? 'Dishes you marked as cooked. The weekly plan holds these back for two weeks.'
          : tab === 'loved' ? 'Loved dishes come up more often when ReadyMade plans your week.'
            : 'These never come up in your weekly plan. Open one to change your mind.'}
      </Body>
    </View>
  );

  const empty = (
    <View style={{ paddingHorizontal: 20 }}>
      <Card style={{ padding: 16 }}>
        <Body style={{ color: c.muted }}>
          {tab === 'cooked' ? 'Nothing yet. Tap "I cooked this" on a recipe, or finish cook mode.' : 'Nothing yet. Rate a recipe from its page.'}
        </Body>
      </Card>
    </View>
  );

  if (tab !== 'cooked') {
    const list = rated(tab === 'loved' ? 1 : -1);
    return (
      <Screen>
        <FlatList data={list} keyExtractor={(d) => d!.id} ListHeaderComponent={header} ListEmptyComponent={empty}
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />} contentContainerStyle={{ paddingBottom: 40 }}
          renderItem={({ item }) => <View style={{ paddingHorizontal: 20 }}><DishRow dish={item!} saved={state.saved.includes(item!.id)} /></View>} />
      </Screen>
    );
  }

  return (
    <Screen>
      <FlatList data={cooked} keyExtractor={(e) => String(e.at)} ListHeaderComponent={header} ListEmptyComponent={empty}
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />} contentContainerStyle={{ paddingBottom: 40 }}
        renderItem={({ item }) => {
          const r = state.ratings[item.id];
          return (
            <View style={{ paddingHorizontal: 20 }}>
              <Card style={{ flexDirection: 'row', alignItems: 'center', minHeight: 58 }}>
                <Pressable onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: item.id } })} accessibilityRole="button" style={{ flex: 1, padding: 12, gap: 2 }}>
                  <Text numberOfLines={1} style={{ fontFamily: F.bodySemi, fontSize: 15, color: c.text }}>{item.dish!.name}</Text>
                  <Text style={{ fontFamily: F.body, fontSize: 13, color: c.muted }}>
                    {new Date(item.at).toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' })}
                    {r ? (r > 0 ? ' · Loved it' : ' · Not for us') : ''}
                  </Text>
                </Pressable>
                <Pressable onPress={() => remove(item.at)} accessibilityRole="button" accessibilityLabel={`Remove ${item.dish!.name} from the log`} hitSlop={6}
                  style={{ width: 48, height: 58, alignItems: 'center', justifyContent: 'center' }}>
                  <Feather name="x" size={18} color={c.muted} />
                </Pressable>
              </Card>
            </View>
          );
        }} />
    </Screen>
  );
}
