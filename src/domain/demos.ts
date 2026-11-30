export interface DemoWorkout {
  id: string;
  label: string;
  text: string;
}

/** One-tap example workouts for testing. */
export const DEMO_WORKOUTS: DemoWorkout[] = [
  {
    id: 'push',
    label: 'Push day',
    text: `Bench Press 3x8
Incline Dumbbell Press 3x10
Shoulder Press 3x10
Lateral Raise 3x12
Triceps Pushdown 3x12`,
  },
  {
    id: 'pull',
    label: 'Pull day',
    text: `Deadlift 3x5
Pull-Ups 4x8
Barbell Row 3x8
Seated Cable Row 3x10
Face Pull 3x15
Hammer Curl 3x12`,
  },
  {
    id: 'legs',
    label: 'Leg day',
    text: `Warm-up 5 min
Squat 4x6
Romanian Deadlift 3x8
Leg Press 3x12
Leg Curl 3x12
Calf Raise 4x15`,
  },
  {
    id: 'full',
    label: 'Full body',
    text: `Goblet Squat 3x10
DB Bench 3x10
Lat Pulldown 3x10
Hip Thrust 3x10
Plank 3x45s`,
  },
];
