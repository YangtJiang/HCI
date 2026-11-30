import { CATALOG_BY_ID } from './catalog';
import { estimateMinutes } from './estimate';
import { isShorthand, matchExercise, normalizeName } from './match';
import type { Exercise, ExerciseMeta, Workout } from './types';
import { pick } from '../i18n';

export interface ParsedLine {
  name: string;
  sets: number | null;
  reps: string | null;
  durationMinutes: number | null;
}

const UNIT = '(?:s|sec|secs|seconds|m|min|mins|minutes|秒|分钟|分)';
const REPS = `(\\d+(?:\\s*[-–/]\\s*\\d+)*(?:\\s*${UNIT})?|amrap|max|failure)`;

/** "3x8", "3 x 8-10", "4×30s", "3*12", "3xAMRAP" */
const SETS_X_REPS = new RegExp(`(\\d+)\\s*(?:x|×|\\*)\\s*${REPS}(?![a-z])`, 'i');
/** "3 sets of 8", "3 sets x 10 reps", "3 sets" */
const SETS_OF_REPS = new RegExp(`(\\d+)\\s*sets?(?:\\s*(?:of|x|×)?\\s*${REPS})?(?:\\s*reps?)?`, 'i');
/** "10 reps" */
const REPS_ONLY = /(\d+(?:\s*[-–]\s*\d+)?)\s*reps?\b/i;
/** "10 min", "20 minutes", "45s" (a duration with no sets) */
const DURATION = /(\d+(?:\.\d+)?)\s*(s|sec|secs|seconds|m|min|mins|minutes)\b/i;
/** Chinese: "3组8次", "4组 x 10", "3组" */
const SETS_ZH = /(\d+)\s*组\s*(?:[x×*]\s*)?(?:(\d+(?:\s*[-–~]\s*\d+)?)\s*(?:次|个|下)?)?/;
/** Chinese: "12次" */
const REPS_ZH = /(\d+(?:\s*[-–~]\s*\d+)?)\s*(?:次|个|下)/;
/** Chinese: "10分钟", "30秒" */
const DURATION_ZH = /(\d+(?:\.\d+)?)\s*(分钟|分|秒)/;

/** Parts of a line that are not part of the name: loads, RPE, notes in parentheses. */
const NOISE = [
  /\([^)]*\)/g,
  /\[[^\]]*\]/g,
  /@\s*[\d.]+\s*(?:lbs?|kg|#|%)?/gi,
  /\b\d+(?:\.\d+)?\s*(?:lbs?|kg|kgs|pounds|#|%)/gi,
  /\brpe\s*\d+(?:\.\d+)?/gi,
  /\brir\s*\d+/gi,
];

function cleanReps(r: string): string {
  return r.replace(/\s+/g, '').replace(/[–~]/, '-').replace(/秒$/, 's').replace(/(?:分钟|分)$/, 'min').replace(/^(\d+(?:\.\d+)?)(m|min|mins|minutes)$/i, '$1 min').replace(
    /^(\d+(?:\.\d+)?)(s|sec|secs|seconds)$/i,
    '$1s',
  ).replace(/^(amrap|max|failure)$/i, (m) => (m.toLowerCase() === 'amrap' ? 'AMRAP' : m.toLowerCase()));
}

/** Split text into exercise lines: newlines, semicolons, and commas that start a new name. */
export function splitLines(text: string): string[] {
  return text
    .split(/\r?\n|[;；]|[,，、](?=\s*[A-Za-z一-鿿])/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

/** A line that only names the workout, e.g. "Push day:" or "## Legs". */
export function isHeading(line: string): boolean {
  const t = line.trim();
  if (/^#+\s*\S/.test(t)) return true;
  if (/[:：]\s*$/.test(t) && !/\d/.test(t)) return true;
  if (/^(推|拉|腿|胸|背|肩|手臂|上肢|下肢|全身)(日|天|训练)?[:：]?$/.test(t)) return true;
  return /^(push|pull|legs?|upper|lower|full body|chest|back|arms?|shoulders?)(\s+(day|workout|session))?\s*:?$/i.test(t);
}

export function parseLine(raw: string): ParsedLine | null {
  let line = raw.replace(/^\s*(?:[-*•·]+|\d+\s*[.)]|\d+\s*-)\s*/, '').trim();
  for (const n of NOISE) line = line.replace(n, ' ');

  let sets: number | null = null;
  let reps: string | null = null;
  let durationMinutes: number | null = null;

  const sxr = line.match(SETS_X_REPS);
  const sor = sxr ? null : line.match(SETS_OF_REPS);
  const szh = sxr || sor ? null : line.match(SETS_ZH);
  if (szh) {
    sets = parseInt(szh[1], 10);
    reps = szh[2] ? cleanReps(szh[2]) : null;
    line = line.replace(szh[0], ' ');
  } else if (sxr) {
    sets = parseInt(sxr[1], 10);
    reps = cleanReps(sxr[2]);
    line = line.replace(sxr[0], ' ');
  } else if (sor) {
    sets = parseInt(sor[1], 10);
    reps = sor[2] ? cleanReps(sor[2]) : null;
    line = line.replace(sor[0], ' ');
  } else {
    const ro = line.match(REPS_ONLY) ?? line.match(REPS_ZH);
    if (ro) {
      reps = cleanReps(ro[1]);
      line = line.replace(ro[0], ' ');
    }
  }
  if (sets === null) {
    const d = line.match(DURATION) ?? line.match(DURATION_ZH);
    if (d) {
      const n = parseFloat(d[1]);
      durationMinutes = /^(m|分)/i.test(d[2]) ? n : n / 60;
      if (durationMinutes < 1) {
        reps = `${Math.round(n)}s`;
        durationMinutes = null;
      }
      line = line.replace(d[0], ' ');
    }
  }
  if (sets !== null && (sets < 1 || sets > 20)) sets = null;

  const name = line
    .replace(/\b(reps?|sets?|each( side| arm| leg)?|per side)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–:|,.：，。、]+|[\s\-–:|,.：，。、]+$/g, '')
    .replace(/^(?:每组|每边|每侧)|(?:每组|每边|每侧|组|次|个)$/g, '')
    .trim();
  if (!name || !/[a-z一-鿿]/i.test(name)) return null;
  return { name, sets, reps, durationMinutes };
}

/** Title-case words that are all lowercase; leave the user's own capitalization ("DB", "EZ") alone. */
export function tidyName(name: string): string {
  return name
    .split(' ')
    .map((w) => (w === w.toLowerCase() ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(' ');
}

/** Metadata the user corrected, remembered across workouts by normalized exercise name. */
export type MetaOverrides = Record<string, ExerciseMeta>;

export function overrideKey(name: string): string {
  return normalizeName(name);
}

export function buildExercise(line: ParsedLine, position: number, overrides: MetaOverrides = {}): Exercise {
  const result = matchExercise(line.name);
  const entry = result.entry;
  const name = entry && result.quality === 'exact' && isShorthand(line.name) ? entry.name : tidyName(line.name);
  const override = overrides[overrideKey(line.name)] ?? overrides[overrideKey(name)];
  const meta: ExerciseMeta = override
    ? { ...override, primary: [...override.primary], secondary: [...override.secondary] }
    : result.meta;
  const minutes = estimateMinutes({
    sets: line.sets,
    reps: line.reps,
    fatigue: meta.fatigue,
    movement: meta.movement,
    durationMinutes: line.durationMinutes,
    defaultMinutes: entry ? CATALOG_BY_ID[entry.id].defaultMinutes : undefined,
  });
  return {
    id: `ex-${position}`,
    name,
    sets: line.sets,
    reps: line.reps ?? (line.durationMinutes ? `${line.durationMinutes} min` : null),
    minutes,
    priority: null,
    position,
    catalogId: entry?.id ?? null,
    match: result.quality,
    ...(entry ? { equipment: entry.equipment } : {}),
    ...meta,
    ...(override ? { edited: { meta: true } } : {}),
  };
}

export interface ParseResult {
  title: string | null;
  exercises: Exercise[];
}

export function parseWorkout(text: string, overrides: MetaOverrides = {}): ParseResult {
  let title: string | null = null;
  const exercises: Exercise[] = [];
  for (const raw of splitLines(text)) {
    if (isHeading(raw)) {
      if (!title && exercises.length === 0) title = tidyName(raw.replace(/^#+\s*/, '').replace(/[:：]\s*$/, '').trim());
      continue;
    }
    const line = parseLine(raw);
    if (line) exercises.push(buildExercise(line, exercises.length, overrides));
  }
  return { title, exercises };
}

/** A short name based on what the workout mostly trains. */
export function suggestWorkoutName(exercises: Exercise[]): string {
  const score = { push: 0, pull: 0, legs: 0 };
  for (const e of exercises) {
    const ms = [...e.primary];
    if (ms.some((m) => ['chest', 'front-delts', 'side-delts', 'triceps'].includes(m))) score.push++;
    if (ms.some((m) => ['lats', 'upper-back', 'biceps', 'rear-delts', 'traps'].includes(m))) score.pull++;
    if (ms.some((m) => ['quads', 'glutes', 'hamstrings', 'calves', 'adductors'].includes(m))) score.legs++;
  }
  const total = score.push + score.pull + score.legs;
  if (total === 0) return pick('Workout', '训练');
  const [top, n] = (Object.entries(score) as [keyof typeof score, number][]).sort((a, b) => b[1] - a[1])[0];
  if (n / total < 0.6) return score.push + score.pull > 0 && score.legs === 0 ? pick('Upper body', '上肢') : pick('Full body', '全身');
  return pick({ push: 'Push day', pull: 'Pull day', legs: 'Leg day' }, { push: '推日', pull: '拉日', legs: '腿日' })[top];
}

export function createWorkout(text: string, overrides: MetaOverrides, now: number, id?: string): Workout {
  const { title, exercises } = parseWorkout(text, overrides);
  return {
    id: id ?? `w-${now.toString(36)}`,
    name: title ?? suggestWorkoutName(exercises),
    text,
    exercises,
    updatedAt: now,
  };
}

/**
 * Re-parse edited text while keeping priorities and hand edits for exercises whose
 * name is unchanged, so going back to fix a typo doesn't lose work.
 */
export function reparseWorkout(prev: Workout, text: string, overrides: MetaOverrides, now: number): Workout {
  const next = createWorkout(text, overrides, now, prev.id);
  const byName = new Map(prev.exercises.map((e) => [normalizeName(e.name), e]));
  next.exercises = next.exercises.map((e) => {
    const old = byName.get(normalizeName(e.name));
    if (!old) return e;
    return { ...e, priority: old.priority, ...(old.edited?.minutes && e.sets === old.sets ? { minutes: old.minutes } : {}) };
  });
  return next;
}
