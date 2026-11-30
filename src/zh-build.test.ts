/**
 * Checks of the Chinese build. Runs with `npm run test:zh` (Vite mode "zh"); skipped otherwise.
 */
import { describe, expect, it } from 'vitest';
import { CATALOG_BY_ID } from './domain/catalog';
import { DEMO_WORKOUTS } from './domain/demos';
import { formatSetsReps, MUSCLE_LABELS } from './domain/labels';
import { parseWorkout } from './domain/parse';
import { isZh } from './i18n';
import { explainCurrent, feedbackText } from './session/explain';
import { alternateCurrent, currentExercise, startSession } from './session/session';
import { STORAGE_KEY } from './state/storage';

describe.skipIf(!isZh)('Chinese build', () => {
  it('uses Chinese labels, names and examples', () => {
    expect(MUSCLE_LABELS.chest).toBe('胸部');
    expect(CATALOG_BY_ID['bench-press'].name).toBe('杠铃卧推');
    expect(DEMO_WORKOUTS[0].label).toBe('推日');
    expect(formatSetsReps(3, '45s')).toBe('3 × 45 秒');
    expect(formatSetsReps(null, '5 min')).toBe('5 分钟');
    expect(formatSetsReps(4, null)).toBe('4 组');
    expect(STORAGE_KEY).toMatch(/:zh$/);
  });

  it('still recognizes English input, shown with the Chinese library name for shorthand', () => {
    expect(parseWorkout('bench 3x8').exercises[0]).toMatchObject({ catalogId: 'bench-press', name: '杠铃卧推' });
  });

  it('explains in Chinese', () => {
    const exercises = parseWorkout(DEMO_WORKOUTS[0].text).exercises;
    let s = startSession({ workoutId: 'w', workoutName: '推日', exercises, strategy: 'performance', timeLimit: null, now: 0 });
    s = alternateCurrent(s, 0);
    expect(currentExercise(s)?.name).toBe('侧平举');
    expect(explainCurrent(s, 0).reason).toBe('为杠铃卧推保留胸部体力。');
    expect(feedbackText(s.lastEvent!)).toBe('杠铃卧推 已推后 · 仍在计划中');

    let m = startSession({ workoutId: 'w', workoutName: '推日', exercises, strategy: 'same-movement', timeLimit: null, now: 0 });
    m = alternateCurrent(m, 0);
    expect(explainCurrent(m, 0).tag).toBe('算作杠铃卧推');
    expect(currentExercise(m)?.name).toBe('哑铃卧推');
  });
});
