/** localStorage persistence with a version key and defensive loading. */
import type { Session, SessionCore } from '../session/session';
import { sanitizePrefs } from '../engine/preferences';
import { pick } from '../i18n';
import { initialState, type AppState } from './app';

/** The Chinese build keeps its own data (both builds share one origin on GitHub Pages). */
export const STORAGE_KEY = pick('adaptive-workout-planner:v1', 'adaptive-workout-planner:v1:zh');

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** Load saved state; anything missing or malformed falls back to defaults. */
export function loadState(storage: StorageLike | null = defaultStorage()): AppState {
  if (!storage) return initialState;
  let raw: string | null = null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return initialState;
  }
  if (!raw) return initialState;
  try {
    const saved = JSON.parse(raw) as Partial<AppState>;
    const state: AppState = {
      ...initialState,
      ...saved,
      templates: Array.isArray(saved.templates) ? saved.templates : [],
      overrides: saved.overrides && typeof saved.overrides === 'object' ? saved.overrides : {},
      swapPrefs: sanitizePrefs(saved.swapPrefs),
      learnedSessions: Array.isArray(saved.learnedSessions)
        ? saved.learnedSessions.filter((x): x is string => typeof x === 'string')
        : [],
    };
    const s = state.session;
    if (s && (!Array.isArray(s.exercises) || !Array.isArray(s.doneIds) || !Array.isArray(s.history))) {
      state.session = null;
    } else if (s) {
      // Sessions saved before library swaps existed lack these fields.
      const fill = <T extends Partial<SessionCore>>(c: T): T => ({
        ...c,
        extras: c.extras ?? [],
        replacements: c.replacements ?? {},
        rejectedSwaps: c.rejectedSwaps ?? {},
      });
      const session = { ...fill(s), history: s.history.map(fill) } as Session;
      if (s.prefs) session.prefs = sanitizePrefs(s.prefs);
      state.session = session;
    }
    // Land on the right screen after a refresh.
    if (state.session) state.screen = state.session.finishedAt === null ? 'workout' : 'summary';
    else if (state.screen === 'workout' || state.screen === 'summary') state.screen = state.draft ? 'review' : 'setup';
    else if (!state.draft && state.screen !== 'setup') state.screen = 'setup';
    return state;
  } catch {
    return initialState;
  }
}

export function saveState(state: AppState, storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or unavailable: the app keeps working in memory.
  }
}
