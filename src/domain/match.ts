import { CATALOG, type CatalogEntry } from './catalog';
import type { ExerciseMeta, MatchQuality, Movement, Muscle } from './types';

/** Token-level abbreviation expansion, applied after lowercasing. */
const ABBREVIATIONS: Record<string, string> = {
  db: 'dumbbell',
  dbs: 'dumbbell',
  bb: 'barbell',
  kb: 'kettlebell',
  bw: 'bodyweight',
  ohp: 'overhead press',
  rdl: 'romanian deadlift',
  rdls: 'romanian deadlift',
  sldl: 'stiff leg deadlift',
  cgbp: 'close grip bench press',
  bss: 'bulgarian split squat',
  dl: 'deadlift',
  tri: 'tricep',
  tris: 'tricep',
  bi: 'bicep',
  bis: 'bicep',
  inc: 'incline',
  dec: 'decline',
  ext: 'extension',
  alt: 'alternating',
  pullup: 'pull up',
  pullups: 'pull up',
  chinup: 'chin up',
  chinups: 'chin up',
  pushup: 'push up',
  pushups: 'push up',
  situp: 'sit up',
  situps: 'sit up',
  pulldown: 'pull down',
  pulldowns: 'pull down',
  pushdown: 'push down',
  pushdowns: 'push down',
  pressdown: 'push down',
  pressdowns: 'push down',
  warmup: 'warm up',
  cooldown: 'cool down',
  flye: 'fly',
  flyes: 'fly',
  flies: 'fly',
  pec: 'pec',
  pecs: 'chest',
  tbar: 't bar',
  skullcrusher: 'skull crusher',
  skullcrushers: 'skull crusher',
  stairmaster: 'stair master',
};

/** Filler words that don't change what exercise it is. */
const STOP_WORDS = new Set(['the', 'a', 'of', 'with', 'on', 'and', 'machine', 'seated', 'standing', 'weighted', 'heavy', 'light']);
const KEEP_TOKENS = new Set(['press', 'cross', 'grass', 'abs', 'biceps', 'triceps', 'glutes']);

function singular(token: string): string {
  if (KEEP_TOKENS.has(token) || token.length <= 2) return token;
  if (token.endsWith('ches') || token.endsWith('shes')) return token.slice(0, -2);
  if (token.endsWith('ves')) return token.slice(0, -3) + 'f';
  if (token.endsWith('ss')) return token;
  if (token.endsWith('s')) return token.slice(0, -1);
  return token;
}

/** Lowercase, strip punctuation, expand abbreviations, singularize. Deterministic. */
export function normalizeName(raw: string): string {
  const base = raw
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9一-鿿]+/g, ' ')
    .trim();
  const tokens: string[] = [];
  for (const t of base.split(' ')) {
    if (!t) continue;
    const expanded = ABBREVIATIONS[t] ?? t;
    for (const x of expanded.split(' ')) tokens.push(singular(x));
  }
  return tokens.join(' ');
}

/**
 * True when the text is shorthand (a single word like "bench", or uses an abbreviation like
 * "DB" or "OHP"), so showing the full library name is clearer than the user's own text.
 */
export function isShorthand(raw: string): boolean {
  if (CJK.test(raw)) return false; // Chinese names are kept as the user wrote them
  const tokens = raw.toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
  return tokens.length <= 1 || tokens.some((t) => t in ABBREVIATIONS && ABBREVIATIONS[t] !== t);
}

function tokensOf(normalized: string, dropStopWords: boolean): string[] {
  const all = normalized.split(' ').filter(Boolean);
  if (!dropStopWords) return all;
  const kept = all.filter((t) => !STOP_WORDS.has(t));
  return kept.length > 0 ? kept : all;
}

/** Levenshtein distance ≤ 1 check (one edit), used to forgive small typos in longer words. */
function withinOneEdit(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

function tokenEq(a: string, b: string): boolean {
  // No typo tolerance for Chinese: one character is a whole word (宽 "wide" vs 窄 "narrow").
  if (CJK.test(a) || CJK.test(b)) return a === b;
  return a === b || (a.length >= 5 && b.length >= 5 && withinOneEdit(a, b));
}

interface AliasIndexEntry {
  entry: CatalogEntry;
  normalized: string;
  tokens: string[];
}

const ALIAS_INDEX: AliasIndexEntry[] = CATALOG.flatMap((entry) =>
  [entry.name, entry.id.replace(/-/g, ' '), ...entry.aliases].map((alias) => {
    const normalized = normalizeName(alias);
    return { entry, normalized, tokens: tokensOf(normalized, true) };
  }),
);

const EXACT: Map<string, CatalogEntry> = new Map();
for (const a of ALIAS_INDEX) if (!EXACT.has(a.normalized)) EXACT.set(a.normalized, a.entry);

export interface MatchResult {
  entry: CatalogEntry | null;
  quality: MatchQuality;
  meta: ExerciseMeta;
}

const CJK = /[一-鿿]/;

const FALLBACK_META: ExerciseMeta = { movement: 'other', primary: [], secondary: [], fatigue: 3 };

/**
 * Identify an exercise name:
 *   1. exact match on a normalized name/alias
 *   2. token match: an alias fully contained in the input (e.g. "paused bench press"),
 *      or high token overlap, forgiving one-letter typos in longer words
 *   3. keyword rules that guess the movement and muscles
 *   4. neutral fallback metadata
 */
export function matchExercise(rawName: string): MatchResult {
  const normalized = normalizeName(rawName);
  const exact = EXACT.get(normalized);
  if (exact) return { entry: exact, quality: 'exact', meta: metaOf(exact) };

  const input = tokensOf(normalized, true);
  let best: { a: AliasIndexEntry; score: number } | null = null;
  for (const a of ALIAS_INDEX) {
    const common = a.tokens.filter((t) => input.some((u) => tokenEq(t, u))).length;
    if (common === 0) continue;
    const coverage = common / a.tokens.length;
    const precision = common / input.length;
    const score = coverage === 1 ? 0.6 + 0.4 * precision : 0.6 * (common / (a.tokens.length + input.length - common));
    if (
      !best ||
      score > best.score + 1e-9 ||
      (Math.abs(score - best.score) <= 1e-9 && a.tokens.length > best.a.tokens.length)
    ) {
      best = { a, score };
    }
  }
  if (best && best.score >= 0.6) return { entry: best.a.entry, quality: 'close', meta: metaOf(best.a.entry) };

  // Chinese has no spaces between words: accept the longest Chinese name contained in the
  // input, e.g. "宽距高位下拉" → 高位下拉 (Lat Pulldown).
  if (CJK.test(normalized)) {
    const compact = normalized.replace(/ /g, '');
    let hit: AliasIndexEntry | null = null;
    for (const a of ALIAS_INDEX) {
      if (a.normalized.length >= 2 && CJK.test(a.normalized) && compact.includes(a.normalized)) {
        if (!hit || a.normalized.length > hit.normalized.length) hit = a;
      }
    }
    if (hit) return { entry: hit.entry, quality: 'close', meta: metaOf(hit.entry) };
  }

  const guessed = guessFromKeywords(input);
  if (guessed) return { entry: null, quality: 'guess', meta: guessed };
  return { entry: null, quality: 'unknown', meta: { ...FALLBACK_META } };
}

function metaOf(c: CatalogEntry): ExerciseMeta {
  return { movement: c.movement, primary: [...c.primary], secondary: [...c.secondary], fatigue: c.fatigue };
}

const MUSCLE_WORDS: [string[], Muscle[]][] = [
  [['chest', 'pec'], ['chest']],
  [['shoulder', 'delt'], ['front-delts', 'side-delts']],
  [['rear'], ['rear-delts']],
  [['tricep', 'triceps'], ['triceps']],
  [['bicep', 'biceps'], ['biceps']],
  [['forearm', 'grip', 'wrist'], ['forearms']],
  [['lat'], ['lats']],
  [['back'], ['upper-back', 'lats']],
  [['trap'], ['traps']],
  [['quad'], ['quads']],
  [['glute', 'glutes', 'hip'], ['glutes']],
  [['hamstring', 'ham'], ['hamstrings']],
  [['calf'], ['calves']],
  [['ab', 'abs', 'core'], ['abs']],
  [['oblique'], ['obliques']],
  [['leg'], ['quads', 'glutes']],
];

const MOVEMENT_WORDS: [string[], Movement, Muscle[]][] = [
  [['warm'], 'warmup', []],
  [['stretch', 'mobility', 'foam', 'yoga', 'cool'], 'mobility', []],
  [['run', 'bike', 'cardio', 'sprint', 'walk', 'swim', 'hiit'], 'cardio', []],
  [['plank', 'crunch', 'twist', 'hollow'], 'core', ['abs']],
  [['carry', 'walk'], 'carry', ['forearms', 'traps']],
  [['deadlift', 'hinge', 'thrust', 'bridge', 'swing'], 'hinge', ['hamstrings', 'glutes']],
  [['squat'], 'squat', ['quads', 'glutes']],
  [['lunge', 'split', 'step'], 'lunge', ['quads', 'glutes']],
  [['row'], 'horizontal-pull', ['upper-back', 'lats']],
  [['pull', 'chin'], 'vertical-pull', ['lats']],
  [['raise', 'fly', 'curl', 'extension', 'kickback', 'shrug'], 'isolation', []],
  [['overhead', 'military'], 'vertical-push', ['front-delts']],
  [['press', 'push', 'dip'], 'horizontal-push', ['chest']],
];

/** Conservative keyword guess; returns null if nothing is recognizable. */
function guessFromKeywords(tokens: string[]): ExerciseMeta | null {
  const has = (words: string[]) => tokens.some((t) => words.includes(t));
  const muscles: Muscle[] = [];
  for (const [words, ms] of MUSCLE_WORDS) if (has(words)) for (const m of ms) if (!muscles.includes(m)) muscles.push(m);

  let movement: Movement | null = null;
  let movementMuscles: Muscle[] = [];
  for (const [words, mv, ms] of MOVEMENT_WORDS) {
    if (has(words)) {
      movement = mv;
      movementMuscles = ms;
      break;
    }
  }
  if (!movement && muscles.length === 0) return null;

  // "Shoulder press" style: a press with shoulder words is overhead.
  if (movement === 'horizontal-push' && muscles.includes('front-delts') && !muscles.includes('chest')) {
    movement = 'vertical-push';
    movementMuscles = ['front-delts'];
  }
  const primary = muscles.length > 0 ? muscles.slice(0, 2) : movementMuscles;
  const resolved: Movement = movement ?? 'isolation';
  const fatigue = resolved === 'isolation' || resolved === 'core' || resolved === 'mobility' || resolved === 'warmup' ? 2 : 3;
  return { movement: resolved, primary, secondary: [], fatigue };
}
