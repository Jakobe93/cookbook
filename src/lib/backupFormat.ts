// The backup file format, kept apart from the file and share-sheet code so it can be tested.
import type { AppState } from './store';

const KIND = 'mise-backup';

export type Backup = { made: string; state: Partial<AppState>; summary: string };

/** Running timers and the update-check clock belong to this phone, not the backup. */
export function makeBackup(state: AppState, now = new Date()) {
  const { timers: _timers, lastUpdateCheck: _check, ...keep } = state;
  return JSON.stringify({ kind: KIND, version: 1, made: now.toISOString(), state: keep });
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function summarize(s: Partial<AppState>) {
  const bits = [
    s.saved?.length ? plural(s.saved.length, 'saved recipe') : '',
    s.custom?.length ? plural(s.custom.length, 'imported recipe') : '',
    s.plans?.length ? plural(s.plans.length, 'week plan') : '',
    s.list?.length ? plural(s.list.length, 'list item') : '',
    s.pantry?.length ? plural(s.pantry.length, 'pantry item') : '',
    s.cooked?.length ? plural(s.cooked.length, 'cooked log entry', 'cooked log entries') : '',
    s.freezer?.length ? plural(s.freezer.length, 'freezer stash meal') : '',
  ].filter(Boolean);
  return bits.length ? bits.join(', ') : 'settings only';
}

/** Throws an Error with a message fit to show the user. */
export function readBackup(text: string): Backup {
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That file isn't a ReadyMade backup (it couldn't be read).");
  }
  if (data?.kind !== KIND || typeof data.state !== 'object' || !data.state) throw new Error("That file isn't a ReadyMade backup.");
  const s = data.state;
  const arrays = ['saved', 'list', 'plans', 'custom', 'pantry', 'cooked', 'stores', 'hiddenStores', 'freezer', 'prepDone', 'leftovers'];
  const objects = ['prefs', 'planSettings', 'ratings', 'notes', 'routine', 'doneness'];
  for (const k of arrays) if (k in s && !Array.isArray(s[k])) throw new Error('That backup is damaged and can\'t be restored.');
  for (const k of objects) if (k in s && (typeof s[k] !== 'object' || s[k] === null || Array.isArray(s[k]))) throw new Error('That backup is damaged and can\'t be restored.');
  if (Array.isArray(s.custom) && s.custom.some((c: any) => !c?.dish?.id || !Array.isArray(c?.recipe?.ingredients))) {
    throw new Error('That backup is damaged and can\'t be restored.');
  }
  return { made: String(data.made ?? ''), state: s, summary: summarize(s) };
}

