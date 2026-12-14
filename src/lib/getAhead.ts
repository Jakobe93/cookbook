// The prep jobs for the weeks that are planned, from the app state. Shared by the Plan tab, the
// Get ahead screen and the reminders.
import { plannedCooking, weekStart } from './plan';
import { at, schedule, type Job } from './prep';
import type { AppState, WeekPlan } from './store';

/** When the groceries get home on a plan's grocery day: two hours after the grocery-day reminder. */
export const shopTime = (plan: WeekPlan, reminderHour: number) => at(plan.start, Math.min(reminderHour + 2, 20) * 60);

type St = Pick<AppState, 'plans' | 'planSettings' | 'prefs' | 'routine' | 'prepDone'>;

export function allJobs(st: St, now = Date.now()): Job[] {
  const current = weekStart(st.planSettings.groceryDay, new Date(now));
  return st.plans
    .filter((p) => p.start >= current)
    .flatMap((p) => {
      // A side is made alongside dinner, so its jobs count back from dinner time.
      const cooking = plannedCooking(p, st.planSettings, st.prefs.household).map((c) => ({ ...c, slot: c.slot === 'side' ? 'dinner' : c.slot }));
      return schedule(cooking, st.routine, shopTime(p, st.planSettings.reminderHour));
    });
}

/** Jobs still worth showing: not ticked off and not long past. */
export function openJobs(st: St, now = Date.now()) {
  const done = new Set(st.prepDone);
  return allJobs(st, now).filter((j) => !done.has(j.id) && j.to > now - 6 * 36e5);
}

/** Freezer servings not already promised to a planned night. */
export function stashLeft(st: Pick<AppState, 'freezer' | 'plans' | 'prefs'>, except?: string) {
  const left = new Map<string, number>();
  for (const f of st.freezer) left.set(f.dish, (left.get(f.dish) ?? 0) + f.servings);
  for (const p of st.plans) {
    if (p.start === except) continue;
    for (const d of p.days) for (const slot of d.frozen ?? []) {
      if (d.settled) continue;
      const id = d.meals[slot];
      if (id) left.set(id, (left.get(id) ?? 0) - st.prefs.household);
    }
  }
  return [...left].filter(([, n]) => n > 0).map(([dish, servings]) => ({ dish, servings }));
}
