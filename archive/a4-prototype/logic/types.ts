export type Priority = 'High' | 'Medium';

export interface Exercise {
  id: string;
  name: string;
  /** Position in the original routine (1-based). */
  order: number;
  priority: Priority;
  /** Estimated minutes including all sets, rests and setup. */
  minutes: number;
  completed: boolean;
}

/** An alternative that trains the same muscle with different equipment. */
export interface Substitute {
  name: string;
  minutes: number;
  equipment: string;
}
