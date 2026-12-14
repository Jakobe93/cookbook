import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Chip, Label, Segmented } from '@/components/ui';
import { getDish, type Dish } from '@/lib/library';
import { dayLabel, emptyWeek, nextWeek, planFor, putPlan, setSlot, today, weekStart } from '@/lib/plan';
import { useApp, useTheme, type Slot } from '@/lib/store';
import { F, R } from '@/lib/theme';

type Target = Slot | 'side';

/** Which slots a dish can go in: meals by their meal types, sides next to a dinner, the rest as snacks. */
function targetsFor(d: Dish): { id: Target; label: string }[] {
  if (d.kind === 'side') return [{ id: 'side', label: 'With dinner' }];
  if (d.kind !== 'meal') return [{ id: 'snack', label: 'Snack' }];
  const all: { id: Target; label: string; type: string }[] = [
    { id: 'breakfast', label: 'Breakfast', type: 'Breakfast' },
    { id: 'lunch', label: 'Lunch', type: 'Lunch' },
    { id: 'dinner', label: 'Dinner', type: 'Dinner' },
  ];
  const fits = all.filter((t) => d.mealTypes.includes(t.type));
  return (fits.length ? fits : all).map(({ id, label }) => ({ id, label }));
}

/** Bottom sheet: put this dish on a day of this week or next. */
export default function AddToPlan({ dish, visible, onClose, onAdded }: { dish: Dish; visible: boolean; onClose: () => void; onAdded: (msg: string) => void }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { state, update } = useApp();
  const s = state.planSettings;
  const current = weekStart(s.groceryDay);
  const [which, setWhich] = useState<'this' | 'next'>('this');
  const start = which === 'this' ? current : nextWeek(current);
  const plan = planFor(state.plans, start) ?? emptyWeek(start);
  const targets = targetsFor(dish);

  const add = (dayIndex: number, t: Target) => {
    const next =
      t === 'side'
        ? setSlot(plan, dayIndex, 'dinner', { side: dish.id })
        : setSlot(plan, dayIndex, t, { dish: dish.id, locked: true });
    update((st) => ({ plans: putPlan(st.plans, next, current) }));
    const label = targets.find((x) => x.id === t)?.label.toLowerCase() ?? t;
    onAdded(`Added to ${dayLabel(plan.days[dayIndex].date)} ${t === 'side' ? 'dinner as a side' : label}`);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable onPress={onClose} accessibilityLabel="Close" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' }} />
      <View style={{ maxHeight: '80%', backgroundColor: c.bg, borderTopLeftRadius: R.hero, borderTopRightRadius: R.hero, paddingTop: 10, paddingBottom: insets.bottom + 12 }}>
        <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.line, marginBottom: 10 }} />
        <View style={{ paddingHorizontal: 20, gap: 10, paddingBottom: 8 }}>
          <Text style={{ fontFamily: F.display, fontSize: 26, color: c.text }}>ADD TO YOUR WEEK</Text>
          <Text numberOfLines={1} style={{ fontFamily: F.body, fontSize: 14, color: c.muted }}>{dish.name}</Text>
          <Segmented<'this' | 'next'> options={[{ id: 'this', label: 'This week' }, { id: 'next', label: 'Next week' }]} value={which} onChange={setWhich} />
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 8, gap: 10 }}>
          {plan.days.map((day, i) => {
            if (day.date < today()) return null;
            const planned = (['breakfast', 'lunch', 'dinner', 'snack'] as Slot[])
              .filter((x) => day.meals[x])
              .map((x) => `${x[0].toUpperCase()}${x.slice(1)}: ${getDish(day.meals[x]!)?.name ?? ''}`);
            return (
              <View key={day.date} style={{ gap: 6, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.line }}>
                <Label>{dayLabel(day.date)}</Label>
                {planned.length ? <Text numberOfLines={2} style={{ fontFamily: F.body, fontSize: 12, color: c.muted }}>{planned.join(' · ')}</Text> : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {targets.map((t) => {
                    const noDinner = t.id === 'side' && !day.meals.dinner;
                    const taken = t.id === 'side' ? day.side === dish.id : day.meals[t.id as Slot] === dish.id;
                    return <Chip key={t.id} label={noDinner ? 'No dinner yet' : t.label} on={taken} onPress={noDinner ? undefined : () => add(i, t.id)} icon={taken ? 'check' : 'plus'} />;
                  })}
                </View>
              </View>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}
