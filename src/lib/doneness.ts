// Doneness temperatures in recipe steps. Recipes write a token where the temperature goes and the
// viewer's setting decides what it says:
//   {red}      beef and lamb whole cuts: "57°C; it climbs to about 60°C, medium-rare, as it rests"
//   {red:N}    the pull temperature N°C below the chosen doneness (reverse sear, long roasts)
//   {redfinal} "about 63°C, medium-rare" (pairs with {red:N})
//   {pork}     whole cuts of pork
//   {duck}     duck breast
//   {venison}  venison and other game steaks
//   {fish}     salmon and trout
// "safe" follows Health Canada's safe internal temperatures; "chef" uses common restaurant
// doneness and adds a one-line note with Health Canada's number.
// https://www.canada.ca/en/health-canada/services/general-food-safety-tips/safe-internal-cooking-temperatures.html

export type DonenessMode = 'safe' | 'chef';
export type RedLevel = 'rare' | 'medium-rare' | 'medium' | 'medium-well' | 'well';
export type Doneness = { mode: DonenessMode; red: RedLevel };
export const defaultDoneness: Doneness = { mode: 'safe', red: 'medium-rare' };

export const RED_LEVELS: { id: RedLevel; label: string }[] = [
  { id: 'rare', label: 'Rare' },
  { id: 'medium-rare', label: 'Medium-rare' },
  { id: 'medium', label: 'Medium' },
  { id: 'medium-well', label: 'Medium-well' },
  { id: 'well', label: 'Well done' },
];

// Final temperatures after resting. Health Canada lists 63 (medium-rare), 71 (medium) and 77 (well done)
// for beef, veal and lamb steaks and roasts, so "safe" never goes below 63.
const RED_FINAL: Record<DonenessMode, Record<RedLevel, number>> = {
  safe: { rare: 63, 'medium-rare': 63, medium: 71, 'medium-well': 74, well: 77 },
  chef: { rare: 52, 'medium-rare': 57, medium: 63, 'medium-well': 68, well: 71 },
};
const SAFE = { pork: 71, duck: 74, venison: 74, fish: 70, red: 63 };
const CHEF = { pork: 63, duck: 57, venison: 57, fish: 52 };
const NOTE: Record<string, string> = {
  red: "Health Canada's safe temperature for beef and lamb is 63°C.",
  pork: "Rest it 3 minutes. Health Canada's safe temperature for pork is 71°C.",
  duck: "Health Canada's safe temperature for duck is 74°C.",
  venison: "Health Canada's safe temperature for venison is 74°C.",
  fish: "Health Canada's safe temperature for fish is 70°C.",
};

const TOKEN = /\{(red|redfinal|pork|duck|venison|fish)(?::(\d+))?\}/g;

export const hasDoneness = (text: string) => /\{(red|redfinal|pork|duck|venison|fish)(?::\d+)?\}/.test(text);
export const hasRed = (text: string) => /\{red(final)?(?::\d+)?\}/.test(text);

export function redFinal(d: Doneness) {
  const level = d.mode === 'safe' && d.red === 'rare' ? 'medium-rare' : d.red;
  return { temp: RED_FINAL[d.mode][level], label: RED_LEVELS.find((l) => l.id === level)!.label.toLowerCase() };
}

/** Replaces the tokens in one step's text, adding Health Canada's number when chef doneness is below it. */
export function fillDoneness(text: string, d: Doneness = defaultDoneness): string {
  if (!hasDoneness(text)) return text;
  const notes = new Set<string>();
  const red = redFinal(d);
  const out = text.replace(TOKEN, (_m, kind: string, n?: string) => {
    if (kind === 'red' || kind === 'redfinal') {
      if (d.mode === 'chef' && red.temp < SAFE.red) notes.add(NOTE.red);
      if (kind === 'redfinal') return `about ${red.temp}°C, ${red.label}`;
      if (n) return `${red.temp - Number(n)}°C`;
      return `${red.temp - 3}°C; it climbs to about ${red.temp}°C, ${red.label}, as it rests`;
    }
    const k = kind as keyof typeof CHEF;
    if (d.mode === 'chef') {
      notes.add(NOTE[k]);
      return `${CHEF[k]}°C`;
    }
    return `${SAFE[k]}°C`;
  });
  return notes.size ? `${out} ${[...notes].join(' ')}` : out;
}
