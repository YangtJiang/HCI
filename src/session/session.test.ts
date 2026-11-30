import { describe, expect, it } from 'vitest';
import { DEMO_WORKOUTS } from '../domain/demos';
import { parseWorkout } from '../domain/parse';
import type { StrategyId } from '../domain/types';
import {
  alternateCurrent,
  canUndo,
  completeCurrent,
  currentExercise,
  finishEarly,
  isAllOnHold,
  isFinished,
  minutesLeft,
  replacedExercise,
  replacementFor,
  restartSession,
  retryHeld,
  selectExercise,
  startSession,
  statusOf,
  undo,
  type Session,
} from './session';
import { MAX_SWAPS_PER_EXERCISE } from '../engine/substitutes';

const STRATEGIES: StrategyId[] = ['same-movement', 'performance', 'priority', 'time'];

function start(strategy: StrategyId = 'same-movement', text = DEMO_WORKOUTS[0].text, timeLimit: number | null = null): Session {
  return startSession({
    workoutId: 'w1',
    workoutName: 'Push day',
    exercises: parseWorkout(text).exercises,
    strategy,
    timeLimit,
    now: 0,
  });
}
const name = (s: Session) => currentExercise(s)?.name ?? null;

describe('session', () => {
  it('starts on the first exercise', () => {
    const s = start();
    expect(name(s)).toBe('Bench Press');
    expect(s.doneIds).toEqual([]);
    expect(canUndo(s)).toBe(false);
  });

  it('Done completes the current exercise and moves on', () => {
    const s = completeCurrent(start(), 1000);
    expect(s.doneIds).toEqual(['ex-0']);
    expect(name(s)).toBe('Incline Dumbbell Press');
    expect(s.lastEvent).toEqual({ kind: 'done', exerciseId: 'ex-0', name: 'Bench Press' });
    expect(statusOf(s, 'ex-0')).toBe('done');
  });

  it('Alternate keeps the exercise in the plan and moves on', () => {
    const s = alternateCurrent(start('priority'), 1000);
    expect(s.doneIds).toEqual([]);
    expect(name(s)).not.toBe('Bench Press');
    expect(s.exercises).toHaveLength(5);
    expect(s.deferrals['ex-0']).toEqual({ count: 1, heldAt: 0 });
    expect(statusOf(s, 'ex-0')).toBe('on-hold');
    expect(s.lastEvent).toEqual({ kind: 'alternate', exerciseId: 'ex-0', name: 'Bench Press' });
    expect(s.extras).toEqual([]);
  });

  it('a put-off exercise returns after another is completed', () => {
    let s = alternateCurrent(start('priority'), 1);
    s = completeCurrent(s, 2);
    expect(name(s)).toBe('Bench Press');
    expect(statusOf(s, 'ex-0')).toBe('current');
    s = completeCurrent(s, 3);
    expect(s.displacedId).toBeNull();
  });

  it.each(STRATEGIES)('%s: pressing Done repeatedly completes every exercise exactly once and finishes', (strategy) => {
    for (const demo of DEMO_WORKOUTS) {
      let s = start(strategy, demo.text);
      const total = s.exercises.length;
      for (let i = 0; i < total; i++) {
        expect(isFinished(s)).toBe(false);
        s = completeCurrent(s, i + 1);
      }
      expect(isFinished(s)).toBe(true);
      expect(s.endedEarly).toBe(false);
      expect(new Set(s.doneIds).size).toBe(total);
      expect(s.currentId).toBeNull();
    }
  });

  it.each(STRATEGIES)('%s: mixing Alternate and Done never loops and never drops exercises', (strategy) => {
    let s = start(strategy, DEMO_WORKOUTS[1].text);
    const total = s.exercises.length;
    let steps = 0;
    while (!isFinished(s) && steps < 200) {
      if (isAllOnHold(s)) s = retryHeld(s, steps);
      else if (steps % 3 === 0) s = alternateCurrent(s, steps);
      else s = completeCurrent(s, steps);
      steps++;
    }
    expect(isFinished(s)).toBe(true);
    expect(new Set(s.doneIds).size).toBe(total);
    expect(steps).toBeLessThan(100);
  });

  it('when everything left is put off, the user can retry, choose, or end', () => {
    let s = start('priority');
    for (let i = 0; i < 5; i++) s = alternateCurrent(s, i);
    expect(isAllOnHold(s)).toBe(true);
    expect(s.currentId).toBeNull();
    expect(isFinished(s)).toBe(false);

    const retried = retryHeld(s, 10);
    expect(retried.currentId).not.toBeNull();
    expect(isAllOnHold(retried)).toBe(false);

    const chosen = selectExercise(s, 'ex-3');
    expect(name(chosen)).toBe('Lateral Raise');

    const ended = finishEarly(s, 10);
    expect(isFinished(ended)).toBe(true);
    expect(ended.endedEarly).toBe(true);
  });

  it('Alternate on the last remaining exercise puts it on hold instead of looping', () => {
    let s = start('priority');
    for (let i = 0; i < 4; i++) s = completeCurrent(s, i);
    expect(name(s)).toBe('Triceps Pushdown');
    s = alternateCurrent(s, 5);
    expect(isAllOnHold(s)).toBe(true);
    s = retryHeld(s, 6);
    expect(name(s)).toBe('Triceps Pushdown');
    s = completeCurrent(s, 7);
    expect(isFinished(s)).toBe(true);
  });

  it('manual selection can pick any remaining exercise but not a completed one', () => {
    let s = completeCurrent(start(), 1);
    s = selectExercise(s, 'ex-4');
    expect(name(s)).toBe('Triceps Pushdown');
    const same = selectExercise(s, 'ex-0');
    expect(same).toBe(s);
  });

  it('Undo restores the previous state step by step', () => {
    const s0 = start();
    const s1 = completeCurrent(s0, 1);
    const s2 = alternateCurrent(s1, 2);
    const u1 = undo(s2);
    expect(u1.doneIds).toEqual(s1.doneIds);
    expect(u1.currentId).toBe(s1.currentId);
    expect(u1.deferrals).toEqual(s1.deferrals);
    const u2 = undo(u1);
    expect(u2.doneIds).toEqual([]);
    expect(u2.currentId).toBe(s0.currentId);
    expect(canUndo(u2)).toBe(false);
    expect(undo(u2)).toBe(u2);
  });

  it('Undo after the automatic finish returns to the workout', () => {
    let s = start();
    for (let i = 0; i < 5; i++) s = completeCurrent(s, i);
    expect(isFinished(s)).toBe(true);
    s = undo(s);
    expect(isFinished(s)).toBe(false);
    expect(name(s)).toBe('Triceps Pushdown');
  });

  it('restart starts the same workout fresh', () => {
    let s = completeCurrent(start('priority'), 1);
    s = restartSession(s, 100);
    expect(s.doneIds).toEqual([]);
    expect(s.strategy).toBe('priority');
    expect(name(s)).toBe('Bench Press');
    expect(canUndo(s)).toBe(false);
  });

  it('tracks time left against the time limit', () => {
    const s = start('time', DEMO_WORKOUTS[0].text, 30);
    expect(minutesLeft(s, 10 * 60000)).toBe(20);
    expect(minutesLeft(s, 60 * 60000)).toBe(0);
    expect(minutesLeft(start(), 1)).toBeNull();
  });

  it('a session with no exercises is finished immediately', () => {
    const s = startSession({ workoutId: 'w', workoutName: 'w', exercises: [], strategy: 'time', timeLimit: null, now: 0 });
    expect(isFinished(s)).toBe(true);
  });

  it('survives a JSON round trip (persistence) and continues identically', () => {
    let s = alternateCurrent(completeCurrent(start('performance'), 1), 2);
    const restored = JSON.parse(JSON.stringify(s)) as Session;
    expect(restored).toEqual(s);
    expect(completeCurrent(restored, 3)).toEqual(completeCurrent(s, 3));
    expect(undo(restored)).toEqual(undo(s));
  });
});

describe('library swaps (same movement type)', () => {
  const planCatalogIds = (s: Session) => new Set(s.exercises.map((e) => e.catalogId));

  it('Alternate offers a similar exercise from the library, not just the plan', () => {
    const s = alternateCurrent(start('same-movement'), 1);
    const cur = currentExercise(s)!;
    expect(cur.replaces).toBe('ex-0');
    expect(planCatalogIds(s).has(cur.catalogId)).toBe(false);
    expect(cur.movement).toBe('horizontal-push');
    expect(cur.primary).toContain('chest');
    expect(cur.sets).toBe(3);
    expect(cur.reps).toBe('8');
    expect(replacedExercise(s)?.name).toBe('Bench Press');
    expect(statusOf(s, 'ex-0')).toBe('current');
  });

  it('Done on a swap completes the planned exercise it replaces', () => {
    let s = alternateCurrent(start('same-movement'), 1);
    const swap = currentExercise(s)!;
    s = completeCurrent(s, 2);
    expect(s.doneIds).toEqual(['ex-0']);
    expect(replacementFor(s, 'ex-0')?.name).toBe(swap.name);
    expect(s.displacedId).toBeNull();
    expect(s.lastEvent).toMatchObject({ kind: 'done', name: swap.name, swap: true });
    expect(currentExercise(s)?.name).toBe('Incline Dumbbell Press');
  });

  it('Alternate on a swap offers a different one, then falls back to the plan', () => {
    let s = alternateCurrent(start('same-movement'), 1);
    const seen: string[] = [];
    for (let i = 0; i < MAX_SWAPS_PER_EXERCISE; i++) {
      const cur = currentExercise(s)!;
      expect(cur.replaces).toBe('ex-0');
      expect(seen).not.toContain(cur.catalogId);
      seen.push(cur.catalogId!);
      s = alternateCurrent(s, 2 + i);
      expect(s.lastEvent).toMatchObject({ kind: 'alternate', swap: true });
    }
    expect(s.rejectedSwaps['ex-0']).toEqual(seen);
    const next = currentExercise(s)!;
    expect(next.replaces).toBeUndefined();
    expect(next.name).toBe('Incline Dumbbell Press');
    expect(s.extras).toEqual([]);
    // Bench Press is still in the plan.
    expect(statusOf(s, 'ex-0')).toBe('on-hold');
  });

  it('the original exercise comes back ahead of swaps after another is completed', () => {
    let s = alternateCurrent(start('same-movement'), 1);
    s = selectExercise(s, 'ex-1');
    expect(s.extras).toEqual([]);
    s = completeCurrent(s, 2);
    expect(currentExercise(s)?.name).toBe('Bench Press');
  });

  it('other strategies never suggest swaps', () => {
    for (const strategy of ['performance', 'priority', 'time'] as StrategyId[]) {
      let s = start(strategy);
      for (let i = 0; i < 3; i++) {
        s = alternateCurrent(s, i);
        expect(currentExercise(s)?.replaces).toBeUndefined();
      }
    }
  });

  it('unknown exercises get no swaps', () => {
    const s = alternateCurrent(start('same-movement', 'Mystery Move 3x8\nBench Press 3x8'), 1);
    expect(currentExercise(s)?.name).toBe('Bench Press');
  });

  it('undo after taking a swap restores the swap card', () => {
    const s1 = alternateCurrent(start('same-movement'), 1);
    const s2 = completeCurrent(s1, 2);
    const back = undo(s2);
    expect(currentExercise(back)).toEqual(currentExercise(s1));
    expect(back.doneIds).toEqual([]);
    expect(back.replacements).toEqual({});
  });
});
