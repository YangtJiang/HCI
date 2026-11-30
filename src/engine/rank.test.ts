import { describe, expect, it } from 'vitest';
import { DEMO_WORKOUTS } from '../domain/demos';
import { parseWorkout } from '../domain/parse';
import type { Exercise, Priority, StrategyId } from '../domain/types';
import { interference, similarity } from './features';
import { rankCandidates, recommendNext, timeBudgetSet, type Deferral, type RankInput } from './rank';

const STRATEGIES: StrategyId[] = ['same-movement', 'performance', 'priority', 'time'];

function push(priorities: Record<string, Priority> = {}): Exercise[] {
  return parseWorkout(DEMO_WORKOUTS[0].text).exercises.map((e) => ({ ...e, priority: priorities[e.name] ?? null }));
}
const byName = (list: Exercise[], name: string) => list.find((e) => e.name === name)!;

function input(exercises: Exercise[], strategy: StrategyId, over: Partial<RankInput> = {}): RankInput {
  return { exercises, doneIds: [], deferrals: {}, displacedId: null, strategy, minutesLeft: null, ...over };
}

/** State right after the user pressed Alternate on `name` with nothing completed. */
function afterAlternate(exercises: Exercise[], strategy: StrategyId, name: string, done: string[] = []): RankInput {
  const id = byName(exercises, name).id;
  const doneIds = done.map((n) => byName(exercises, n).id);
  const deferrals: Record<string, Deferral> = { [id]: { count: 1, heldAt: doneIds.length } };
  return input(exercises, strategy, { doneIds, deferrals, displacedId: id, lastAction: 'alternate' });
}

describe('features', () => {
  it('similarity: same pattern and muscles score highest', () => {
    const ex = push();
    const bench = byName(ex, 'Bench Press');
    expect(similarity(bench, byName(ex, 'Incline Dumbbell Press'))).toBeGreaterThan(similarity(bench, byName(ex, 'Shoulder Press')));
    expect(similarity(bench, byName(ex, 'Shoulder Press'))).toBeGreaterThan(similarity(bench, byName(ex, 'Lateral Raise')));
  });

  it('interference counts synergists, and is zero for unknown targets', () => {
    const ex = push();
    const bench = byName(ex, 'Bench Press');
    expect(interference(byName(ex, 'Triceps Pushdown'), bench)).toBeGreaterThan(0);
    expect(interference(byName(ex, 'Lateral Raise'), bench)).toBe(0);
    expect(interference(byName(ex, 'Incline Dumbbell Press'), bench)).toBeGreaterThan(interference(byName(ex, 'Triceps Pushdown'), bench));
    const unknown = parseWorkout('Mystery Move 3x8').exercises[0];
    expect(interference(bench, unknown)).toBe(0);
  });
});

describe('all strategies', () => {
  it.each(STRATEGIES)('%s follows the original order when nothing has been put off', (strategy) => {
    for (const demo of DEMO_WORKOUTS) {
      const ex = parseWorkout(demo.text).exercises;
      expect(recommendNext(input(ex, strategy))?.position).toBe(0);
    }
  });

  it.each(STRATEGIES)('%s never recommends a completed exercise', (strategy) => {
    const ex = push();
    const doneIds = [ex[0].id, ex[2].id];
    const ranked = rankCandidates(input(ex, strategy, { doneIds }));
    expect(ranked.map((r) => r.exercise.id)).not.toContain(ex[0].id);
    expect(ranked.map((r) => r.exercise.id)).not.toContain(ex[2].id);
    expect(ranked).toHaveLength(3);
  });

  it.each(STRATEGIES)('%s does not offer the exercise just put off while others remain', (strategy) => {
    const ex = push();
    const next = recommendNext(afterAlternate(ex, strategy, 'Bench Press'));
    expect(next).not.toBeNull();
    expect(next!.name).not.toBe('Bench Press');
  });

  it.each(STRATEGIES)('%s brings a put-off exercise back after another is completed', (strategy) => {
    const ex = push();
    const state = afterAlternate(ex, strategy, 'Bench Press');
    const first = recommendNext(state)!;
    const after = recommendNext({ ...state, doneIds: [first.id], lastAction: 'done' })!;
    expect(after.name).toBe('Bench Press');
  });

  it.each(STRATEGIES)('%s is deterministic', (strategy) => {
    const ex = push({ 'Lateral Raise': 'high' });
    const a = rankCandidates(afterAlternate(ex, strategy, 'Incline Dumbbell Press', ['Bench Press']));
    const b = rankCandidates(afterAlternate(ex, strategy, 'Incline Dumbbell Press', ['Bench Press']));
    expect(a.map((r) => r.exercise.id)).toEqual(b.map((r) => r.exercise.id));
  });

  it.each(STRATEGIES)('%s recommends the only remaining exercise', (strategy) => {
    const ex = push();
    const doneIds = ex.slice(0, 4).map((e) => e.id);
    expect(recommendNext(input(ex, strategy, { doneIds }))?.name).toBe('Triceps Pushdown');
  });

  it.each(STRATEGIES)('%s returns nothing when everything left is on hold', (strategy) => {
    const ex = push();
    const deferrals = Object.fromEntries(ex.map((e) => [e.id, { count: 1, heldAt: 0 }]));
    expect(rankCandidates(input(ex, strategy, { deferrals }))).toEqual([]);
    // ...but they are all available again when the user asks to retry.
    expect(rankCandidates(input(ex, strategy, { deferrals, includeHeld: true }))).toHaveLength(5);
  });

  it.each(STRATEGIES)('%s works with unknown exercises (missing metadata)', (strategy) => {
    const ex = parseWorkout('Mystery Move 3x8\nAnother Thing\nBench Press 3x5').exercises;
    expect(ex[0].match).toBe('unknown');
    expect(recommendNext(input(ex, strategy))?.name).toBe('Mystery Move');
    const next = recommendNext(afterAlternate(ex, strategy, 'Mystery Move'));
    expect(next).not.toBeNull();
    expect(next!.name).not.toBe('Mystery Move');
  });

  it('penalizes an exercise that keeps being put off', () => {
    const ex = push();
    const bench = byName(ex, 'Bench Press');
    const once = rankCandidates(input(ex, 'same-movement', { deferrals: { [bench.id]: { count: 1, heldAt: null } } }));
    const many = rankCandidates(input(ex, 'same-movement', { deferrals: { [bench.id]: { count: 4, heldAt: null } } }));
    expect(once[0].exercise.id).toBe(bench.id);
    expect(many[0].exercise.id).not.toBe(bench.id);
  });
});

describe('same movement type', () => {
  it('replaces a put-off bench press with another horizontal press', () => {
    expect(recommendNext(afterAlternate(push(), 'same-movement', 'Bench Press'))?.name).toBe('Incline Dumbbell Press');
  });

  it('replaces a put-off pull-up with another pull', () => {
    const ex = parseWorkout(DEMO_WORKOUTS[1].text).exercises;
    const next = recommendNext(afterAlternate(ex, 'same-movement', 'Pull-Ups', ['Deadlift']))!;
    expect(['horizontal-pull', 'vertical-pull']).toContain(next.movement);
  });
});

describe('preserve performance', () => {
  it('avoids tiring the muscles the put-off exercise needs', () => {
    const next = recommendNext(afterAlternate(push(), 'performance', 'Bench Press'))!;
    expect(next.name).toBe('Lateral Raise');
    expect(interference(next, byName(push(), 'Bench Press'))).toBe(0);
  });

  it('keeps heavy compound lifts ahead of the lighter work that follows them', () => {
    const ex = parseWorkout(DEMO_WORKOUTS[2].text).exercises; // leg day
    const done = [byName(ex, 'Warm-up').id];
    expect(recommendNext(input(ex, 'performance', { doneIds: done }))?.name).toBe('Squat');
  });
});

describe('priority first', () => {
  it('picks the highest-priority exercise first', () => {
    const ex = push({ 'Shoulder Press': 'high' });
    expect(recommendNext(input(ex, 'priority'))?.name).toBe('Shoulder Press');
  });

  it('treats unset priorities as neutral and moves low priorities later', () => {
    const ex = push({ 'Bench Press': 'low' });
    expect(recommendNext(input(ex, 'priority'))?.name).toBe('Incline Dumbbell Press');
  });

  it('does not fatigue a high-priority compound right before it', () => {
    const ex = push({ 'Bench Press': 'high', 'Incline Dumbbell Press': 'high' });
    const next = recommendNext(afterAlternate(ex, 'priority', 'Bench Press'))!;
    expect(next.name).not.toBe('Incline Dumbbell Press');
  });
});

describe('high-priority protection applies to every guarded strategy', () => {
  it.each(['same-movement', 'priority', 'time'] as StrategyId[])('%s avoids the most interfering exercise', (strategy) => {
    const ex = push({ 'Bench Press': 'high' });
    const next = recommendNext(afterAlternate(ex, strategy, 'Bench Press'))!;
    expect(next.name).not.toBe('Incline Dumbbell Press');
  });
});

describe('time efficient', () => {
  it('fills a wait with something quick', () => {
    const next = recommendNext(afterAlternate(push(), 'time', 'Bench Press'))!;
    const minutes = push().filter((e) => e.name !== 'Bench Press').map((e) => e.minutes);
    expect(next.minutes).toBe(Math.min(...minutes));
  });

  it('keeps the most important exercises inside the time limit', () => {
    const ex = push({ 'Triceps Pushdown': 'high' });
    const keep = timeBudgetSet(ex, 20);
    expect(keep.has(byName(ex, 'Triceps Pushdown').id)).toBe(true);
    const total = ex.filter((e) => keep.has(e.id)).reduce((s, e) => s + e.minutes, 0);
    expect(total).toBeLessThanOrEqual(20);
  });

  it('with little time left, prefers exercises that fit', () => {
    const ex = push({ 'Lateral Raise': 'high' });
    const doneIds = [byName(ex, 'Bench Press').id];
    const next = recommendNext(input(ex, 'time', { doneIds, minutesLeft: 7 }))!;
    expect(next.minutes).toBeLessThanOrEqual(7);
    expect(next.name).toBe('Lateral Raise');
  });
});

describe('hard sequencing', () => {
  it('keeps a leading warm-up first and a trailing stretch last', () => {
    const ex = parseWorkout('Warm-up 5 min\nSquat 3x5\nLeg Curl 3x10\nStretching 5 min').exercises;
    for (const s of STRATEGIES) {
      expect(recommendNext(input(ex, s))?.name).toBe('Warm-up');
      const ranked = rankCandidates(input(ex, s, { doneIds: [ex[0].id] }));
      expect(ranked[ranked.length - 1].exercise.name).toBe('Stretching');
    }
  });

  it('keeps repeated entries of the same lift in order', () => {
    const ex = parseWorkout('Bench Press 1x3\nLateral Raise 3x12\nBench Press 3x8').exercises;
    for (const s of STRATEGIES) {
      const ranked = rankCandidates(input(ex, s));
      expect(ranked[ranked.length - 1].exercise.position).toBe(2);
    }
  });
});
