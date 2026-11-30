import { pick } from '../i18n';

export interface DemoWorkout {
  id: string;
  label: string;
  text: string;
}

/** One-tap example workouts for testing. */
const DEMO_WORKOUTS_EN: DemoWorkout[] = [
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

const DEMO_WORKOUTS_ZH: DemoWorkout[] = [
  {
    id: 'push',
    label: '推日',
    text: `杠铃卧推 3x8
上斜哑铃卧推 3x10
哑铃推举 3x10
侧平举 3x12
绳索下压 3x12`,
  },
  {
    id: 'pull',
    label: '拉日',
    text: `硬拉 3x5
引体向上 4x8
杠铃划船 3x8
坐姿划船 3x10
面拉 3x15
锤式弯举 3x12`,
  },
  {
    id: 'legs',
    label: '腿日',
    text: `热身 5分钟
深蹲 4x6
罗马尼亚硬拉 3x8
腿举 3x12
腿弯举 3x12
提踵 4x15`,
  },
  {
    id: 'full',
    label: '全身',
    text: `高脚杯深蹲 3x10
哑铃卧推 3x10
高位下拉 3x10
臀推 3x10
平板支撑 3x45秒`,
  },
];

/** One-tap example workouts, in the build's language. */
export const DEMO_WORKOUTS: DemoWorkout[] = pick(DEMO_WORKOUTS_EN, DEMO_WORKOUTS_ZH);

/** Chinese examples, exported for tests of Chinese parsing. */
export { DEMO_WORKOUTS_ZH };
