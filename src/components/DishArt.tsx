import { useMemo, useState } from 'react';
import { Image } from 'react-native';
import Svg, { Circle, Defs, Ellipse, RadialGradient, Rect, Stop } from 'react-native-svg';

// 'thumb' is the small square crop in list rows: plate only, nothing at the edges to get cut off.
import type { Dish } from '@/lib/library';
import { photos } from '@/data/photos';

// Shows the dish's photo when it has one (src/data/photos.ts, from scripts/fetch-photos.mjs).
// Otherwise falls back to drawn art: a top-down plate whose colours come from the dish,
// so every card looks different and the same dish always looks the same.

const FOOD: Record<string, [string, string]> = {
  chicken: ['#F2B45E', '#C9772F'],
  beef: ['#B5563A', '#6E2C1C'],
  pork: ['#E9A07E', '#B05F45'],
  fish: ['#F4A38A', '#D0674F'],
  lamb: ['#C46B4E', '#7D3523'],
  plant: ['#8FCB5E', '#4E8A31'],
  egg: ['#FFE08A', '#E8B53B'],
  dessert: ['#F3C1D1', '#B9567A'],
  chocolate: ['#8A5A3C', '#4A2C1A'],
  drink: ['#9FD8F0', '#3C8FB8'],
  side: ['#E8D08A', '#A6872E'],
  snack: ['#F2C14E', '#C98A1E'],
};

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function foodKey(d: Dish): keyof typeof FOOD {
  const n = d.name.toLowerCase();
  if (d.kind === 'drink') return 'drink';
  if (d.kind === 'dessert') return /chocolate|brownie|fudge|mocha|truffle|cocoa/.test(n) ? 'chocolate' : 'dessert';
  if (d.kind === 'side') return /salad|green|bean|asparagus|broccoli|spinach|bok choy|cucumber/.test(n) ? 'plant' : 'side';
  if (d.kind === 'snack') return 'snack';
  const p = d.protein.toLowerCase();
  if (/chicken|turkey|hen|duck/.test(p)) return 'chicken';
  if (/beef|veal|venison/.test(p)) return 'beef';
  if (/pork|ham|pepperoni|deli|hot dog/.test(p)) return 'pork';
  if (/lamb/.test(p)) return 'lamb';
  if (/egg/.test(p)) return 'egg';
  if (/salmon|cod|trout|fish|tuna|shrimp|crab|lobster|scallop|mussel|clam|octopus|sardine|seafood|char|bass|haddock|tilapia|walleye|halibut|swordfish|catfish/.test(p)) return 'fish';
  return 'plant';
}

type Props = { dish: Dish; size?: 'thumb' | 'card' | 'hero' };

export default function DishArt({ dish, size = 'card' }: Props) {
  const photo = photos[dish.id];
  // A hosted photo that can't load (offline before it was ever seen) falls back to the drawn plate.
  const [failedId, setFailedId] = useState<string | null>(null);
  const failed = failedId === dish.id;
  if (dish.image) {
    return <Image source={{ uri: dish.image }} resizeMode="cover" fadeDuration={150} accessibilityIgnoresInvertColors style={{ width: '100%', height: '100%', backgroundColor: '#1E1C1A' }} />;
  }
  if (photo && !failed) {
    return <Image source={photo.src} onError={() => setFailedId(dish.id)} resizeMode="cover" fadeDuration={150} accessibilityIgnoresInvertColors style={{ width: '100%', height: '100%', backgroundColor: '#1E1C1A' }} />;
  }
  return <PlateArt dish={dish} size={size} />;
}

function PlateArt({ dish, size = 'card' }: Props) {
  const art = useMemo(() => {
    const h = hash(dish.id);
    const [light, dark] = FOOD[foodKey(dish)];
    const bgHue = h % 40;
    const bits = Array.from({ length: 7 }, (_, i) => {
      const a = ((h >> (i * 3)) % 360) * (Math.PI / 180);
      const r = 18 + ((h >> (i * 2)) % 22);
      return { x: 120 + Math.cos(a) * r, y: 75 + Math.sin(a) * r * 0.9, s: 5 + ((h >> i) % 6) };
    });
    const garnish = ['#6FAE48', '#FFF1DE', '#4E8A31'][h % 3];
    return { light, dark, bgHue, bits, garnish, side: (h >> 5) % 2 === 0 };
  }, [dish]);

  const id = `g${dish.id.replace(/[^a-z0-9]/g, '')}${size}`;
  return (
    <Svg width="100%" height="100%" viewBox="0 0 240 150" preserveAspectRatio="xMidYMid slice">
      <Defs>
        <RadialGradient id={`${id}bg`} cx="60%" cy="45%" r="80%">
          <Stop offset="0" stopColor={`hsl(${20 + art.bgHue}, 32%, 24%)`} />
          <Stop offset="1" stopColor={`hsl(${20 + art.bgHue}, 30%, 9%)`} />
        </RadialGradient>
        <RadialGradient id={`${id}food`} cx="42%" cy="38%" r="70%">
          <Stop offset="0" stopColor={art.light} />
          <Stop offset="1" stopColor={art.dark} />
        </RadialGradient>
      </Defs>
      <Rect width="240" height="150" fill={`url(#${id}bg)`} />
      {/* A side in the bottom-left corner, clear of the tag (top-left) and the price (top-right). */}
      {size === 'thumb' ? null : art.side ? (
        <Ellipse cx="50" cy="122" rx="28" ry="16" fill="#E6BE85" opacity={0.92} />
      ) : (
        <>
          <Circle cx="48" cy="118" r="21" fill="#ECE5DA" />
          <Circle cx="48" cy="118" r="14" fill={art.garnish} opacity={0.85} />
        </>
      )}
      <Circle cx="126" cy="80" r="64" fill="#000" opacity={0.35} />
      <Circle cx="120" cy="75" r="62" fill="#2E2C2A" />
      <Circle cx="120" cy="75" r="52" fill={`url(#${id}food)`} />
      {art.bits.map((b, i) => (
        <Circle key={i} cx={b.x} cy={b.y} r={b.s} fill={i % 3 === 0 ? art.garnish : art.light} opacity={0.9} />
      ))}
    </Svg>
  );
}
