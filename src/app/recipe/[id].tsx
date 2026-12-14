import Feather from '@expo/vector-icons/Feather';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AddToPlan from '@/components/AddToPlan';
import DishArt from '@/components/DishArt';
import { photos } from '@/data/photos';
import { DishTile } from '@/components/DishCard';
import { Body, Button, Card, Label, Screen, Segmented, Title } from '@/components/ui';
import { dailyShuffle, getDish, library, minutesLabel, money } from '@/lib/library';
import { formatAmount, recipes } from '@/lib/recipes';
import { useApp, useTheme } from '@/lib/store';
import { F } from '@/lib/theme';

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  const c = useTheme();
  return (
    <View style={{ flex: 1, padding: 10, gap: 2 }}>
      <Label style={{ fontSize: 12 }}>{label}</Label>
      <Text numberOfLines={1} style={{ fontFamily: F.display, fontSize: 21, color: color ?? c.text }}>{value}</Text>
    </View>
  );
}

function RoundButton({ icon, label, onPress, color }: { icon: 'chevron-left' | 'bookmark' | 'share-2' | 'calendar'; label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}
      style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(10,10,12,0.72)', alignItems: 'center', justifyContent: 'center' }}>
      <Feather name={icon} size={20} color={color ?? '#FFFFFF'} />
    </Pressable>
  );
}

export default function RecipeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const dish = getDish(id ?? '');
  const full = dish ? recipes[dish.id] : undefined;
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { state, update } = useApp();
  const [tab, setTab] = useState<'ing' | 'steps'>('ing');
  const [serves, setServes] = useState(full?.serves ?? state.prefs.household);
  const [have, setHave] = useState<string[]>(() => full?.ingredients.filter((i) => i.staple).map((i) => i.key) ?? []);
  const [planOpen, setPlanOpen] = useState(false);
  const [planned, setPlanned] = useState('');

  const similar = useMemo(
    () => (dish ? dailyShuffle(library.filter((d) => d.kind === dish.kind && d.group === dish.group && d.id !== dish.id), 11).slice(0, 8) : []),
    [dish],
  );

  if (!dish) {
    return (
      <Screen style={{ padding: 20, gap: 16 }}>
        <Title>Recipe not found</Title>
        <Button label="Back" kind="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  const saved = state.saved.includes(dish.id);
  const toggleSave = () => update((s) => ({ saved: saved ? s.saved.filter((x) => x !== dish.id) : [...s.saved, dish.id] }));
  const pairs = dish.pairs.map(getDish).filter((d): d is NonNullable<typeof d> => !!d);
  const scale = full ? serves / full.serves : 1;
  const imperial = state.units === 'imperial';
  const toBuy = full ? full.ingredients.filter((i) => !have.includes(i.key)) : [];

  const addToList = () => {
    if (!full) return;
    update((s) => ({
      list: [
        ...s.list,
        ...toBuy.map((i) => ({ id: `${dish.id}-${i.key}-${Date.now()}`, text: `${i.name} · ${formatAmount(i.amount, i.unit, scale, imperial)}`, name: i.name, key: i.key, aisle: i.aisle, done: false, from: dish.name })),
      ],
    }));
    router.push('/list');
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {full ? <AddToPlan dish={dish} visible={planOpen} onClose={() => setPlanOpen(false)} onAdded={setPlanned} /> : null}
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={{ height: 300, borderBottomLeftRadius: 24, borderBottomRightRadius: 24, overflow: 'hidden' }}>
          <DishArt dish={dish} size="hero" />
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 150, backgroundColor: 'rgba(10,10,12,0.6)' }} />
          <View style={{ position: 'absolute', top: insets.top + 8, left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' }}>
            <RoundButton icon="chevron-left" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {full ? <RoundButton icon="calendar" label="Add to plan" onPress={() => setPlanOpen(true)} /> : null}
              <RoundButton icon="share-2" label="Share" onPress={() => Share.share({ message: dish.source ? `${dish.name}: ${dish.source}` : `${dish.name} (${minutesLabel(dish.minutes)}, about ${money(dish.cost)} a serving), from Mise` }).catch(() => {})} />
              <RoundButton icon="bookmark" label={saved ? 'Remove from saved' : 'Save recipe'} onPress={toggleSave} color={saved ? c.accent : '#FFFFFF'} />
            </View>
          </View>
          <View style={{ position: 'absolute', left: 20, right: 20, bottom: 16, gap: 6 }}>
            <Text style={{ fontFamily: F.label, fontSize: 13, letterSpacing: 1.6, color: '#E8E4DE' }}>{`${dish.group} · ${dish.cuisine}`.toUpperCase()}</Text>
            <Text style={{ fontFamily: F.display, fontSize: 40, lineHeight: 38, color: '#FFFFFF', textTransform: 'uppercase' }}>{dish.name}</Text>
          </View>
        </View>

        {dish.source ? (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 8 }}>
            <Pressable onPress={() => Linking.openURL(dish.source!).catch(() => {})} accessibilityRole="link" hitSlop={8} style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontFamily: F.body, fontSize: 12, color: c.link }}>Recipe from {dish.source.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]} · open original</Text>
            </Pressable>
            <Pressable
              onPress={() =>
                Alert.alert('Delete this recipe?', `${dish.name} will be removed from your recipes and plans.`, [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: () => {
                      router.back();
                      update((s) => ({
                        custom: s.custom.filter((x) => x.dish.id !== dish.id),
                        saved: s.saved.filter((x) => x !== dish.id),
                        plans: s.plans.map((p) => ({
                          ...p,
                          days: p.days.map((d) => ({
                            ...d,
                            meals: Object.fromEntries(Object.entries(d.meals).filter(([, v]) => v !== dish.id)),
                            locked: d.locked.filter((l) => d.meals[l] !== dish.id),
                          })),
                        })),
                      }));
                    },
                  },
                ])
              }
              accessibilityRole="button"
              hitSlop={8}>
              <Text style={{ fontFamily: F.body, fontSize: 12, color: c.danger }}>Delete</Text>
            </Pressable>
          </View>
        ) : null}

        {photos[dish.id] ? (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 8 }}>
            <Pressable onPress={() => Linking.openURL(photos[dish.id].link).catch(() => {})} accessibilityRole="link" hitSlop={8}>
              <Text style={{ fontFamily: F.body, fontSize: 11, color: c.muted }}>Photo: {photos[dish.id].by} on Pixabay</Text>
            </Pressable>
            <Pressable
              onPress={() =>
                Linking.openURL(
                  `https://github.com/Jakobe93/cookbook/issues/new?title=${encodeURIComponent(`Wrong photo: ${dish.id}`)}&body=${encodeURIComponent(`The photo for ${dish.name} doesn't match. Better search words (optional):`)}`,
                ).catch(() => {})
              }
              accessibilityRole="link"
              hitSlop={8}>
              <Text style={{ fontFamily: F.body, fontSize: 11, color: c.link }}>Wrong photo?</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={{ padding: 20, gap: 16 }}>
          {planned ? (
            <Pressable onPress={() => router.push('/plan')} accessibilityRole="button">
              <Card style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10, borderColor: c.accent }}>
                <Feather name="check-circle" size={18} color={c.link} />
                <Text style={{ flex: 1, fontFamily: F.bodyMedium, fontSize: 14, color: c.text }}>{planned}</Text>
                <Text style={{ fontFamily: F.display, fontSize: 14, letterSpacing: 1, color: c.link }}>VIEW PLAN</Text>
              </Card>
            </Pressable>
          ) : null}
          <Card style={{ flexDirection: 'row' }}>
            <Stat label="Time" value={minutesLabel(dish.minutes).toUpperCase()} />
            {dish.cost ? <Stat label="Per serving (est.)" value={`~${money(dish.cost)}`} color={c.money} /> : <Stat label="Serves" value={String(full?.serves ?? '')} />}
            <Stat label={full ? 'Level' : 'Protein'} value={(full?.level ?? (dish.protein === 'None' || !dish.protein ? 'Veg' : dish.protein)).toUpperCase()} />
          </Card>

          {dish.tags.length || dish.occasions.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {[...dish.mealTypes, ...dish.tags, ...dish.occasions.filter((o) => o !== 'Everyday')].map((t) => (
                <View key={t} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line }}>
                  <Text style={{ fontFamily: F.label, fontSize: 13, letterSpacing: 1, color: c.body }}>{t.toUpperCase()}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {full ? (
            <>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Segmented options={[{ id: 'ing', label: 'Ingredients' }, { id: 'steps', label: 'Steps' }]} value={tab} onChange={setTab} />
                </View>
                <Card style={{ flexDirection: 'row', alignItems: 'center', padding: 4 }}>
                  <Pressable onPress={() => setServes(Math.max(1, serves - 1))} accessibilityLabel="Fewer servings" style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                    <Feather name="minus" size={18} color={c.text} />
                  </Pressable>
                  <View style={{ alignItems: 'center', minWidth: 34 }}>
                    <Text style={{ fontFamily: F.display, fontSize: 20, color: c.text }}>{serves}</Text>
                    <Text style={{ fontFamily: F.bodySemi, fontSize: 10, color: c.muted }}>SERVES</Text>
                  </View>
                  <Pressable onPress={() => setServes(Math.min(12, serves + 1))} accessibilityLabel="More servings" style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                    <Feather name="plus" size={18} color={c.link} />
                  </Pressable>
                </Card>
              </View>

              {tab === 'ing' ? (
                <View style={{ gap: 6 }}>
                  <Body style={{ fontSize: 13, color: c.muted }}>Tap what you already have. It stays off your shopping list.</Body>
                  {full.ingredients.map((i) => {
                    const h = have.includes(i.key);
                    return (
                      <Pressable key={i.key} onPress={() => setHave(h ? have.filter((x) => x !== i.key) : [...have, i.key])}
                        accessibilityRole="checkbox" accessibilityState={{ checked: h }}
                        style={{ minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: c.line, backgroundColor: h ? c.field : c.surface }}>
                        <View style={{ width: 26, height: 26, borderRadius: 7, borderWidth: 2, borderColor: h ? c.check : c.line, backgroundColor: h ? c.check : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                          {h ? <Feather name="check" size={16} color={c.onCheck} /> : null}
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontFamily: F.bodyMedium, fontSize: 15, color: h ? c.muted : c.text, textDecorationLine: h ? 'line-through' : 'none' }}>{i.name}</Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.aisle[i.aisle] }} />
                            <Text style={{ fontFamily: F.label, fontSize: 12, letterSpacing: 1.2, color: c.muted }}>{h ? 'IN YOUR KITCHEN' : i.aisle.toUpperCase()}</Text>
                          </View>
                        </View>
                        <Text style={{ fontFamily: F.display, fontSize: 18, color: h ? c.muted : c.text }}>{formatAmount(i.amount, i.unit, scale, imperial)}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <View style={{ gap: 8 }}>
                  {full.steps.map((s, n) => (
                    <Card key={s.title} style={{ padding: 14, flexDirection: 'row', gap: 14 }}>
                      <View style={{ width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ fontFamily: F.display, fontSize: 17, color: c.link }}>{n + 1}</Text>
                      </View>
                      <View style={{ flex: 1, gap: 6 }}>
                        <Text style={{ fontFamily: F.display, fontSize: 18, letterSpacing: 0.8, color: c.text }}>{s.title.toUpperCase()}</Text>
                        <Body>{s.text}</Body>
                        {s.timerMin ? (
                          <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: c.accentSoft }}>
                            <Feather name="clock" size={14} color={c.link} />
                            <Text style={{ fontFamily: F.display, fontSize: 14, color: c.link }}>{s.timerMin} MIN</Text>
                          </View>
                        ) : null}
                      </View>
                    </Card>
                  ))}
                </View>
              )}
            </>
          ) : (
            <Card style={{ padding: 16, gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Feather name="edit-3" size={18} color={c.link} />
                <Text style={{ fontFamily: F.display, fontSize: 18, color: c.text }}>RECIPE BEING WRITTEN</Text>
              </View>
              <Body style={{ color: c.muted }}>
                This dish is in the library, but its ingredients and steps aren't written yet. Save it and it'll be waiting when they're added.
              </Body>
            </Card>
          )}

          {pairs.length ? (
            <View style={{ gap: 10 }}>
              <Label>Pairs well with</Label>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                {pairs.map((d) => <DishTile key={d.id} dish={d} width={150} />)}
              </ScrollView>
            </View>
          ) : null}

          {similar.length ? (
            <View style={{ gap: 10 }}>
              <Label>{`More ${dish.group}`}</Label>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                {similar.map((d) => <DishTile key={d.id} dish={d} width={150} />)}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {full ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 12, backgroundColor: c.nav, borderTopWidth: 1, borderTopColor: c.navLine, flexDirection: 'row', gap: 10 }}>
          <Button label="Add to list" icon="plus" kind="secondary" onPress={addToList} disabled={!toBuy.length} style={{ flex: 1 }} />
          <Button label="Find prices" icon="tag" onPress={() => router.push({ pathname: '/prices', params: { dish: dish.id, have: have.join(',') } })} style={{ flex: 1 }} />
        </View>
      ) : (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 12, backgroundColor: c.nav, borderTopWidth: 1, borderTopColor: c.navLine }}>
          <Button label={saved ? 'Saved' : 'Save for later'} icon="bookmark" kind={saved ? 'secondary' : 'primary'} onPress={toggleSave} />
        </View>
      )}
    </View>
  );
}
