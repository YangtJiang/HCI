export type UserType = 'routine' | 'time' | 'order';

export interface UserTypeInfo {
  id: UserType;
  /** Archetype name shown after the user chooses. */
  name: string;
  /** The preference as the user sees it in the form. */
  choice: string;
  detail: string;
}

/** Behavioral archetypes from A4, each mapped to one answer in the preference form. */
export const USER_TYPES: UserTypeInfo[] = [
  {
    id: 'routine',
    name: 'Routine Protector',
    choice: 'Sticking to my plan',
    detail: "I'd rather wait or share the machine than drop an exercise.",
  },
  {
    id: 'time',
    name: 'Time-Limited Trainer',
    choice: 'Finishing on time',
    detail: 'I have a hard time limit. Swap or skip so I get out on time.',
  },
  {
    id: 'order',
    name: 'Order-Sensitive Adapter',
    choice: 'Keeping the right order',
    detail: 'Swap exercises if needed, but keep warm-ups and heavy lifts in order.',
  },
];
