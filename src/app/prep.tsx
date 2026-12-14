import Feather from '@expo/vector-icons/Feather';
import { router } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Body, Button, Card, IconButton, Label, Screen } from '@/components/ui';
import { allJobs } from '@/lib/getAhead';
import { getDish } from '@/lib/library';
import { WEEKDAYS, parseDay } from '@/lib/plan';
import { momentTitle, moments, type Job } from '@/lib/prep';
import { useApp, useTheme } from '@/lib/store';
import { F } from '@/lib/theme';

const time = (t: number) => new Date(t).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' });
const day = (t: number) => new Date(t).toLocaleDateString('en-CA', { weekday: 'long', month: 'short', day: 'numeric' });
const SLOT_WORD: Record<string, string> = { breakfast: 'breakfast', lunch: 'lunch', dinner: 'dinner', snack: 'snack' };

function JobRow({ job, done, onToggle }: { job: Job; done: boolean; onToggle: () => void }) {
  const c = useTheme();
  const dish = getDish(job.dish);
  const forWhen = `For ${WEEKDAYS[parseDay(job.date).getDay()]}'s ${SLOT_WORD[job.slot] ?? 'meal'}${dish ? ` · ${dish.name}` : ''}`;
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.line }}>
      <Pressable onPress={onToggle} accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={job.text} hitSlop={8}
        style={{ width: 26, height: 26, borderRadius: 7, borderWidth: 2, borderColor: done ? c.accent : c.muted, backgroundColor: done ? c.accent : 'transparent', alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
        {done ? <Feather name="check" size={16} color={c.onAccent} /> : null}
      </Pressable>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ fontFamily: F.bodyMedium, fontSize: 15, color: done ? c.muted : c.text, textDecorationLine: done ? 'line-through' : 'none' }}>{job.text}</Text>
        <Pressable onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: job.dish } })} accessibilityRole="link" hitSlop={4}>
          <Text style={{ fontFamily: F.body, fontSize: 12, color: c.link }}>{forWhen}</Text>
        </Pressable>
        {!job.fits && !done ? (
          <Text style={{ fontFamily: F.body, fontSize: 13, color: c.danger }}>
            {job.kind === 'thaw' ? 'There isn\'t a time you\'re home that gives it long enough. Do it as early as you can.' : 'This is the closest time you\'re home; it\'s a little outside the ideal window.'}
          </Text>
        ) : null}
        {job.quick && !done ? <Text style={{ fontFamily: F.body, fontSize: 13, color: c.muted }}>{job.quick}</Text> : null}
      </View>
    </View>
  );
}

export default function GetAhead() {
  const c = useTheme();
  const { state, update } = useApp();
  const now = Date.now();
  const r = state.routine;
  const done = new Set(state.prepDone);
  const jobs = allJobs(state, now).filter((j) => j.to > now - 6 * 36e5 || (j.kind === 'stash' && !done.has(j.id) && j.when > now - 864e5));
  const groups = moments(jobs);
  const open = jobs.filter((j) => !done.has(j.id)).length;

  const toggle = (job: Job) => update((st) => {
    const isDone = st.prepDone.includes(job.id);
    const prepDone = isDone ? st.prepDone.filter((x) => x !== job.id) : [...st.prepDone, job.id];
    // Freezing the extra portions puts them in the stash (and un-ticking takes them back out).
    let freezer = st.freezer;
    if (job.kind === 'stash' && job.servings) {
      freezer = isDone ? freezer.filter((f) => f.id !== job.id) : [...freezer, { id: job.id, dish: job.dish, servings: job.servings, at: Date.now() }];
    }
    // Keep the done list short: drop ids for weeks that are gone.
    const live = new Set(allJobs(st).map((j) => j.id));
    return { prepDone: prepDone.filter((x) => live.has(x)), freezer };
  });

  const changeStash = (id: string, by: number) => update((st) => ({
    freezer: st.freezer.map((f) => (f.id === id ? { ...f, servings: f.servings + by } : f)).filter((f) => f.servings > 0),
  }));

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 48, gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <IconButton icon="chevron-left" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/plan'))} />
          <Text style={{ flex: 1, fontFamily: F.display, fontSize: 28, lineHeight: 28, color: c.text }}>GET AHEAD</Text>
        </View>
        <Body style={{ fontSize: 14, color: c.muted }}>
          {`Thawing, marinating and chopping, timed to when you're home: before ${time(new Date(2000, 0, 1, 0, r.leave).getTime())}, after ${time(new Date(2000, 0, 1, 0, r.home).getTime())} and at ${time(new Date(2000, 0, 1, 0, r.evening).getTime())} on work days, with dinner at ${time(new Date(2000, 0, 1, 0, r.dinner).getTime())}. Meat is ${r.meat === 'fresh' ? 'bought fresh each week' : 'kept in the freezer'}.`}
        </Body>
        <Pressable onPress={() => router.push('/settings')} accessibilityRole="link" hitSlop={6}>
          <Text style={{ fontFamily: F.body, fontSize: 13, color: c.link }}>Change your routine in Settings</Text>
        </Pressable>

        {!groups.length ? (
          <Card style={{ padding: 16, gap: 12 }}>
            <Body style={{ color: c.muted }}>
              {state.plans.length ? 'Nothing to get ahead on for the meals you have planned.' : 'Plan your week and the jobs that need doing ahead show up here, each at a time you\'re home.'}
            </Body>
            {!state.plans.length ? <Button label="Plan my week" icon="calendar" onPress={() => router.push('/plan')} /> : null}
          </Card>
        ) : (
          <Label style={{ fontSize: 12 }}>{open ? `${open} ${open === 1 ? 'job' : 'jobs'} to do` : 'All done'}</Label>
        )}

        {groups.map(({ when, jobs: list }) => {
          const title = momentTitle(when, list, r, now);
          const past = when < now;
          return (
            <Card key={when} style={{ padding: 14, paddingBottom: 4, borderColor: title === 'Prep Day' ? c.accent : c.line }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, paddingBottom: 6 }}>
                <Text style={{ fontFamily: F.display, fontSize: 20, color: past ? c.muted : c.text }}>{title.toUpperCase()}</Text>
                <Text style={{ fontFamily: F.body, fontSize: 13, color: c.muted }}>{`${day(when)}, ${time(when)}`}</Text>
              </View>
              {title === 'Prep Day' ? (
                <Body style={{ fontSize: 13, color: c.muted, paddingBottom: 8 }}>After the groceries are in: do these together and the week&apos;s dinners start half done.</Body>
              ) : null}
              {list.map((j) => <JobRow key={j.id} job={j} done={done.has(j.id)} onToggle={() => toggle(j)} />)}
            </Card>
          );
        })}

        <Card style={{ padding: 14, gap: 8 }}>
          <Text style={{ fontFamily: F.display, fontSize: 20, color: c.text }}>FREEZER STASH</Text>
          <Body style={{ fontSize: 13, color: c.muted }}>
            {state.routine.busyDays.length
              ? 'On your busy nights the planner serves these first, and reminds you to move one to the fridge the day before.'
              : 'Cooked meals you froze. Mark busy nights in Settings and the planner serves these on those nights.'}
          </Body>
          {!state.freezer.length ? (
            <Body style={{ fontSize: 14, color: c.muted }}>Empty. Use &quot;Double it and freeze half&quot; on a planned dinner, or add one from a recipe page.</Body>
          ) : null}
          {state.freezer.map((f) => (
            <View key={f.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}>
              <Pressable onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: f.dish } })} accessibilityRole="link" style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ fontFamily: F.bodyMedium, fontSize: 15, color: c.text }}>{getDish(f.dish)?.name ?? f.dish}</Text>
                <Text style={{ fontFamily: F.body, fontSize: 12, color: c.muted }}>
                  {`${f.servings} ${f.servings === 1 ? 'serving' : 'servings'} · frozen ${new Date(f.at).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}`}
                </Text>
              </Pressable>
              <IconButton icon="minus" label="One serving less" onPress={() => changeStash(f.id, -1)} />
              <IconButton icon="plus" label="One serving more" onPress={() => changeStash(f.id, 1)} />
            </View>
          ))}
        </Card>
      </ScrollView>
    </Screen>
  );
}
