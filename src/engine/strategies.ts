/**
 * The four strategies are weightings over one shared feature set (see rank.ts).
 * A strategy never removes candidates — it only orders them.
 */
import type { StrategyId } from '../domain/types';

export interface CandidateFeatures {
  /** 1 = next in the original order, 0 = last remaining. */
  order: number;
  /** Similarity to the exercise the user most recently put off (0 if none). */
  similarity: number;
  /** Explicit priority: high 1, neutral 0.5, low 0. */
  priority: number;
  /** How much this exercise benefits from being done fresh. */
  sensitivity: number;
  /** Fatigue this would cause to important remaining exercises (worst case + average). */
  damage: number;
  /** Fatigue this would cause to a remaining high-priority demanding lift. */
  guard: number;
  /** Importance per minute, relative to the other candidates. */
  density: number;
  /** 1 if it belongs in the best set that fits the time left (time limit only). */
  fit: number;
  /** 1 = shortest candidate, 0 = longest. */
  quickness: number;
  /** Times Alternate was chosen on it beyond the first. */
  deferrals: number;
  /** 1 for a swap from the exercise library (not in the user's plan). */
  offPlan: number;
}

export type Weights = Partial<Record<keyof CandidateFeatures, number>>;

export interface StrategyContext {
  hasTimeLimit: boolean;
  /** True right after an Alternate: the user is between plans and wants something to do now. */
  afterAlternate: boolean;
}

export interface Strategy {
  id: StrategyId;
  weights: (ctx: StrategyContext) => Weights;
}

/** Applied by every strategy so a put-off exercise isn't offered over and over. */
const DEFERRAL_PENALTY = -0.15;
/**
 * Shared protection of explicit high-priority, demanding lifts: don't tire their muscles
 * right before them. Strong enough to outweigh similarity in the same-movement strategy.
 */
const GUARD = -1;

export const STRATEGIES: Record<StrategyId, Strategy> = {
  /**
   * Replace the put-off exercise with the most similar option, including swaps from the
   * exercise library; otherwise follow the plan. The small off-plan penalty means the user's
   * own exercise wins a tie with a swap (e.g. when it comes back after being put off).
   */
  'same-movement': {
    id: 'same-movement',
    weights: () => ({ similarity: 0.6, order: 0.3, priority: 0.1, guard: GUARD, deferrals: DEFERRAL_PENALTY, offPlan: -0.05 }),
  },
  /** Do demanding lifts fresh and avoid tiring the muscles that important remaining lifts need. */
  performance: {
    id: 'performance',
    weights: () => ({ sensitivity: 0.3, damage: -1.5, order: 0.3, priority: 0.1, deferrals: DEFERRAL_PENALTY }),
  },
  /** Highest explicit priority first, then the plan's order. */
  priority: {
    id: 'priority',
    weights: () => ({ priority: 0.6, order: 0.25, sensitivity: 0.1, guard: GUARD, deferrals: DEFERRAL_PENALTY }),
  },
  /** Get the most valuable work done in the time available; fill waits with quick exercises. */
  time: {
    id: 'time',
    weights: ({ hasTimeLimit, afterAlternate }) => ({
      fit: hasTimeLimit ? 0.35 : 0,
      density: 0.2,
      priority: 0.2,
      order: hasTimeLimit ? 0.25 : 0.4,
      quickness: afterAlternate ? 0.3 : 0,
      guard: GUARD,
      deferrals: DEFERRAL_PENALTY,
    }),
  },
};

export function scoreFeatures(f: CandidateFeatures, w: Weights): number {
  let s = 0;
  for (const k of Object.keys(w) as (keyof CandidateFeatures)[]) s += (w[k] ?? 0) * f[k];
  return s;
}
