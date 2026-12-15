import Feather from '@expo/vector-icons/Feather';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, ScrollView, Text, TextInput, View } from 'react-native';
import { DishRow } from '@/components/DishCard';
import { Chip, Label, Screen, Title } from '@/components/ui';
import { PROTEIN_CHIPS, SUB_ORDER, proteinChip, subcategories } from '@/lib/subcategories';
import { DIETS, fitsDiet, fitsPrefs, KINDS, library, type Kind } from '@/lib/library';
import { useApp, useTheme } from '@/lib/store';
import aka from '@/data/aka.json';
import { F } from '@/lib/theme';

type Sort = 'az' | 'quick' | 'cheap';

// Lowercase and drop accents, so "tajin" matches Tajín and "creme brulee" matches Crème Brûlée.
const fold = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const AKA = aka as Record<string, string>;
const SORTS: { id: Sort; label: string }[] = [
  { id: 'az', label: 'A–Z' },
  { id: 'quick', label: 'Quickest' },
  { id: 'cheap', label: 'Cheapest' },
];

export default function Browse() {
  const c = useTheme();
  const { state } = useApp();
  const params = useLocalSearchParams<{ kind?: string; quick?: string; saved?: string }>();
  const [savedOnly, setSavedOnly] = useState(false);
  const [kind, setKind] = useState<Kind>('meal');
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<string | null>(null);
  const [sub, setSub] = useState<string | null>(null);
  const [protein, setProtein] = useState<string | null>(null);
  const [mealType, setMealType] = useState<string | null>(null);
  const [diets, setDiets] = useState<string[]>([]);
  const [mine, setMine] = useState(false);
  const [quick, setQuick] = useState(false);
  const [sort, setSort] = useState<Sort>('az');

  useEffect(() => {
    if (params.kind && KINDS.some((k) => k.id === params.kind)) { setKind(params.kind as Kind); setGroup(null); setSub(null); setProtein(null); }
    if (params.quick === '1') { setKind('meal'); setQuick(true); }
    if (params.saved === '1') setSavedOnly(true);
  }, [params.kind, params.quick, params.saved]);

  // state.custom: imported recipes add a "My Recipes" group.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const groups = useMemo(() => [...new Set(library.filter((d) => d.kind === kind).map((d) => d.group))], [kind, state.custom]);

  // Subcategory chips that have at least one dish of this kind, in a fixed order.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const subs = useMemo(() => {
    const have = new Set(library.filter((d) => d.kind === kind).flatMap((d) => subcategories(d)));
    return (SUB_ORDER[kind] ?? []).filter((x) => have.has(x));
  }, [kind, state.custom]);

  const results = useMemo(() => {
    const q = fold(query.trim());
    const list = library.filter((d) => {
      if (savedOnly ? !state.saved.includes(d.id) : d.kind !== kind) return false;
      if (group && d.group !== group) return false;
      if (sub && !subcategories(d).includes(sub)) return false;
      if (protein && (d.kind !== 'meal' || proteinChip(d) !== protein)) return false;
      if (mealType && !d.mealTypes.includes(mealType)) return false;
      if (quick && d.minutes > 30) return false;
      if (!fitsDiet(d, diets)) return false;
      if (mine && !fitsPrefs(d, state.prefs)) return false;
      if (q && !fold(`${d.name} ${d.cuisine} ${d.protein} ${d.group} ${subcategories(d).join(' ')} ${AKA[d.id] ?? ''}`).includes(q)) return false;
      return true;
    });
    const by = { az: (a: typeof list[0], b: typeof list[0]) => a.name.localeCompare(b.name), quick: (a: typeof list[0], b: typeof list[0]) => a.minutes - b.minutes, cheap: (a: typeof list[0], b: typeof list[0]) => a.cost - b.cost }[sort];
    return list.sort(by);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, group, sub, protein, mealType, quick, diets, mine, query, sort, state.prefs, savedOnly, state.saved, state.custom]);

  const toggleDiet = (t: string) => setDiets((d) => (d.includes(t) ? d.filter((x) => x !== t) : [...d, t]));

  return (
    <Screen>
      <FlatList
        data={results}
        keyExtractor={(d) => d.id}
        renderItem={({ item }) => <View style={{ paddingHorizontal: 20 }}><DishRow dish={item} saved={state.saved.includes(item.id)} /></View>}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        contentContainerStyle={{ paddingBottom: 32 }}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        windowSize={7}
        ListHeaderComponent={
          <View style={{ paddingTop: 12, paddingBottom: 14, gap: 12 }}>
            <View style={{ paddingHorizontal: 20, gap: 2 }}>
              <Label>{`${library.length.toLocaleString()} recipes`}</Label>
              <Title>Recipes</Title>
            </View>
            <View style={{ marginHorizontal: 20, minHeight: 50, borderRadius: 12, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 10 }}>
              <Feather name="search" size={18} color={c.muted} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search dishes, cuisines, proteins"
                placeholderTextColor={c.muted}
                style={{ flex: 1, fontFamily: F.body, fontSize: 16, color: c.text, paddingVertical: 10 }}
                returnKeyType="search"
                accessibilityLabel="Search recipes"
              />
              {query ? <Feather name="x" size={18} color={c.muted} onPress={() => setQuery('')} accessibilityLabel="Clear search" /> : null}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
              <Chip label={`Saved ${state.saved.length}`} icon="bookmark" on={savedOnly} onPress={() => setSavedOnly(!savedOnly)} />
              {KINDS.map((k) => (
                <Chip key={k.id} label={k.label} on={!savedOnly && kind === k.id} onPress={() => { setSavedOnly(false); setKind(k.id); setGroup(null); setSub(null); setProtein(null); setMealType(null); }} />
              ))}
            </ScrollView>
            {kind === 'meal' ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
                {['Breakfast', 'Lunch', 'Dinner'].map((m) => (
                  <Chip key={m} label={m} on={mealType === m} onPress={() => setMealType(mealType === m ? null : m)} />
                ))}
                <Chip label="30 min or less" icon="clock" on={quick} onPress={() => setQuick(!quick)} />
              </ScrollView>
            ) : null}
            {subs.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
                {subs.map((x) => <Chip key={x} label={x} on={sub === x} onPress={() => setSub(sub === x ? null : x)} />)}
              </ScrollView>
            ) : null}
            {kind === 'meal' && !savedOnly ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
                {PROTEIN_CHIPS.map((x) => <Chip key={x} label={x} on={protein === x} onPress={() => setProtein(protein === x ? null : x)} />)}
              </ScrollView>
            ) : null}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
              {groups.map((g) => <Chip key={g} label={g} on={group === g} onPress={() => setGroup(group === g ? null : g)} />)}
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
              <Chip label="My preferences" icon="user" on={mine} onPress={() => setMine(!mine)} />
              {DIETS.map((t) => <Chip key={t} label={t} on={diets.includes(t)} onPress={() => toggleDiet(t)} />)}
            </ScrollView>
            <View style={{ paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontFamily: F.body, fontSize: 13, color: c.muted }}>{results.length} found</Text>
              <View style={{ flexDirection: 'row', gap: 14 }}>
                {SORTS.map((s) => (
                  <Text key={s.id} onPress={() => setSort(s.id)} accessibilityRole="button"
                    style={{ fontFamily: F.display, fontSize: 15, letterSpacing: 0.8, color: sort === s.id ? c.link : c.muted, paddingVertical: 6 }}>
                    {s.label.toUpperCase()}
                  </Text>
                ))}
              </View>
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={{ padding: 32, alignItems: 'center', gap: 8 }}>
            <Feather name="search" size={28} color={c.muted} />
            <Text style={{ fontFamily: F.display, fontSize: 20, color: c.text }}>NOTHING MATCHES</Text>
            <Text style={{ fontFamily: F.body, fontSize: 14, color: c.muted, textAlign: 'center' }}>Try fewer filters or a different word.</Text>
          </View>
        }
      />
    </Screen>
  );
}
