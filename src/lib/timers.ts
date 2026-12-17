// Cook-mode timers. Each one is a local notification scheduled for the moment it ends,
// so it rings even if the phone is locked or ReadyMade is closed.
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { CookTimer } from './store';

export const TIMER_TAG = 'mise-timer';
const CHANNEL = 'timers';

let channelReady = false;
async function ensureChannel() {
  if (Platform.OS !== 'android' || channelReady) return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Cooking timers',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'default',
    vibrationPattern: [0, 600, 300, 600, 300, 600],
    audioAttributes: { usage: Notifications.AndroidAudioUsage.ALARM, contentType: Notifications.AndroidAudioContentType.SONIFICATION },
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
  channelReady = true;
}

/** False if notifications are off: the timer still counts down on screen, but can't ring when ReadyMade is closed. */
export async function canRing() {
  const now = await Notifications.getPermissionsAsync();
  if (now.granted) return true;
  if (!now.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Android 12+ only rings exactly on time with the "Alarms and reminders" permission. */
export async function exactAlarmsAllowed() {
  if (Platform.OS !== 'android') return true;
  try {
    return (await Notifications.getExactAlarmPermissionsAsync()).granted;
  } catch {
    return true;
  }
}

export async function askExactAlarms() {
  try {
    return (await Notifications.requestExactAlarmPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

export async function startTimer(dish: { id: string; name: string }, label: string, minutes: number, now = Date.now()): Promise<CookTimer> {
  const endsAt = now + Math.round(minutes * 60) * 1000;
  const timer: CookTimer = { id: `${dish.id}-${now}`, dish: dish.id, label, endsAt };
  try {
    if (await canRing()) {
      await ensureChannel();
      timer.notif = await Notifications.scheduleNotificationAsync({
        content: {
          title: `Timer done: ${label}`,
          body: dish.name,
          sound: 'default',
          priority: Notifications.AndroidNotificationPriority.MAX,
          data: { tag: TIMER_TAG, open: `/cook/${dish.id}` },
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: endsAt, channelId: CHANNEL, delivery: 'alarmClock' },
      });
    }
  } catch {
    // The on-screen countdown still works without the notification.
  }
  return timer;
}

export async function cancelTimer(t: CookTimer) {
  if (t.notif) await Notifications.cancelScheduledNotificationAsync(t.notif).catch(() => {});
}

/** Moves a timer's end and reschedules its notification. */
export async function extendTimer(t: CookTimer, dishName: string, minutes: number): Promise<CookTimer> {
  await cancelTimer(t);
  const left = Math.max(0, t.endsAt - Date.now()) / 60000;
  const next = await startTimer({ id: t.dish, name: dishName }, t.label, left + minutes);
  return { ...next, id: t.id };
}

export { clock } from './clock';
