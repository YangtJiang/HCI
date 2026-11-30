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
import { pick } from '../i18n';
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
  const names = muscles.slice(0, 2).map((m) => pick(MUSCLE_LABELS[m].toLowerCase(), MUSCLE_LABELS[m]));
  return names.join(pick(' and ', '和'));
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
    if (saved.length) return pick(`Saves your ${muscleText(saved)} for ${t.name}.`, `为${t.name}保留${muscleText(saved)}体力。`);
  }
  return null;
}

function swapContext(s: Session, cur: Exercise): CardContext {
  const planned = s.exercises.find((e) => e.id === cur.replaces);
  if (!planned) return NONE;
  const shared = cur.primary.filter((m) => planned.primary.includes(m));
  let reason = shared.length
    ? pick(`Works your ${muscleText(shared)} like ${planned.name}.`, `和${planned.name}一样练${muscleText(shared)}。`)
    : pick(`A similar movement to ${planned.name}.`, `与${planned.name}动作相似。`);
  if (cur.catalogId && acceptedBefore(s.prefs, planned, cur.catalogId) > 0) {
    reason = pick(`You've used it for ${planned.name} before.`, `你以前用它代替过${planned.name}。`);
  } else if (isFamiliar(s.prefs, cur.catalogId)) {
    reason = `${reason.slice(0, -1)}${pick(" · you've done it before.", ' · 你做过这个动作。')}`;
  }
  return { tag: pick(`Counts as ${planned.name}`, `算作${planned.name}`), reason, kind: 'swap' };
}

function surpriseReason(s: Session, cur: Exercise, expected: Exercise, remaining: Exercise[], displaced: Exercise | null, now: number): string | null {
  const protect = () => protectionReason(cur, expected, remaining, displaced);
  switch (s.strategy) {
    case 'performance':
      return (
        protect() ??
        (sensitivity(cur) > sensitivity(expected) + 0.05 ? pick('Demanding lift — best done while you’re fresh.', '大重量动作，趁体力充沛先做。') : null)
      );
    case 'priority':
      if (cur.priority === 'high' && expected.priority !== 'high') return pick('High priority — doing it first.', '优先级高，先做。');
      if (expected.priority === 'low' && cur.priority !== 'low') {
        return pick(`${expected.name} is low priority, so it waits.`, `${expected.name}优先级低，放到后面。`);
      }
      return protect();
    case 'time': {
      const left = minutesLeft(s, now);
      if (left !== null && !timeBudgetSet(remaining, left).has(expected.id)) {
        const m = Math.round(left);
        return pick(`${expected.name} may not fit in the ${m} min left.`, `剩下 ${m} 分钟可能做不完${expected.name}。`);
      }
      if (s.lastEvent?.kind === 'alternate' && cur.minutes < expected.minutes) {
        return pick(`Quick one (~${cur.minutes} min) while you wait.`, `先做个快的（约 ${cur.minutes} 分钟），顺便等一等。`);
      }
      return protect() ?? pick('Most value for the time you have.', '在有限时间里收益最大。');
    }
    case 'same-movement':
      if (displaced && similarity(cur, displaced) >= 0.5) {
        const shared = cur.primary.filter((m) => displaced.primary.includes(m));
        return shared.length
          ? pick(`Works your ${muscleText(shared)} while ${displaced.name} waits.`, `等${displaced.name}的时候先练${muscleText(shared)}。`)
          : pick(`Close to ${displaced.name}.`, `与${displaced.name}相近。`);
      }
      return protect();
  }
}

/** Tag and reason for the current card. */
export function explainCurrent(s: Session, now: number): CardContext {
  const cur = currentExercise(s);
  if (!cur || s.finishedAt !== null) return NONE;
  if (cur.replaces) return swapContext(s, cur);
  if (s.chosenByUser) return { tag: pick('Your pick', '你选的'), reason: null, kind: 'chosen' };

  const remaining = remainingExercises(s.exercises, s.doneIds);
  const displaced = s.displacedId && s.displacedId !== cur.id ? remaining.find((e) => e.id === s.displacedId) ?? null : null;
  const deferNote = displaced ? pick(`${displaced.name} stays in your plan for later.`, `${displaced.name}仍在计划中，稍后再做。`) : null;

  if (s.deferrals[cur.id]) return { tag: pick('Back from earlier', '之前推后的'), reason: null, kind: 'returning' };

  const completed = s.doneIds.length;
  const expected = remaining.find((e) => !isHeld(s.deferrals[e.id], completed)) ?? null;
  if (!expected || expected.id === cur.id) return { tag: null, reason: deferNote, kind: deferNote ? 'next' : 'none' };

  const reason = surpriseReason(s, cur, expected, remaining, displaced, now);
  if (reason) return { tag: null, reason, kind: 'surprise' };
  return { tag: null, reason: deferNote, kind: deferNote ? 'next' : 'none' };
}

/** Feedback line after Done / Alternate, worded so a swap and a put-off are never confused. */
export function feedbackText(e: NonNullable<Session['lastEvent']>): string {
  if (e.kind === 'done') {
    return e.swap && e.forName
      ? pick(`✓ ${e.name} done · counts as ${e.forName}`, `✓ ${e.name} 完成 · 算作${e.forName}`)
      : pick(`✓ ${e.name} done`, `✓ ${e.name} 完成`);
  }
  if (e.swap) {
    return e.forName
      ? pick(`Skipped ${e.name} · ${e.forName} stays in your plan`, `已跳过 ${e.name} · ${e.forName}仍在计划中`)
      : pick(`Skipped ${e.name}`, `已跳过 ${e.name}`);
  }
  return pick(`${e.name} put off · it stays in your plan`, `${e.name} 已推后 · 仍在计划中`);
}
