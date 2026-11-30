# Adaptive Workout Planner (HCI prototype)

Designed for the three behavioral archetypes from A4: Routine Protector, Time-Limited Trainer,
and Order-Sensitive Adapter.

1. **Preference page.** One question ("When the machine you need is taken, what matters most?")
   sets the user type.
2. **Go to workout.** Same scenario for every type: the user can't do Chest Fly right now and has
   15 minutes left (a hard limit). Each type gets a different adaptation, one recommendation, a
   short rationale, and the original order next to the adjusted plan.

| Type | Adaptation | Next | Adjusted plan |
|---|---|---|---|
| Time-Limited Trainer | Skip and reorder by priority | Lateral Raise | Lateral → Triceps (Chest Fly dropped) |
| Routine Protector | Keep the order, work in, drop from the end | Chest Fly (work in) | Chest Fly → Triceps (Lateral dropped), with a fallback if sharing fails |
| Order-Sensitive Adapter | Same-muscle substitute in the same slot | Dumbbell Fly | Dumbbell Fly → Triceps (Lateral dropped) |

```
npm install
npm run dev       # http://localhost:5173
npm run verify    # checks of the ranking algorithm (Node 22.6+)
```

- Ranking algorithm: `src/logic/recommend.ts` → `recommendNextExercise()` (time path) and `planForUserType()` (all paths)
- Routine, durations, time limit, substitutes: `src/logic/data.ts`
- User types and form answers: `src/logic/userTypes.ts`

## Ranking rule (Time-Limited Trainer)

1. **Exclude** exercises that are completed, blocked, or take longer than the time left.
2. **Score** the rest: `priority (High 30 / Medium 20) − 2 × positions moved up in the routine`.
3. **Pick** the highest score. Ties go to the earlier exercise in the routine.
