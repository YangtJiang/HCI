/** App-level state and a pure reducer. Time is passed in on actions so the reducer stays pure. */
import { CATALOG_BY_ID } from '../domain/catalog';
import { estimateMinutes } from '../domain/estimate';
import { normalizeName } from '../domain/match';
import { buildExercise, createWorkout, overrideKey, reparseWorkout, type MetaOverrides } from '../domain/parse';
import type { Exercise, ExerciseMeta, Priority, StrategyId, Workout } from '../domain/types';
import { EMPTY_PREFS, learnFromSession, type SwapPrefs } from '../engine/preferences';
import {
  alternateCurrent,
  completeCurrent,
  finishEarly,
  isFinished,
  restartSession,
  retryHeld,
  selectExercise,
  startSession,
  undo,
  type Session,
} from '../session/session';

export type Screen = 'setup' | 'review' | 'strategy' | 'priorities' | 'workout' | 'summary';

export interface AppState {
  screen: Screen;
  draftText: string;
  /** The workout being prepared (parsed from draftText). */
  draft: Workout | null;
  /** Recently used workouts, most recent first. */
  templates: Workout[];
  /** Metadata corrections remembered by exercise name. */
  overrides: MetaOverrides;
  /** The user's default strategy; null until they choose one. */
  strategy: StrategyId | null;
  timeLimit: number | null;
  session: Session | null;
  /** Swap preferences learned from past workouts. */
  swapPrefs: SwapPrefs;
  /** Ids of sessions already folded into swapPrefs (most recent last), so none counts twice. */
  learnedSessions: string[];
}

export const MAX_TEMPLATES = 6;
const MAX_LEARNED_IDS = 30;

export const initialState: AppState = {
  screen: 'setup',
  draftText: '',
  draft: null,
  templates: [],
  overrides: {},
  strategy: null,
  timeLimit: null,
  session: null,
  swapPrefs: EMPTY_PREFS,
  learnedSessions: [],
};

export type ExercisePatch = Partial<Pick<Exercise, 'name' | 'sets' | 'reps' | 'minutes' | keyof ExerciseMeta>>;

export type Action =
  | { type: 'setText'; text: string }
  | { type: 'parse'; now: number }
  | { type: 'openTemplate'; id: string }
  | { type: 'go'; screen: Screen }
  | { type: 'renameWorkout'; name: string }
  | { type: 'editExercise'; id: string; patch: ExercisePatch }
  | { type: 'resetExercise'; id: string }
  | { type: 'setPriority'; id: string; priority: Priority }
  | { type: 'setStrategy'; strategy: StrategyId }
  | { type: 'setTimeLimit'; minutes: number | null }
  | { type: 'start'; now: number }
  | { type: 'done'; now: number }
  | { type: 'alternate'; now: number }
  | { type: 'retry'; now: number }
  | { type: 'select'; id: string }
  | { type: 'undo' }
  | { type: 'finish'; now: number }
  | { type: 'restart'; now: number }
  | { type: 'newWorkout' }
  | { type: 'resetLearning' };

function updateDraftExercise(state: AppState, id: string, fn: (e: Exercise) => Exercise): AppState {
  if (!state.draft) return state;
  return { ...state, draft: { ...state.draft, exercises: state.draft.exercises.map((e) => (e.id === id ? fn(e) : e)) } };
}

function recomputeMinutes(e: Exercise): number {
  return estimateMinutes({
    sets: e.sets,
    reps: e.reps,
    fatigue: e.fatigue,
    movement: e.movement,
    defaultMinutes: e.catalogId ? CATALOG_BY_ID[e.catalogId]?.defaultMinutes : undefined,
  });
}

function withSession(state: AppState, session: Session): AppState {
  return { ...state, session, screen: isFinished(session) ? 'summary' : 'workout' };
}

/**
 * Fold a session into the learned preferences once it is over: when it finishes, or when it
 * is replaced (restart, new workout, a new start) without finishing.
 */
function learnTransition(prev: AppState, next: AppState): AppState {
  const candidates: Session[] = [];
  if (prev.session && next.session?.id !== prev.session.id) candidates.push(prev.session);
  if (next.session && isFinished(next.session)) candidates.push(next.session);
  let out = next;
  for (const s of candidates) {
    if (out.learnedSessions.includes(s.id)) continue;
    out = {
      ...out,
      swapPrefs: learnFromSession(out.swapPrefs, s),
      learnedSessions: [...out.learnedSessions, s.id].slice(-MAX_LEARNED_IDS),
    };
  }
  return out;
}

export function reducer(state: AppState, action: Action): AppState {
  const next = reduce(state, action);
  return next === state ? state : learnTransition(state, next);
}

function reduce(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'setText':
      return { ...state, draftText: action.text };

    case 'parse': {
      // Keep the existing draft (priorities, edits, id) when the text is a revision of it;
      // treat entirely different text as a new workout.
      const fresh = createWorkout(state.draftText, state.overrides, action.now);
      const prev = state.draft;
      const isRevision =
        prev && fresh.exercises.some((e) => prev.exercises.some((p) => normalizeName(p.name) === normalizeName(e.name)));
      const draft = prev && isRevision ? reparseWorkout(prev, state.draftText, state.overrides, action.now) : fresh;
      if (draft.exercises.length === 0) return state;
      return { ...state, draft, screen: 'review' };
    }

    case 'openTemplate': {
      const t = state.templates.find((x) => x.id === action.id);
      if (!t) return state;
      return { ...state, draft: structuredClone(t), draftText: t.text, screen: 'review' };
    }

    case 'go':
      return { ...state, screen: action.screen };

    case 'renameWorkout':
      return state.draft ? { ...state, draft: { ...state.draft, name: action.name } } : state;

    case 'editExercise': {
      const { patch } = action;
      let overrides = state.overrides;
      const next = updateDraftExercise(state, action.id, (e) => {
        const updated: Exercise = { ...e, ...patch, edited: { ...e.edited } };
        const metaChanged = (['movement', 'primary', 'secondary', 'fatigue'] as const).some((k) => k in patch);
        if (metaChanged) {
          updated.edited!.meta = true;
          const meta: ExerciseMeta = {
            movement: updated.movement,
            primary: updated.primary,
            secondary: updated.secondary,
            fatigue: updated.fatigue,
          };
          overrides = { ...overrides, [overrideKey(updated.name)]: meta };
        }
        if ('name' in patch) updated.edited!.name = true;
        if ('minutes' in patch) updated.edited!.minutes = true;
        else if (!updated.edited!.minutes && ('sets' in patch || 'reps' in patch || 'fatigue' in patch || 'movement' in patch)) {
          updated.minutes = recomputeMinutes(updated);
        }
        return updated;
      });
      return { ...next, overrides };
    }

    case 'resetExercise': {
      if (!state.draft) return state;
      const e = state.draft.exercises.find((x) => x.id === action.id);
      if (!e) return state;
      const overrides = { ...state.overrides };
      delete overrides[overrideKey(e.name)];
      const fresh = buildExercise({ name: e.name, sets: e.sets, reps: e.reps, durationMinutes: null }, e.position, overrides);
      return updateDraftExercise({ ...state, overrides }, action.id, () => ({
        ...fresh,
        id: e.id,
        name: e.name,
        priority: e.priority,
      }));
    }

    case 'setPriority':
      return updateDraftExercise(state, action.id, (e) => ({ ...e, priority: action.priority }));

    case 'setStrategy':
      return { ...state, strategy: action.strategy };

    case 'setTimeLimit':
      return { ...state, timeLimit: action.minutes };

    case 'start': {
      if (!state.draft || !state.strategy || state.draft.exercises.length === 0) return state;
      const workout: Workout = { ...state.draft, updatedAt: action.now };
      const templates = [workout, ...state.templates.filter((t) => t.id !== workout.id)].slice(0, MAX_TEMPLATES);
      const session = startSession({
        workoutId: workout.id,
        workoutName: workout.name,
        exercises: workout.exercises,
        strategy: state.strategy,
        timeLimit: state.strategy === 'time' ? state.timeLimit : null,
        now: action.now,
        prefs: currentPrefs(state),
      });
      return withSession({ ...state, draft: workout, templates }, session);
    }

    case 'done':
      return state.session ? withSession(state, completeCurrent(state.session, action.now)) : state;
    case 'alternate':
      return state.session ? withSession(state, alternateCurrent(state.session, action.now)) : state;
    case 'retry':
      return state.session ? withSession(state, retryHeld(state.session, action.now)) : state;
    case 'select':
      return state.session ? withSession(state, selectExercise(state.session, action.id)) : state;
    case 'undo':
      return state.session ? withSession(state, undo(state.session)) : state;
    case 'finish':
      return state.session ? withSession(state, finishEarly(state.session, action.now)) : state;
    case 'restart':
      return state.session ? withSession(state, restartSession(state.session, action.now, currentPrefs(state))) : state;

    case 'newWorkout':
      return { ...state, session: null, draft: null, draftText: '', screen: 'setup' };

    case 'resetLearning':
      // Mark the running session as learned too, so its swaps don't flow back in.
      return {
        ...state,
        swapPrefs: EMPTY_PREFS,
        learnedSessions: state.session ? [...state.learnedSessions, state.session.id].slice(-MAX_LEARNED_IDS) : state.learnedSessions,
      };
  }
}

/** Preferences for a new session, including what the session being replaced taught us. */
function currentPrefs(state: AppState): SwapPrefs {
  const s = state.session;
  return s && !state.learnedSessions.includes(s.id) ? learnFromSession(state.swapPrefs, s) : state.swapPrefs;
}
