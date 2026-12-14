import { Text, View } from 'react-native';
import { Chip, Segmented } from '@/components/ui';
import { RED_LEVELS, redFinal, type DonenessMode, type RedLevel } from '@/lib/doneness';
import { useApp, useTheme } from '@/lib/store';
import { F } from '@/lib/theme';

/** Health Canada or chef doneness, and the beef and lamb level. Shared by the recipe page and Settings. */
export default function DonenessPicker({ red = true, card = true }: { red?: boolean; card?: boolean }) {
  const c = useTheme();
  const { state, update } = useApp();
  const d = state.doneness;
  const set = (patch: Partial<typeof d>) => update((s) => ({ doneness: { ...s.doneness, ...patch } }));
  const final = redFinal(d);
  const note =
    d.mode === 'safe'
      ? "Health Canada's safe internal temperatures. Steaks and roasts can still be medium-rare (63°C)."
      : 'Temperatures restaurants cook to. Where that is below Health Canada\'s safe temperature, the step says so.';
  const levels = d.mode === 'safe' ? RED_LEVELS.filter((l) => l.id !== 'rare') : RED_LEVELS;
  return (
    <View style={card ? { gap: 10, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface } : { gap: 10 }}>
      {card ? <Text style={{ fontFamily: F.label, fontSize: 12, letterSpacing: 1.2, color: c.muted }}>DONENESS</Text> : null}
      <Segmented<DonenessMode> options={[{ id: 'safe', label: 'Health Canada' }, { id: 'chef', label: "Chef's" }]} value={d.mode} onChange={(mode) => set({ mode })} />
      <Text style={{ fontFamily: F.body, fontSize: 14, lineHeight: 20, color: c.muted }}>{note}</Text>
      {red ? (
        <>
          <Text style={{ fontFamily: F.bodySemi, fontSize: 14, color: c.text }}>{`Beef and lamb: ${final.label}, ${final.temp}°C`}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {levels.map((l) => (
              <Chip key={l.id} label={l.label} on={(d.mode === 'safe' && d.red === 'rare' ? 'medium-rare' : d.red) === l.id} onPress={() => set({ red: l.id as RedLevel })} />
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}
