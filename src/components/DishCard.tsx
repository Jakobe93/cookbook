import Feather from '@expo/vector-icons/Feather';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import DishArt from './DishArt';
import { minutesLabel, money, type Dish } from '@/lib/library';
import { describe } from '@/lib/recipes';
import { useTheme } from '@/lib/store';
import { F, R } from '@/lib/theme';

const open = (d: Dish) => router.push({ pathname: '/recipe/[id]', params: { id: d.id } });

function Tag({ text }: { text: string }) {
  return (
    <View style={{ position: 'absolute', left: 8, top: 8, backgroundColor: 'rgba(10,10,12,0.72)', borderRadius: R.tag, paddingHorizontal: 7, paddingVertical: 3 }}>
      <Text style={{ fontFamily: F.display, fontSize: 12, letterSpacing: 1, color: '#FFFFFF', textTransform: 'uppercase' }}>{text}</Text>
    </View>
  );
}

/** Small card for horizontal rows. */
export function DishTile({ dish, width = 158 }: { dish: Dish; width?: number }) {
  const c = useTheme();
  return (
    <Pressable onPress={() => open(dish)} accessibilityRole="button" accessibilityLabel={dish.name}
      style={({ pressed }) => ({ width, backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: R.card, overflow: 'hidden', opacity: pressed ? 0.85 : 1 })}>
      <View style={{ height: 112 }}>
        <DishArt dish={dish} />
        <Tag text={dish.group} />
      </View>
      <View style={{ padding: 10, gap: 4 }}>
        <Text numberOfLines={2} style={{ fontFamily: F.display, fontSize: 18, lineHeight: 19, color: c.text }}>{dish.name}</Text>
        <Text style={{ fontFamily: F.body, fontSize: 12, color: c.muted }}>
          {minutesLabel(dish.minutes)}{dish.cost ? <> · <Text style={{ color: c.money, fontFamily: F.bodySemi }}>~{money(dish.cost)}</Text> ea</> : null}
        </Text>
      </View>
    </Pressable>
  );
}

/** Full-width row for lists. */
export function DishRow({ dish, saved }: { dish: Dish; saved?: boolean }) {
  const c = useTheme();
  const about = describe(dish.id);
  return (
    <Pressable onPress={() => open(dish)} accessibilityRole="button" accessibilityLabel={dish.name}
      style={({ pressed }) => ({ flexDirection: 'row', gap: 12, padding: 10, backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: R.card, opacity: pressed ? 0.85 : 1 })}>
      <View style={{ width: 84, height: 72, borderRadius: R.chip, overflow: 'hidden' }}>
        <DishArt dish={dish} size="thumb" />
      </View>
      <View style={{ flex: 1, gap: 3, justifyContent: 'center' }}>
        <Text numberOfLines={2} style={{ fontFamily: F.display, fontSize: 18, lineHeight: 19, color: c.text }}>{dish.name}</Text>
        {about ? <Text numberOfLines={1} style={{ fontFamily: F.body, fontSize: 13, color: c.body }}>{about}</Text> : null}
        <Text numberOfLines={1} style={{ fontFamily: F.body, fontSize: 12, color: c.muted }}>
          {minutesLabel(dish.minutes)} · {dish.cuisine}{dish.cost ? <> · <Text style={{ color: c.money, fontFamily: F.bodySemi }}>~{money(dish.cost)}</Text>/serving</> : null}
        </Text>
      </View>
      {saved ? <Feather name="bookmark" size={18} color={c.link} style={{ alignSelf: 'center' }} /> : null}
    </Pressable>
  );
}

/** Big pick card for the home screen. */
export function HeroCard({ dish, eyebrow }: { dish: Dish; eyebrow: string }) {
  const c = useTheme();
  return (
    <Pressable onPress={() => open(dish)} accessibilityRole="button" accessibilityLabel={`${eyebrow}: ${dish.name}`}
      style={({ pressed }) => ({ height: 240, borderRadius: R.hero, overflow: 'hidden', opacity: pressed ? 0.9 : 1 })}>
      <DishArt dish={dish} size="hero" />
      {/* Scrim: fades in so the text always sits on dark, with no hard edge across the plate. */}
      <Svg style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }} width="100%" height={170}>
        <Defs>
          <LinearGradient id="heroScrim" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#0A0A0C" stopOpacity={0} />
            <Stop offset="0.45" stopColor="#0A0A0C" stopOpacity={0.62} />
            <Stop offset="1" stopColor="#0A0A0C" stopOpacity={0.86} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#heroScrim)" />
      </Svg>
      <Tag text={dish.group} />
      {dish.cost ? (
        <View style={{ position: 'absolute', right: 12, top: 12, backgroundColor: 'rgba(10,10,12,0.72)', borderRadius: R.tag, paddingHorizontal: 8, paddingVertical: 3 }}>
          <Text style={{ fontFamily: F.display, fontSize: 13, letterSpacing: 1, color: '#A3E635' }}>~{money(dish.cost)} / SERVING</Text>
        </View>
      ) : null}
      <View style={{ position: 'absolute', left: 16, right: 16, bottom: 14, gap: 4 }}>
        <Text style={{ fontFamily: F.label, fontSize: 13, letterSpacing: 1.6, color: '#E8E4DE' }}>{eyebrow.toUpperCase()}</Text>
        <Text numberOfLines={2} style={{ fontFamily: F.display, fontSize: 32, lineHeight: 31, color: '#FFFFFF', textTransform: 'uppercase' }}>{dish.name}</Text>
        <Text style={{ fontFamily: F.body, fontSize: 13, color: '#E8E4DE' }}>
          {minutesLabel(dish.minutes)} · {dish.cuisine}{dish.tags.length ? ` · ${dish.tags.slice(0, 2).join(', ')}` : ''}
        </Text>
      </View>
    </Pressable>
  );
}
