/**
 * Short, plain-language context for the exercise on the card.
 *
 * User testing showed that (1) swaps must say clearly that they count as the planned
 * exercise, (2) put-off exercises must visibly stay in the plan, and (3) a surprising pick
 * ("Lateral Raise first?") makes sense once the reason is given. To keep the companion
 * minimal, the card gets at most one tag and one reason line, and a reason only when the
 * pick is not simply "the next exercise in your plan".
 *
 * Pure: derived from the session alone.
 */
import { MUSCLE_LABELS } from '../domain/labels';
import type { Exercise, Muscle } from '../domain/types';
import { interference, sensitivity, similarity } from '../engine/features';
import { acceptedBefore, isFamiliar } from '../engine/preferences';
import { isHeld, remainingExercises, timeBudgetSet } from '../engine/rank';
import { currentExercise, minutesLeft, type Session } from './session';

export interface CardContext {
  /** Short label above the exercise name, e.g. "Counts as Bench Press". */
  tag: string | null;
  /** One line under the card explaining the pick, e.g. "Saves your chest for Bench Press." */
  reason: string | null;
  kind: 'swap' | 'returning' | 'chosen' | 'surprise' | 'next' | 'none';
}

const NONE: CardContext = { tag: null, reason: null, kind: 'none' };

/** Minimum drop in estimated interference for a "saves your X" explanation. */
const MIN_SAVING = 0.15;

export function muscleText(muscles: Muscle[]): string {
  const names = muscles.slice(0, 2).map((m) => MUSCLE_LABELS[m].toLowerCase());
  return names.join(' and ');
}

function loads(e: Exercise, m: Muscle): boolean {
  return e.primary.includes(m) || e.secondary.includes(m);
}

/**
 * "Saves your chest for Bench Press": the plan's next exercise would tire muscles that an
 * important remaining exercise needs, and the pick doesn't.
 */
function protectionReason(cur: Exercise, expected: Exercise, remaining: Exercise[], displaced: Exercise | null): string | null {
  const slot = cur.replaces ?? cur.id;
  const others = remaining.filter((t) => t.id !== slot && t.id !== expected.id);
  const targets = [
    ...(displaced && displaced.id !== slot ? [displaced] : []),
    ...others
      .filter((t) => t.id !== displaced?.id)
      .sort((a, b) => sensitivity(b) - sensitivity(a) || a.position - b.position)
      .slice(0, 3),
  ];
  for (const t of targets) {
    if (interference(expected, t) - interference(cur, t) < MIN_SAVING) continue;
    const saved = t.primary.filter((m) => loads(expected, m) && !loads(cur, m));
    if (saved.length) return `Saves your ${muscleText(saved)} for ${t.name}.`;
  }
  return null;
}

function swapContext(s: Session, cur: Exercise): CardContext {
  const planned = s.exercises.find((e) => e.id === cur.replaces);
  if (!planned) return NONE;
  const shared = cur.primary.filter((m) => planned.primary.includes(m));
  let reason = shared.length ? `Works your ${muscleText(shared)} like ${planned.name}.` : `A similar movement to ${planned.name}.`;
  if (cur.catalogId && acceptedBefore(s.prefs, planned, cur.catalogId) > 0) reason = `You've used it for ${planned.name} before.`;
  else if (isFamiliar(s.prefs, cur.catalogId)) reason = `${reason.slice(0, -1)} · you've done it before.`;
  return { tag: `Counts as ${planned.name}`, reason, kind: 'swap' };
}

function surpriseReason(s: Session, cur: Exercise, expected: Exercise, remaining: Exercise[], displaced: Exercise | null, now: number): string | null {
  const protect = () => protectionReason(cur, expected, remaining, displaced);
  switch (s.strategy) {
    case 'performance':
      return (
        protect() ??
        (sensitivity(cur) > sensitivity(expected) + 0.05 ? 'Demanding lift — best done while you’re fresh.' : null)
      );
    case 'priority':
      if (cur.priority === 'high' && expected.priority !== 'high') return 'High priority — doing it first.';
      if (expected.priority === 'low' && cur.priority !== 'low') return `${expected.name} is low priority, so it waits.`;
      return protect();
    case 'time': {
      const left = minutesLeft(s, now);
      if (left !== null && !timeBudgetSet(remaining, left).has(expected.id)) {
        return `${expected.name} may not fit in the ${Math.round(left)} min left.`;
      }
      if (s.lastEvent?.kind === 'alternate' && cur.minutes < expected.minutes) return `Quick one (~${cur.minutes} min) while you wait.`;
      return protect() ?? 'Most value for the time you have.';
    }
    case 'same-movement':
      if (displaced && similarity(cur, displaced) >= 0.5) {
        const shared = cur.primary.filter((m) => displaced.primary.includes(m));
        return shared.length ? `Works your ${muscleText(shared)} while ${displaced.name} waits.` : `Close to ${displaced.name}.`;
      }
      return protect();
  }
}

/** Tag and reason for the current card. */
export function explainCurrent(s: Session, now: number): CardContext {
  const cur = currentExercise(s);
  if (!cur || s.finishedAt !== null) return NONE;
  if (cur.replaces) return swapContext(s, cur);
  if (s.chosenByUser) return { tag: 'Your pick', reason: null, kind: 'chosen' };

  const remaining = remainingExercises(s.exercises, s.doneIds);
  const displaced = s.displacedId && s.displacedId !== cur.id ? remaining.find((e) => e.id === s.displacedId) ?? null : null;
  const deferNote = displaced ? `${displaced.name} stays in your plan for later.` : null;

  if (s.deferrals[cur.id]) return { tag: 'Back from earlier', reason: null, kind: 'returning' };

  const completed = s.doneIds.length;
  const expected = remaining.find((e) => !isHeld(s.deferrals[e.id], completed)) ?? null;
  if (!expected || expected.id === cur.id) return { tag: null, reason: deferNote, kind: deferNote ? 'next' : 'none' };

  const reason = surpriseReason(s, cur, expected, remaining, displaced, now);
  if (reason) return { tag: null, reason, kind: 'surprise' };
  return { tag: null, reason: deferNote, kind: deferNote ? 'next' : 'none' };
}

/** Feedback line after Done / Alternate, worded so a swap and a put-off are never confused. */
export function feedbackText(e: NonNullable<Session['lastEvent']>): string {
  if (e.kind === 'done') return e.swap && e.forName ? `✓ ${e.name} done · counts as ${e.forName}` : `✓ ${e.name} done`;
  if (e.swap) return e.forName ? `Skipped ${e.name} · ${e.forName} stays in your plan` : `Skipped ${e.name}`;
  return `${e.name} put off · it stays in your plan`;
}
