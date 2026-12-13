// Colours and type for both modes. Dark = NXT Studio Kit (slate + cyan),
// light = warm off-white + tomato. Picked by Jakobe on the design canvas.

export type Palette = {
  dark: boolean;
  bg: string;
  surface: string;
  field: string;
  line: string;
  text: string;
  body: string;
  muted: string;
  accent: string;
  onAccent: string;
  link: string;
  money: string;
  nav: string;
  navLine: string;
  accentSoft: string;
  /** Selected chip / tab: accentSoft fill + this border + selText label (kit rule). */
  selLine: string;
  selText: string;
  danger: string;
  check: string;
  onCheck: string;
  aisle: Record<string, string>;
};

export const palettes: Record<'dark' | 'light', Palette> = {
  // Values follow nxt-md THEME.md: cyan #34c9e8 (+ text tint #8fe3f5), lime
  // #84cc16 for confirm/positive, red #f5556d, amber #f5a524, cyan selection fill.
  dark: {
    dark: true,
    bg: '#141A20',
    surface: '#1C232C',
    field: '#10151A',
    line: '#2A3440',
    text: '#F2F4F7',
    body: '#D6DDE5',
    muted: '#97A3B2',
    accent: '#34C9E8',
    onAccent: '#04222B',
    link: '#8FE3F5',
    money: '#84CC16',
    nav: '#0F1419',
    navLine: '#212A33',
    accentSoft: '#13303B',
    selLine: 'rgba(52,201,232,0.6)',
    selText: '#8FE3F5',
    danger: '#F5556D',
    check: '#84CC16',
    onCheck: '#0E1A04',
    aisle: { Meat: '#F5556D', Dairy: '#7FB2F5', Produce: '#84CC16', Bakery: '#E8B07A', Frozen: '#8FE3F5', Pantry: '#F5A524', Other: '#97A3B2' },
  },
  light: {
    dark: false,
    bg: '#F6F3EE',
    surface: '#FFFFFF',
    field: '#F0ECE5',
    line: '#E4DED5',
    text: '#1C1915',
    body: '#3A352F',
    muted: '#6B645B',
    accent: '#E8492A',
    onAccent: '#FFFFFF',
    link: '#C93A1E',
    money: '#23803A',
    nav: '#FFFFFF',
    navLine: '#E4DED5',
    accentSoft: '#FCE4DC',
    selLine: '#E8492A',
    selText: '#A8321A',
    danger: '#C62828',
    check: '#23803A',
    onCheck: '#FFFFFF',
    aisle: { Meat: '#D9603E', Dairy: '#3D7FD9', Produce: '#3E9A2E', Bakery: '#A8743A', Frozen: '#2A93AD', Pantry: '#C9921A', Other: '#8A8279' },
  },
};

/** Corner radii. Chips, tags and segments stay tight like the kit's chips. */
export const R = { tag: 6, chip: 8, button: 12, card: 14, hero: 18 } as const;

export const F = {
  display: 'BarlowCondensed_700Bold',
  label: 'BarlowCondensed_600SemiBold',
  body: 'DMSans_400Regular',
  bodyMedium: 'DMSans_500Medium',
  bodySemi: 'DMSans_600SemiBold',
} as const;
