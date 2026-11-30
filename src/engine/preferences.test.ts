import { describe, expect, it } from 'vitest';
import { DEMO_WORKOUTS } from '../domain/demos';
import { parseWorkout } from '../domain/parse';
import { alternateCurrent, completeCurrent, currentExercise, startSession, type Session } from '../session/session';
import {
  acceptedBefore,
  decisionCount,
  EMPTY_PREFS,
  learnFromSession,
  preferenceScore,
  sanitizePrefs,
  type SwapPrefs,
} from './preferences';
import { findSubstitutes } from './substitutes';

const one = (text: string) => parseWorkout(text).exercises[0];

function push(prefs?: SwapPrefs): Session {
  return startSession({
    workoutId: 'w1',
    workoutName: 'Push day',
    exercises: parseWorkout(DEMO_WORKOUTS[0].text).exercises,
    strategy: 'same-movement',
    timeLimit: null,
    now: 0,
    prefs,
  });
}

/** Put off Bench Press, turn down `rejects` swaps, then do the next one. */
function swapSession(rejects: number, prefs?: SwapPrefs): Session {
  let s = alternateCurrent(push(prefs), 0);
  for (let i = 0; i < rejects; i++) s = alternateCurrent(s, 0);
  return completeCurrent(s, 0);
}

describe('learned swap preferences', () => {
  it('records accepted and turned-down swaps and familiar exercises', () => {
    const s = swapSession(2);
    const accepted = s.extras.find((e) => e.id === s.replacements['ex-0'])!;
    const prefs = learnFromSession(EMPTY_PREFS, s);
    expect(acceptedBefore(prefs, s.exercises[0], accepted.catalogId!)).toBe(1);
    expect(decisionCount(prefs)).toBe(3);
    for (const id of s.rejectedSwaps['ex-0']) expect(prefs.exercises[id]).toEqual({ accepted: 0, rejected: 1 });
    expect(prefs.familiar).toContain(accepted.catalogId);
  });

  it('scores accepted swaps up and rejected swaps down', () => {
    const s = swapSession(1);
    const prefs = learnFromSession(EMPTY_PREFS, s);
    const accepted = s.extras.find((e) => e.id === s.replacements['ex-0'])!.catalogId!;
    const rejected = s.rejectedSwaps['ex-0'][0];
    expect(preferenceScore(prefs, s.exercises[0], accepted)).toBeGreaterThan(0);
    expect(preferenceScore(prefs, s.exercises[0], rejected)).toBeLessThan(0);
    expect(preferenceScore(undefined, s.exercises[0], accepted)).toBe(0);
  });

  it('offers the swap the user accepted before first next time', () => {
    const first = swapSession(2);
    const liked = currentExercise(alternateCurrent(alternateCurrent(alternateCurrent(push(), 0), 0), 0))!;
    const prefs = learnFromSession(EMPTY_PREFS, first);
    const next = alternateCurrent(push(prefs), 0);
    expect(currentExercise(next)?.name).toBe(liked.name);
    expect(currentExercise(next)?.replaces).toBe('ex-0');
  });

  it('only reorders valid swaps; it never adds dissimilar ones', () => {
    const bench = one('Bench Press 3x8');
    const prefs: SwapPrefs = { ...EMPTY_PREFS, exercises: { 'barbell-squat': { accepted: 50, rejected: 0 } }, familiar: ['barbell-squat'] };
    const ids = findSubstitutes(bench, new Set(), 10, undefined, { prefs }).map((e) => e.catalogId);
    expect(ids).not.toContain('barbell-squat');
  });

  it('loads saved preferences defensively', () => {
    expect(sanitizePrefs(null)).toEqual(EMPTY_PREFS);
    expect(sanitizePrefs({ pairs: { a: { accepted: 1, rejected: 0 }, b: 'x' }, familiar: ['x', 3] })).toEqual({
      pairs: { a: { accepted: 1, rejected: 0 } },
      exercises: {},
      familiar: ['x'],
    });
  });
});

describe('busy equipment', () => {
  it('pushes swaps that need the equipment already turned down to the back', () => {
    const bench = one('Bench Press 3x8');
    const plain = findSubstitutes(bench, new Set(), 6);
    const busy = findSubstitutes(bench, new Set(), 6, undefined, { busyEquipment: ['dumbbell'] });
    const firstDumbbell = (list: typeof plain) => list.findIndex((e) => e.equipment === 'dumbbell');
    expect(plain.some((e) => e.equipment === 'dumbbell')).toBe(true);
    expect(busy[0].equipment).not.toBe('dumbbell');
    expect(firstDumbbell(busy) === -1 || firstDumbbell(busy) > firstDumbbell(plain)).toBe(true);
  });

  it('after a dumbbell swap is turned down, the next swap uses other equipment', () => {
    let s = alternateCurrent(push(), 0);
    const first = currentExercise(s)!;
    expect(first.equipment).toBe('dumbbell');
    s = alternateCurrent(s, 0);
    expect(currentExercise(s)?.equipment).not.toBe('dumbbell');
  });
});
