import { useState } from 'react';
import { BLOCKED_EXERCISE_ID, MINUTES_REMAINING, ROUTINE, SUBSTITUTES } from '../logic/data';
import { planForUserType } from '../logic/recommend';
import type { UserType } from '../logic/userTypes';
import { PlanComparison } from './PlanComparison';
import { RecommendationCard } from './RecommendationCard';

const blocked = ROUTINE.find((e) => e.id === BLOCKED_EXERCISE_ID)!;

/** Same scenario for every user type; the adaptation depends on the type. */
export function WorkoutScreen({ userType }: { userType: UserType }) {
  const [accepted, setAccepted] = useState(false);
  const plan = planForUserType(userType, {
    routine: ROUTINE,
    blockedExerciseId: BLOCKED_EXERCISE_ID,
    minutesRemaining: MINUTES_REMAINING,
    substitutes: SUBSTITUTES,
  });

  return (
    <>
      <p className="context">
        Push day · Can't do {blocked.name} right now · {MINUTES_REMAINING} min left
      </p>

      <main className="layout">
        <RecommendationCard
          next={plan.next}
          why={plan.why}
          fallback={plan.fallback}
          accepted={accepted}
          onAccept={() => setAccepted(true)}
          onUndo={() => setAccepted(false)}
        />
        <PlanComparison
          routine={ROUTINE}
          plan={plan}
          blockedId={BLOCKED_EXERCISE_ID}
          minutesRemaining={MINUTES_REMAINING}
          accepted={accepted}
        />
      </main>
    </>
  );
}
