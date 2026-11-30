import { pick } from '../i18n';
import type { Fatigue, Movement, Muscle } from './types';

export const MUSCLE_LABELS: Record<Muscle, string> = pick(
  {
    chest: 'Chest',
    'front-delts': 'Front shoulders',
    'side-delts': 'Side shoulders',
    'rear-delts': 'Rear shoulders',
    triceps: 'Triceps',
    biceps: 'Biceps',
    forearms: 'Forearms',
    lats: 'Lats',
    'upper-back': 'Upper back',
    traps: 'Traps',
    'lower-back': 'Lower back',
    abs: 'Abs',
    obliques: 'Obliques',
    glutes: 'Glutes',
    quads: 'Quads',
    hamstrings: 'Hamstrings',
    adductors: 'Inner thighs',
    calves: 'Calves',
  },
  {
    chest: '胸部',
    'front-delts': '肩前束',
    'side-delts': '肩中束',
    'rear-delts': '肩后束',
    triceps: '肱三头肌',
    biceps: '肱二头肌',
    forearms: '前臂',
    lats: '背阔肌',
    'upper-back': '上背',
    traps: '斜方肌',
    'lower-back': '下背',
    abs: '腹肌',
    obliques: '腹斜肌',
    glutes: '臀部',
    quads: '股四头肌',
    hamstrings: '腘绳肌',
    adductors: '大腿内侧',
    calves: '小腿',
  },
);

export const MUSCLES = Object.keys(MUSCLE_LABELS) as Muscle[];

export const MOVEMENT_LABELS: Record<Movement, string> = pick(
  {
    'horizontal-push': 'Horizontal push',
    'vertical-push': 'Overhead push',
    'horizontal-pull': 'Row',
    'vertical-pull': 'Vertical pull',
    squat: 'Squat',
    hinge: 'Hinge',
    lunge: 'Single leg',
    isolation: 'Isolation',
    core: 'Core',
    carry: 'Carry',
    cardio: 'Cardio',
    warmup: 'Warm-up',
    mobility: 'Stretch',
    other: 'Other',
  },
  {
    'horizontal-push': '水平推',
    'vertical-push': '过顶推',
    'horizontal-pull': '划船',
    'vertical-pull': '垂直拉',
    squat: '深蹲',
    hinge: '髋铰链',
    lunge: '单腿',
    isolation: '孤立动作',
    core: '核心',
    carry: '负重行走',
    cardio: '有氧',
    warmup: '热身',
    mobility: '拉伸',
    other: '其他',
  },
);

export const MOVEMENTS = Object.keys(MOVEMENT_LABELS) as Movement[];

export const EFFORT_OPTIONS: { value: Fatigue; label: string }[] = [
  { value: 2, label: pick('Light', '轻松') },
  { value: 3, label: pick('Moderate', '中等') },
  { value: 4, label: pick('Hard', '吃力') },
  { value: 5, label: pick('Very hard', '很吃力') },
];

export function effortLabel(f: Fatigue): string {
  if (f <= 2) return EFFORT_OPTIONS[0].label;
  if (f === 3) return EFFORT_OPTIONS[1].label;
  if (f === 4) return EFFORT_OPTIONS[2].label;
  return EFFORT_OPTIONS[3].label;
}

/** "45s" → "45 秒", "5 min" → "5 分钟" in the Chinese build. */
function localReps(reps: string): string {
  return pick(reps, reps.replace(/^(\d+(?:\.\d+)?)s$/, '$1 秒').replace(/^(\d+(?:\.\d+)?)\s*min$/, '$1 分钟').replace(/^max$/, '力竭').replace(/^failure$/, '力竭'));
}

export function formatSetsReps(sets: number | null, reps: string | null): string {
  if (sets && reps) return `${sets} × ${localReps(reps)}`;
  if (sets) return pick(`${sets} sets`, `${sets} 组`);
  if (reps) return localReps(reps);
  return '';
}
