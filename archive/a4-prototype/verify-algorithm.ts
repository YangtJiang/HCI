// Sanity checks for the recommender. Run: npm run verify
import assert from 'node:assert/strict';
import { ROUTINE, BLOCKED_EXERCISE_ID, MINUTES_REMAINING, SUBSTITUTES } from '../src/logic/data.ts';
import { planForUserType, projectWorkout, recommendNextExercise } from '../src/logic/recommend.ts';

const run = (minutesRemaining: number) =>
  recommendNextExercise({ routine: ROUTINE, blockedExerciseId: BLOCKED_EXERCISE_ID, minutesRemaining });

// Every time budget from 0 to 30 minutes.
for (let t = 0; t <= 30; t++) {
  const r = run(t);
  if (r.pick) {
    assert.ok(r.pick.minutes <= t, `time constraint violated at ${t} min`);
    assert.notEqual(r.pick.id, BLOCKED_EXERCISE_ID, 'recommended the blocked exercise');
    assert.equal(r.pick.completed, false, 'recommended a completed exercise');
  }
  const feasible = ROUTINE.some((e) => !e.completed && e.id !== BLOCKED_EXERCISE_ID && e.minutes <= t);
  assert.equal(!!r.pick, feasible);
  assert.deepEqual(run(t).pick?.id, r.pick?.id, 'not deterministic');

  const proj = projectWorkout(ROUTINE, r.pick, t);
  assert.ok(proj.minutesUsed <= t, `projection exceeds ${t} min`);
  if (r.pick) assert.equal(proj.planned[0].id, r.pick.id);
}

assert.equal(run(15).pick?.id, 'lateral', 'High-priority Lateral Raise should win at 15 min');
assert.equal(run(7).pick?.id, 'triceps', 'Lateral Raise (8 min) must be excluded with 7 min left');
assert.equal(run(6).pick, null, 'nothing fits in 6 min');

const r = run(MINUTES_REMAINING);
const proj = projectWorkout(ROUTINE, r.pick, MINUTES_REMAINING);
console.log('✓ All checks passed for time budgets 0–30 min.\n');
for (const c of r.ranked) console.log(`  ${c.exercise.name.padEnd(17)} ${c.priority} − ${c.orderPenalty} = ${c.total}`);
console.log(`  Why: ${r.why}`);
console.log(`  Projected: ${proj.planned.map((e) => e.name).join(' → ')} (${proj.minutesUsed} min) | no time: ${proj.dropped.map((e) => e.name).join(', ')}`);

// Every user-type path respects the time limit at every budget.
for (const type of ['time', 'routine', 'order'] as const) {
  for (let t = 0; t <= 30; t++) {
    const plan = planForUserType(type, {
      routine: ROUTINE, blockedExerciseId: BLOCKED_EXERCISE_ID, minutesRemaining: t, substitutes: SUBSTITUTES,
    });
    assert.ok(plan.minutesUsed <= t, `${type}: plan exceeds ${t} min`);
    if (plan.next) assert.ok(plan.next.minutes <= t, `${type}: next exceeds ${t} min`);
    if (type === 'time' && plan.next) assert.notEqual(plan.next.id, BLOCKED_EXERCISE_ID);
  }
  const plan = planForUserType(type, {
    routine: ROUTINE, blockedExerciseId: BLOCKED_EXERCISE_ID, minutesRemaining: MINUTES_REMAINING, substitutes: SUBSTITUTES,
  });
  const seq = plan.rows.filter((r) => r.state === 'next' || r.state === 'planned').map((r) => r.name).join(' → ');
  const dropped = plan.rows.filter((r) => r.state === 'dropped').map((r) => r.name).join(', ');
  console.log(`\n[${type}] ${seq} (${plan.minutesUsed} min) | dropped: ${dropped}\n  Why: ${plan.why}${plan.fallback ? `\n  Fallback: ${plan.fallback}` : ''}`);
}
