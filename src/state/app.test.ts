import { describe, expect, it } from 'vitest';
import { DEMO_WORKOUTS } from '../domain/demos';
import { initialState, reducer, type Action, type AppState } from './app';
import { loadState, saveState, STORAGE_KEY } from './storage';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => {
      data[k] = v;
    },
  };
}

const run = (state: AppState, ...actions: Action[]) => actions.reduce(reducer, state);

function startedPush(): AppState {
  return run(
    initialState,
    { type: 'setText', text: DEMO_WORKOUTS[0].text },
    { type: 'parse', now: 1 },
    { type: 'setStrategy', strategy: 'same-movement' },
    { type: 'start', now: 2 },
  );
}

describe('app reducer', () => {
  it('goes from text to a running workout', () => {
    let s = run(initialState, { type: 'setText', text: DEMO_WORKOUTS[0].text }, { type: 'parse', now: 1 });
    expect(s.screen).toBe('review');
    expect(s.draft?.exercises).toHaveLength(5);
    s = run(s, { type: 'start', now: 2 });
    expect(s.session).toBeNull(); // no strategy chosen yet
    s = run(s, { type: 'setStrategy', strategy: 'priority' }, { type: 'setPriority', id: 'ex-3', priority: 'high' }, { type: 'start', now: 2 });
    expect(s.screen).toBe('workout');
    expect(s.session?.currentId).toBe('ex-3');
    expect(s.templates).toHaveLength(1);
    expect(s.templates[0].exercises[3].priority).toBe('high');
  });

  it('ignores text with no exercises', () => {
    const s = run(initialState, { type: 'setText', text: '   ' }, { type: 'parse', now: 1 });
    expect(s.screen).toBe('setup');
    expect(s.draft).toBeNull();
  });

  it('only applies a time limit with the time-efficient strategy', () => {
    let s = run(startedPush(), { type: 'newWorkout' });
    s = run(
      s,
      { type: 'setText', text: DEMO_WORKOUTS[1].text },
      { type: 'parse', now: 1 },
      { type: 'setTimeLimit', minutes: 45 },
      { type: 'start', now: 2 },
    );
    expect(s.session?.timeLimit).toBeNull();
    s = run(s, { type: 'newWorkout' }, { type: 'openTemplate', id: s.templates[0].id }, { type: 'setStrategy', strategy: 'time' }, { type: 'start', now: 3 });
    expect(s.session?.timeLimit).toBe(45);
  });

  it('remembers metadata corrections for next time', () => {
    let s = run(initialState, { type: 'setText', text: 'Mystery Move 3x8' }, { type: 'parse', now: 1 });
    s = run(s, { type: 'editExercise', id: 'ex-0', patch: { movement: 'hinge', primary: ['glutes'] } });
    expect(s.draft?.exercises[0].movement).toBe('hinge');
    s = run(s, { type: 'newWorkout' }, { type: 'setText', text: 'Mystery Move 4x6' }, { type: 'parse', now: 5 });
    expect(s.draft?.exercises[0]).toMatchObject({ movement: 'hinge', primary: ['glutes'], sets: 4 });
    s = run(s, { type: 'resetExercise', id: 'ex-0' });
    expect(s.draft?.exercises[0].movement).toBe('other');
  });

  it('recomputes duration when sets change unless minutes were set by hand', () => {
    let s = run(initialState, { type: 'setText', text: 'Bench Press 3x8' }, { type: 'parse', now: 1 });
    const before = s.draft!.exercises[0].minutes;
    s = run(s, { type: 'editExercise', id: 'ex-0', patch: { sets: 5 } });
    expect(s.draft!.exercises[0].minutes).toBeGreaterThan(before);
    s = run(s, { type: 'editExercise', id: 'ex-0', patch: { minutes: 4 } }, { type: 'editExercise', id: 'ex-0', patch: { sets: 2 } });
    expect(s.draft!.exercises[0].minutes).toBe(4);
  });

  it('moves to the summary when the workout is finished, and back on undo', () => {
    let s = startedPush();
    for (let i = 0; i < 5; i++) s = reducer(s, { type: 'done', now: 10 + i });
    expect(s.screen).toBe('summary');
    s = reducer(s, { type: 'undo' });
    expect(s.screen).toBe('workout');
    s = reducer(s, { type: 'finish', now: 30 });
    expect(s.screen).toBe('summary');
    expect(s.session?.endedEarly).toBe(true);
  });

  it('restart and new workout', () => {
    let s = reducer(startedPush(), { type: 'done', now: 5 });
    s = reducer(s, { type: 'restart', now: 6 });
    expect(s.session?.doneIds).toEqual([]);
    expect(s.screen).toBe('workout');
    s = reducer(s, { type: 'newWorkout' });
    expect(s.session).toBeNull();
    expect(s.screen).toBe('setup');
    expect(s.templates).toHaveLength(1);
    expect(s.strategy).toBe('same-movement');
  });
});

describe('persistence', () => {
  it('restores an in-progress workout after a refresh', () => {
    const storage = memoryStorage();
    let s = run(startedPush(), { type: 'done', now: 5 }, { type: 'alternate', now: 6 });
    s = { ...s, screen: 'strategy' }; // whatever screen was showing, a running session wins
    saveState(s, storage);
    const restored = loadState(storage);
    expect(restored.screen).toBe('workout');
    expect(restored.session).toEqual(s.session);
    expect(restored.strategy).toBe('same-movement');
    expect(restored.templates).toEqual(s.templates);
    // Continues exactly as before.
    expect(reducer(restored, { type: 'done', now: 7 }).session).toEqual(reducer(s, { type: 'done', now: 7 }).session);
  });

  it('restores setup progress and preferences', () => {
    const storage = memoryStorage();
    const s = run(
      initialState,
      { type: 'setText', text: DEMO_WORKOUTS[2].text },
      { type: 'parse', now: 1 },
      { type: 'setStrategy', strategy: 'time' },
      { type: 'setTimeLimit', minutes: 60 },
      { type: 'go', screen: 'strategy' },
    );
    saveState(s, storage);
    const restored = loadState(storage);
    expect(restored.screen).toBe('strategy');
    expect(restored.draft).toEqual(s.draft);
    expect(restored.timeLimit).toBe(60);
  });

  it('loads sessions saved before library swaps existed', () => {
    const storage = memoryStorage();
    const s = run(startedPush(), { type: 'done', now: 5 });
    const legacy = JSON.parse(JSON.stringify(s));
    for (const c of [legacy.session, ...legacy.session.history]) {
      delete c.extras;
      delete c.replacements;
      delete c.rejectedSwaps;
    }
    storage.setItem(STORAGE_KEY, JSON.stringify(legacy));
    const restored = loadState(storage);
    expect(restored.session?.extras).toEqual([]);
    expect(restored.session?.history[0].rejectedSwaps).toEqual({});
    const next = reducer(restored, { type: 'alternate', now: 6 });
    expect(next.session?.extras).toHaveLength(1); // a library swap was offered
  });

  it('falls back to defaults on missing or corrupted data', () => {
    expect(loadState(memoryStorage())).toEqual(initialState);
    expect(loadState(memoryStorage({ [STORAGE_KEY]: '{not json' }))).toEqual(initialState);
    const broken = loadState(memoryStorage({ [STORAGE_KEY]: JSON.stringify({ session: { foo: 1 }, screen: 'workout' }) }));
    expect(broken.session).toBeNull();
    expect(broken.screen).toBe('setup');
    expect(loadState(null)).toEqual(initialState);
  });

  it('keeps working when storage throws', () => {
    const throwing = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    expect(loadState(throwing)).toEqual(initialState);
    expect(() => saveState(initialState, throwing)).not.toThrow();
  });
});

describe('learning swap preferences', () => {
  const swapAndFinish = (s: AppState) =>
    run(s, { type: 'alternate', now: 3 }, { type: 'done', now: 4 }, { type: 'finish', now: 5 });

  it('learns from a session once, when it finishes', () => {
    const s = swapAndFinish(startedPush());
    expect(Object.keys(s.swapPrefs.pairs)).toHaveLength(1);
    expect(s.learnedSessions).toEqual([s.session!.id]);
    // Undo then finish again must not count the same session twice.
    const again = run(s, { type: 'undo' }, { type: 'finish', now: 6 });
    expect(again.swapPrefs).toEqual(s.swapPrefs);
  });

  it('learns from an abandoned session and uses it for the next one', () => {
    let s = run(startedPush(), { type: 'alternate', now: 3 }, { type: 'done', now: 4 });
    const accepted = s.session!.extras[0].name;
    expect(s.learnedSessions).toEqual([]);
    s = run(s, { type: 'restart', now: 10 });
    expect(Object.keys(s.swapPrefs.pairs)).toHaveLength(1);
    expect(s.session!.prefs).toEqual(s.swapPrefs);
    s = run(s, { type: 'alternate', now: 11 });
    expect(s.session!.extras[0]?.name).toBe(accepted);
  });

  it('can forget what it learned', () => {
    const s = run(swapAndFinish(startedPush()), { type: 'resetLearning' });
    expect(s.swapPrefs.pairs).toEqual({});
    expect(run(s, { type: 'newWorkout' }).swapPrefs.pairs).toEqual({});
  });

  it('persists learned preferences', () => {
    const storage = memoryStorage();
    const s = swapAndFinish(startedPush());
    saveState(s, storage);
    const loaded = loadState(storage);
    expect(loaded.swapPrefs).toEqual(s.swapPrefs);
    expect(loaded.learnedSessions).toEqual(s.learnedSessions);
  });

  it('loads state saved before learning existed', () => {
    const storage = memoryStorage({ [STORAGE_KEY]: JSON.stringify({ screen: 'setup', templates: [] }) });
    expect(loadState(storage)).toMatchObject({ swapPrefs: { pairs: {}, exercises: {}, familiar: [] }, learnedSessions: [] });
  });
});
