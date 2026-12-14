// Weekly grocery-day reminder. Scheduled on the phone; nothing goes through a server.
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { WEEKDAYS } from './plan';

const TAG = 'mise-grocery-day';

// Cooking timers ring out loud even with Mise open; reminders stay quiet.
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
    content: { title: 'Plan next week', body: `Tomorrow is ${WEEKDAYS[groceryDay]}. Open Mise to plan your meals.`, data: { tag: TAG, open: '/plan' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: before + 1, hour: 19, minute: 0, channelId: 'reminders' },
  });
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Grocery day', body: 'Your list for the week is ready, with this week\'s deals near you.', data: { tag: TAG, open: '/list' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: groceryDay + 1, hour, minute: 0, channelId: 'reminders' },
  });
}
