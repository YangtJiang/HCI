import { describe, expect, it } from 'vitest';
import library from '../data/exercise-library.json';
import zhNames from '../data/exercise-names-zh.json';
import { DEMO_WORKOUTS_ZH } from './demos';
import { createWorkout, parseLine, parseWorkout } from './parse';

const one = (text: string) => parseWorkout(text).exercises[0];

describe('Chinese input', () => {
  it('has Chinese names for every library exercise, and none for unknown ids', () => {
    const ids = new Set(library.exercises.map((e) => e.id));
    const names = (zhNames as { names: Record<string, string[]> }).names;
    for (const id of ids) expect(names[id]?.length, id).toBeGreaterThan(0);
    for (const id of Object.keys(names)) expect(ids.has(id), id).toBe(true);
  });

  it('recognizes every exercise in the Chinese examples', () => {
    for (const demo of DEMO_WORKOUTS_ZH) {
      for (const e of parseWorkout(demo.text).exercises) expect(e.catalogId, `${demo.label}: ${e.name}`).not.toBeNull();
    }
    expect(parseWorkout(DEMO_WORKOUTS_ZH[0].text).exercises.map((e) => e.catalogId)).toEqual([
      'bench-press',
      'incline-db-press',
      'shoulder-press',
      'lateral-raise',
      'triceps-pushdown',
    ]);
  });

  it('reads Chinese sets, reps and durations', () => {
    expect(parseLine('卧推 3组8次')).toEqual({ name: '卧推', sets: 3, reps: '8', durationMinutes: null });
    expect(parseLine('深蹲 4组 x 6-8')).toMatchObject({ name: '深蹲', sets: 4, reps: '6-8' });
    expect(parseLine('面拉 3组')).toMatchObject({ name: '面拉', sets: 3, reps: null });
    expect(parseLine('跑步 10分钟')).toMatchObject({ name: '跑步', sets: null, durationMinutes: 10 });
    expect(parseLine('平板支撑 3x45秒')).toMatchObject({ name: '平板支撑', sets: 3, reps: '45s' });
    expect(parseLine('侧平举 15次')).toMatchObject({ name: '侧平举', reps: '15' });
    expect(one('跑步 10分钟')).toMatchObject({ catalogId: 'treadmill', reps: '10 min', minutes: 10 });
  });

  it('matches longer Chinese names that contain a known one', () => {
    expect(one('宽距高位下拉 3x10')).toMatchObject({ catalogId: 'lat-pulldown', match: 'close' });
    expect(one('慢速哑铃卧推 3x10').catalogId).toBe('db-bench-press');
  });

  it('splits on Chinese punctuation and reads Chinese headings', () => {
    expect(parseWorkout('卧推 3x8，深蹲 4x6；硬拉 3x5、引体向上 3x8').exercises.map((e) => e.catalogId)).toEqual([
      'bench-press',
      'back-squat',
      'deadlift',
      'pull-up',
    ]);
    expect(createWorkout('推日：\n卧推 3x8', {}, 1).name).toBe('推日');
    expect(createWorkout('练胸：\n卧推 3x8', {}, 1).name).toBe('练胸');
  });

  it('mixed Chinese and English lines both work', () => {
    expect(parseWorkout('Bench Press 3x8\n高位下拉 3x10').exercises.map((e) => e.catalogId)).toEqual(['bench-press', 'lat-pulldown']);
  });
});
