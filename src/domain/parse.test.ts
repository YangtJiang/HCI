import { describe, expect, it } from 'vitest';
import { DEMO_WORKOUTS } from './demos';
import { matchExercise, normalizeName } from './match';
import { createWorkout, parseLine, parseWorkout, reparseWorkout } from './parse';

describe('parseLine', () => {
  it.each([
    ['Bench Press 3x8', 'Bench Press', 3, '8'],
    ['Incline Dumbbell Press 3 x 8-10', 'Incline Dumbbell Press', 3, '8-10'],
    ['3x12 Lateral Raise', 'Lateral Raise', 3, '12'],
    ['Squat: 5 sets of 5', 'Squat', 5, '5'],
    ['- Pull-ups 4×AMRAP', 'Pull-ups', 4, 'AMRAP'],
    ['1. Romanian Deadlift 3x8 @ 225lb', 'Romanian Deadlift', 3, '8'],
    ['Plank 3x45s', 'Plank', 3, '45s'],
    ['Face pulls (rope) 3 sets x 15 reps', 'Face pulls', 3, '15'],
    ['Triceps Pushdown', 'Triceps Pushdown', null, null],
  ])('%s', (raw, name, sets, reps) => {
    const p = parseLine(raw)!;
    expect(p.name).toBe(name);
    expect(p.sets).toBe(sets);
    expect(p.reps).toBe(reps);
  });

  it('reads durations for timed activities', () => {
    expect(parseLine('Treadmill 10 min')).toMatchObject({ name: 'Treadmill', sets: null, durationMinutes: 10 });
  });

  it('ignores lines with no name', () => {
    expect(parseLine('3x8')).toBeNull();
    expect(parseLine('---')).toBeNull();
  });
});

describe('matchExercise', () => {
  it('matches exact names and aliases', () => {
    expect(matchExercise('Bench Press').entry?.id).toBe('bench-press');
    expect(matchExercise('OHP').entry?.id).toBe('overhead-press');
    expect(matchExercise('RDLs').entry?.id).toBe('romanian-deadlift');
    expect(matchExercise('tricep rope pushdowns').entry?.id).toBe('triceps-pushdown');
    expect(matchExercise('DB incline press').entry?.id).toBe('incline-db-press');
  });

  it('matches variants that contain a known name, and small typos', () => {
    expect(matchExercise('Paused Bench Press').entry?.id).toBe('bench-press');
    expect(matchExercise('Lateral Raisse').entry?.id).toBe('lateral-raise');
    expect(matchExercise('Lying leg curls').entry?.id).toBe('leg-curl');
  });

  it('guesses from keywords when the exercise is not in the catalog', () => {
    expect(matchExercise('Landmine shoulder press').entry?.id).toBe('landmine-press');
    const r = matchExercise('Svend chest squeeze');
    expect(r.entry).toBeNull();
    expect(r.quality).toBe('guess');
    expect(r.meta.primary).toEqual(['chest']);
    expect(matchExercise('Viking overhead thing').meta.movement).toBe('vertical-push');
  });

  it('falls back to neutral metadata for unknown exercises', () => {
    const r = matchExercise('Zercher Flamingo Thing');
    expect(r.quality).toBe('unknown');
    expect(r.meta).toEqual({ movement: 'other', primary: [], secondary: [], fatigue: 3 });
  });

  it('normalizes consistently', () => {
    expect(normalizeName('Pull-Ups')).toBe(normalizeName('pullups'));
    expect(normalizeName('DB Rows')).toBe('dumbbell row');
  });
});

describe('parseWorkout', () => {
  it('assigns metadata, durations, null priorities, and positions', () => {
    const { exercises } = parseWorkout(DEMO_WORKOUTS[0].text);
    expect(exercises.map((e) => e.name)).toEqual([
      'Bench Press',
      'Incline Dumbbell Press',
      'Shoulder Press',
      'Lateral Raise',
      'Triceps Pushdown',
    ]);
    for (const [i, e] of exercises.entries()) {
      expect(e.position).toBe(i);
      expect(e.priority).toBeNull();
      expect(e.minutes).toBeGreaterThan(0);
      expect(e.primary.length).toBeGreaterThan(0);
    }
    expect(exercises[0].movement).toBe('horizontal-push');
    expect(exercises[2].movement).toBe('vertical-push');
    expect(exercises[3].movement).toBe('isolation');
    // Heavy compounds take longer than isolation work with the same set count.
    expect(exercises[0].minutes).toBeGreaterThan(exercises[3].minutes);
  });

  it('uses headings as the workout name and splits comma lists', () => {
    const w = createWorkout('Upper A:\nBench 3x5, Rows 3x8', {}, 1);
    expect(w.name).toBe('Upper A');
    expect(w.exercises.map((e) => e.name)).toEqual(['Bench Press', 'Rows']);
  });

  it('suggests a name from the exercises', () => {
    expect(createWorkout(DEMO_WORKOUTS[1].text, {}, 1).name).toBe('Pull day');
    expect(createWorkout(DEMO_WORKOUTS[0].text, {}, 1).name).toBe('Push day');
  });

  it('applies remembered metadata corrections', () => {
    const overrides = {
      [normalizeName('Zercher Flamingo Thing')]: { movement: 'squat' as const, primary: ['quads' as const], secondary: [], fatigue: 4 as const },
    };
    const [e] = parseWorkout('Zercher Flamingo Thing 3x8', overrides).exercises;
    expect(e.movement).toBe('squat');
    expect(e.primary).toEqual(['quads']);
    expect(e.edited?.meta).toBe(true);
  });

  it('keeps priorities when the text is revised', () => {
    const w = createWorkout('Bench 3x8\nRows 3x8', {}, 1);
    w.exercises[1].priority = 'high';
    const next = reparseWorkout(w, 'Squat 3x5\nBench 3x8\nRows 3x10', {}, 2);
    expect(next.id).toBe(w.id);
    expect(next.exercises.find((e) => e.name === 'Rows')?.priority).toBe('high');
    expect(next.exercises.find((e) => e.name === 'Squat')?.priority).toBeNull();
  });
});
