import Feather from '@expo/vector-icons/Feather';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { DishTile, HeroCard } from '@/components/DishCard';
import { Body, Card, IconButton, Label, Screen, Title } from '@/components/ui';
import { dailyShuffle, fitsPrefs, getDish, library, mealSlot, type Dish } from '@/lib/library';
import { today, weekStart } from '@/lib/plan';
import { useApp, useTheme } from '@/lib/store';
import { F } from '@/lib/theme';
import { useUpdates } from '@/lib/useUpdates';

const DAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

function Shelf({ title, dishes, more }: { title: string; dishes: Dish[]; more?: () => void }) {
  const c = useTheme();
  if (!dishes.length) return null;
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 20 }}>
        <Label>{title}</Label>
        {more ? (
          <Pressable onPress={more} hitSlop={10} accessibilityRole="button">
            <Text style={{ fontFamily: F.display, fontSize: 15, letterSpacing: 1, color: c.link }}>SEE ALL</Text>
          </Pressable>
        ) : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}>
        {dishes.map((d) => <DishTile key={d.id} dish={d} />)}
      </ScrollView>
    </View>
  );
}

export default function Home() {
  const c = useTheme();
  const { state } = useApp();
  const { result, install } = useUpdates();
  const p = state.prefs;
  const now = new Date();
  const slot = mealSlot(now);
  const month = now.getMonth();

  const data = useMemo(() => {
    const fits = library.filter((d) => fitsPrefs(d, p));
    const meals = fits.filter((d) => d.kind === 'meal');
    const slotMeals = meals.filter((d) => d.mealTypes.includes(slot));
    const pick = dailyShuffle(slotMeals.length ? slotMeals : meals)[0] ?? library[0];
    const styleRows = p.styles.slice(0, 2).map((s, i) => ({
      title: `More ${s}`,
      dishes: dailyShuffle(meals.filter((d) => d.group === s && d.id !== pick.id), i + 1).slice(0, 10),
    }));
    const quick = dailyShuffle(meals.filter((d) => d.minutes <= 30 && d.mealTypes.includes('Dinner')), 7).slice(0, 10);
    const season =
      month >= 10 || month === 0
        ? { title: 'Holiday favourites', occ: 'Holiday' }
        : month >= 5 && month <= 7
          ? { title: 'BBQ season', occ: 'BBQ' }
          : { title: 'Game day', occ: 'Game Day' };
    const seasonal = dailyShuffle(fits.filter((d) => d.occasions.includes(season.occ)), 3).slice(0, 10);
    const sweets = dailyShuffle(fits.filter((d) => d.kind === 'dessert'), 4).slice(0, 10);
    const snacks = dailyShuffle(fits.filter((d) => d.kind === 'snack'), 5).slice(0, 10);
    return { pick, styleRows, quick, season, seasonal, sweets, snacks, count: meals.length };
  }, [p, slot, month]);

  const start = weekStart(state.planSettings.groceryDay);
  const plan = state.plan && state.plan.start === start ? state.plan : null;
  const todayPlan = plan?.days.find((d) => d.date === today());
  const tonight = todayPlan?.meals.dinner ? getDish(todayPlan.meals.dinner) : undefined;
  const heading = slot === 'Breakfast' ? "What's for breakfast?" : slot === 'Lunch' ? "What's for lunch?" : "What's for dinner?";

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingTop: 12, paddingBottom: 32, gap: 22 }}>
        <View style={{ paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Label>{`${DAYS[now.getDay()]} · ${slot.toUpperCase()}`}</Label>
            <Title>{heading}</Title>
          </View>
          <IconButton icon="search" label="Search recipes" onPress={() => router.push('/browse')} />
        </View>

        {result?.status === 'available' ? (
          <Pressable onPress={install} accessibilityRole="button" style={{ marginHorizontal: 20 }}>
            <Card style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderColor: c.accent }}>
              <Feather name="download" size={20} color={c.link} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: F.bodySemi, fontSize: 15, color: c.text }}>Update available</Text>
                <Text style={{ fontFamily: F.body, fontSize: 13, color: c.muted }}>{result.title}. Tap to download.</Text>
              </View>
            </Card>
          </Pressable>
        ) : null}

        <Pressable
          accessibilityRole="button"
          onPress={() => Alert.alert('Link import is on the way', 'Pasting a YouTube, TikTok, Pinterest or blog link to make a clean recipe comes in a later update. It needs the app server, which is the next big piece.')}
          style={{ marginHorizontal: 20 }}
        >
          <Card style={{ padding: 12, gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <View style={{ flex: 1, minHeight: 46, borderRadius: 10, backgroundColor: c.field, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12 }}>
                <Feather name="link" size={18} color={c.muted} />
                <Text style={{ fontFamily: F.body, fontSize: 15, color: c.muted }}>Paste a recipe link</Text>
              </View>
              <View style={{ minHeight: 46, borderRadius: 10, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: c.accentSoft }}>
                <Text style={{ fontFamily: F.display, fontSize: 15, letterSpacing: 1, color: c.link }}>SOON</Text>
              </View>
            </View>
            <Text style={{ fontFamily: F.body, fontSize: 12, color: c.muted }}>Works with YouTube, TikTok, Instagram, Pinterest and recipe blogs</Text>
          </Card>
        </Pressable>

        <View style={{ paddingHorizontal: 20, gap: 10 }}>
          <Label>{`${slot === 'Dinner' ? "Tonight's" : "Today's"} pick`}</Label>
          <HeroCard dish={data.pick} eyebrow={`${data.count} meals match your preferences`} />
        </View>

        <Pressable onPress={() => router.push(tonight ? { pathname: '/recipe/[id]', params: { id: tonight.id } } : '/plan')} accessibilityRole="button" style={{ marginHorizontal: 20 }}>
          <Card style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Feather name={tonight ? 'clock' : 'calendar'} size={20} color={c.link} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: F.display, fontSize: 18, color: c.text }}>{tonight ? 'ON THE PLAN TONIGHT' : plan ? 'YOUR WEEK' : 'PLAN YOUR WEEK'}</Text>
              <Body style={{ fontSize: 13, color: c.muted }} numberOfLines={2}>
                {tonight ? tonight.name : plan ? 'Nothing planned for dinner tonight. Open your plan.' : 'Pick a week of meals in one tap, then turn it into one grocery list with deals near you.'}
              </Body>
            </View>
            <Feather name="chevron-right" size={20} color={c.muted} />
          </Card>
        </Pressable>

        {data.styleRows.map((r) => <Shelf key={r.title} title={r.title} dishes={r.dishes} />)}
        <Shelf title="Weeknight, 30 min or less" dishes={data.quick} more={() => router.push({ pathname: '/browse', params: { quick: '1' } })} />
        <Shelf title={data.season.title} dishes={data.seasonal} />
        <Shelf title="Something sweet" dishes={data.sweets} more={() => router.push({ pathname: '/browse', params: { kind: 'dessert' } })} />
        <Shelf title="Snack time" dishes={data.snacks} more={() => router.push({ pathname: '/browse', params: { kind: 'snack' } })} />
      </ScrollView>
    </Screen>
  );
}
