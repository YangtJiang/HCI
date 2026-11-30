import { describe, expect, it } from 'vitest';
import { CATALOG, toCatalogEntry } from '../domain/catalog';
import { normalizeName } from '../domain/match';
import { parseWorkout } from '../domain/parse';
import { similarity } from './features';
import { findSubstitutes, MIN_SWAP_SIMILARITY } from './substitutes';

const one = (text: string) => parseWorkout(text).exercises[0];

describe('exercise library', () => {
  it('has a large set of valid, uniquely named exercises', () => {
    expect(CATALOG.length).toBeGreaterThan(150);
    const ids = new Set<string>();
    const names = new Map<string, string>();
    for (const c of CATALOG) {
      expect(ids.has(c.id)).toBe(false);
      ids.add(c.id);
      for (const alias of [c.name, ...c.aliases]) {
        const key = normalizeName(alias);
        expect(names.get(key) ?? c.id, `"${alias}" is used by two exercises`).toBe(c.id);
        names.set(key, c.id);
      }
    }
  });

  it('covers every movement type used for swaps', () => {
    const movements = new Set(CATALOG.map((c) => c.movement));
    for (const m of ['horizontal-push', 'vertical-push', 'horizontal-pull', 'vertical-pull', 'squat', 'hinge', 'lunge', 'isolation', 'core', 'cardio']) {
      expect(movements.has(m as never)).toBe(true);
    }
  });

  it('tolerates bad rows', () => {
    expect(toCatalogEntry({ name: 'No id' })).toBeNull();
    expect(toCatalogEntry({ id: 'x', name: 'X', movement: 'nope', primary: ['chest', 'elbows'], fatigue: 9 })).toMatchObject({
      movement: 'other',
      primary: ['chest'],
      fatigue: 5,
      equipment: 'other',
    });
  });
});

describe('findSubstitutes', () => {
  it('suggests similar exercises with the same sets and reps', () => {
    const bench = one('Bench Press 4x6');
    const subs = findSubstitutes(bench, new Set());
    expect(subs).toHaveLength(3);
    for (const s of subs) {
      expect(s.catalogId).not.toBe('bench-press');
      expect(s.replaces).toBe(bench.id);
      expect(s.position).toBe(bench.position);
      expect(s.sets).toBe(4);
      expect(s.reps).toBe('6');
      expect(similarity(s, bench)).toBeGreaterThanOrEqual(MIN_SWAP_SIMILARITY);
      expect(s.movement).toBe('horizontal-push');
    }
    // Prefers different equipment for variety.
    expect(subs[0].equipment).not.toBe('barbell');
  });

  it('finds swaps for pulls, legs, and isolation work', () => {
    expect(findSubstitutes(one('Lat Pulldown 3x10'), new Set())[0].movement).toBe('vertical-pull');
    expect(findSubstitutes(one('Leg Press 3x12'), new Set())[0].primary).toContain('quads');
    expect(findSubstitutes(one('Lateral Raise 3x12'), new Set())[0].primary).toContain('side-delts');
    expect(findSubstitutes(one('Treadmill 15 min'), new Set())[0].movement).toBe('cardio');
  });

  it('skips excluded exercises and respects the limit', () => {
    const bench = one('Bench Press 3x8');
    const first = findSubstitutes(bench, new Set());
    const rest = findSubstitutes(bench, new Set([first[0].catalogId!]), 2);
    expect(rest).toHaveLength(2);
    expect(rest.map((s) => s.catalogId)).not.toContain(first[0].catalogId);
    expect(findSubstitutes(bench, new Set(), 0)).toEqual([]);
  });

  it('never swaps warm-ups, stretches, or unknown exercises', () => {
    expect(findSubstitutes(one('Warm-up 5 min'), new Set())).toEqual([]);
    expect(findSubstitutes(one('Stretching 5 min'), new Set())).toEqual([]);
    expect(findSubstitutes(one('Mystery Move 3x8'), new Set())).toEqual([]);
  });

  it('is deterministic', () => {
    const bench = one('Bench Press 3x8');
    expect(findSubstitutes(bench, new Set())).toEqual(findSubstitutes(bench, new Set()));
  });
});
