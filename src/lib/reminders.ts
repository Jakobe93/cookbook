// Weekly grocery-day reminder. Scheduled on the phone; nothing goes through a server.
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { WEEKDAYS } from './plan';
import { momentTitle, moments, type Job, type Routine } from './prep';

const TAG = 'mise-grocery-day';

// Cooking timers ring out loud even with ReadyMade open; reminders stay quiet.
Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    const timer = n.request.content.data?.tag === 'mise-timer';
    return { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: timer, shouldSetBadge: false };
  },
});

/** Asks for permission if needed. Returns false if the user said no. */
export async function allowReminders() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('reminders', {
      name: 'Grocery day',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const now = await Notifications.getPermissionsAsync();
  if (now.granted) return true;
  if (!now.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Replaces any earlier reminder. Pass on=false to just cancel it. */
export async function scheduleGroceryReminder(on: boolean, groceryDay: number, hour: number) {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(all.filter((n) => n.content.data?.tag === TAG).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  if (!on) return;
  // The evening before: plan the week. Grocery day morning: the list is ready.
  const before = (groceryDay + 6) % 7;
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Plan next week', body: `Tomorrow is ${WEEKDAYS[groceryDay]}. Open ReadyMade to plan your meals.`, data: { tag: TAG, open: '/plan' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: before + 1, hour: 19, minute: 0, channelId: 'reminders' },
  });
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Grocery day', body: 'Your list for the week is ready, with this week\'s deals near you.', data: { tag: TAG, open: '/list' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: groceryDay + 1, hour, minute: 0, channelId: 'reminders' },
  });
}

// ---------------------------------------------------------------- get-ahead reminders

const PREP = 'mise-prep';

/** Replaces every prep reminder with one per moment in `jobs` (prep.ts), over the next 8 days. Also a
 *  check on the day for each thaw, with what to do if it was missed. Never asks for permission itself. */
export async function schedulePrep(jobs: Job[], r: Routine, now = Date.now()) {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(all.filter((n) => n.content.data?.tag === PREP).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  if (!r.nudges || !(await Notifications.getPermissionsAsync()).granted) return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('prep', { name: 'Get ahead', importance: Notifications.AndroidImportance.DEFAULT });
  }
  const soon = jobs.filter((j) => j.when > now && j.when < now + 8 * 864e5);
  const notes: { when: number; title: string; body: string }[] = moments(soon).map(({ when, jobs: list }) => ({
    when,
    title: momentTitle(when, list, r, now),
    body: list.map((j) => j.text).join('\n'),
  }));
  // The day of: a nudge in case a thaw was missed, while there's still time for the quick way.
  for (const j of jobs.filter((x) => x.kind === 'thaw' && x.quick)) {
    const check = Math.max(j.to, j.cookAt - 3 * 36e5);
    if (check > now && check < now + 8 * 864e5) notes.push({ when: check, title: 'Is it thawed?', body: `${j.text.replace(/^Move the /, 'The ').replace(/ to the fridge.*/, '')} should be thawed by now. ${j.quick}` });
  }
  notes.sort((a, b) => a.when - b.when);
  for (const n of notes.slice(0, 40)) {
    await Notifications.scheduleNotificationAsync({
      content: { title: n.title, body: n.body, data: { tag: PREP, open: '/prep' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(n.when), channelId: 'prep' },
    });
  }
}

/** One reminder to start cooking, opening cook mode. Replaces any earlier one for the same dish. */
export async function remindStart(when: number, dishId: string, dishName: string) {
  if (!(await allowReminders())) return false;
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(all.filter((n) => n.content.data?.tag === 'mise-start' && n.content.data?.dish === dishId).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  await Notifications.scheduleNotificationAsync({
    content: { title: `Time to start ${dishName}`, body: 'Start now and everything is ready together.', data: { tag: 'mise-start', dish: dishId, open: `/cook/${dishId}` } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(when), channelId: 'reminders' },
  });
  return true;
}
