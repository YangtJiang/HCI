import { describe, expect, it } from 'vitest';
import { DEMO_WORKOUTS } from '../domain/demos';
import { parseWorkout } from '../domain/parse';
import type { StrategyId } from '../domain/types';
import { explainCurrent, feedbackText } from './explain';
import { alternateCurrent, completeCurrent, currentExercise, selectExercise, startSession, type Session } from './session';

function start(strategy: StrategyId, text = DEMO_WORKOUTS[0].text, timeLimit: number | null = null): Session {
  return startSession({ workoutId: 'w1', workoutName: 'Push day', exercises: parseWorkout(text).exercises, strategy, timeLimit, now: 0 });
}

describe('card explanations', () => {
  it('says nothing when the card is simply the next planned exercise', () => {
    expect(explainCurrent(start('performance'), 0)).toMatchObject({ tag: null, reason: null });
    expect(explainCurrent(completeCurrent(start('same-movement'), 0), 0)).toMatchObject({ tag: null, reason: null });
  });

  it('explains a surprising pick: Lateral Raise saves your chest for Bench Press', () => {
    const s = alternateCurrent(start('performance'), 0);
    expect(currentExercise(s)?.name).toBe('Lateral Raise');
    expect(explainCurrent(s, 0)).toMatchObject({ kind: 'surprise', reason: 'Saves your chest for Bench Press.' });
  });

  it('labels a swap as counting toward the planned exercise', () => {
    const s = alternateCurrent(start('same-movement'), 0);
    const c = explainCurrent(s, 0);
    expect(c.kind).toBe('swap');
    expect(c.tag).toBe('Counts as Bench Press');
    expect(c.reason).toContain('chest');
  });

  it('marks a put-off exercise when it comes back, and keeps it visible meanwhile', () => {
    let s = alternateCurrent(start('priority'), 0);
    expect(explainCurrent(s, 0).reason).toBe('Bench Press stays in your plan for later.');
    s = completeCurrent(s, 0);
    expect(currentExercise(s)?.name).toBe('Bench Press');
    expect(explainCurrent(s, 0)).toMatchObject({ tag: 'Back from earlier', kind: 'returning' });
  });

  it('does not explain an exercise the user picked', () => {
    const s = selectExercise(start('performance'), 'ex-3');
    expect(explainCurrent(s, 0)).toMatchObject({ tag: 'Your pick', reason: null });
    expect(explainCurrent(completeCurrent(s, 0), 0).tag).not.toBe('Your pick');
  });

  it('explains priority picks', () => {
    const exercises = parseWorkout(DEMO_WORKOUTS[0].text).exercises.map((e) => (e.id === 'ex-3' ? { ...e, priority: 'high' as const } : e));
    const s = startSession({ workoutId: 'w', workoutName: 'Push', exercises, strategy: 'priority', timeLimit: null, now: 0 });
    expect(currentExercise(s)?.name).toBe('Lateral Raise');
    expect(explainCurrent(s, 0).reason).toBe('High priority — doing it first.');
  });

  it('every strategy gives at most one short line', () => {
    for (const strategy of ['same-movement', 'performance', 'priority', 'time'] as StrategyId[]) {
      let s = start(strategy, DEMO_WORKOUTS[0].text, strategy === 'time' ? 30 : null);
      for (let i = 0; i < 12 && s.finishedAt === null && s.currentId; i++) {
        const c = explainCurrent(s, 0);
        if (c.reason) expect(c.reason.length).toBeLessThan(70);
        s = i % 3 === 0 ? alternateCurrent(s, 0) : completeCurrent(s, 0);
      }
    }
  });
});

describe('feedback wording', () => {
  it('keeps swaps and put-offs distinguishable', () => {
    expect(feedbackText({ kind: 'alternate', exerciseId: 'ex-0', name: 'Bench Press' })).toBe('Bench Press put off · it stays in your plan');
    expect(feedbackText({ kind: 'alternate', exerciseId: 's', name: 'Dumbbell Bench Press', swap: true, forName: 'Bench Press' })).toBe(
      'Skipped Dumbbell Bench Press · Bench Press stays in your plan',
    );
    expect(feedbackText({ kind: 'done', exerciseId: 's', name: 'Chest Press Machine', swap: true, forName: 'Bench Press' })).toBe(
      '✓ Chest Press Machine done · counts as Bench Press',
    );
    expect(feedbackText({ kind: 'done', exerciseId: 'ex-1', name: 'Shoulder Press' })).toBe('✓ Shoulder Press done');
  });

  it('records the planned name on swap events', () => {
    let s = alternateCurrent(start('same-movement'), 0);
    s = completeCurrent(s, 0);
    expect(s.lastEvent).toMatchObject({ kind: 'done', swap: true, forName: 'Bench Press' });
  });
});
