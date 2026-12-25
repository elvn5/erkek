import { Level } from '@erkek/shared';
import { Message } from '../core/i18n/messages';
import { Exercise } from '../ui/exercise';
import { PUSH_UP } from '../ui/push-up';
import { SQUAT } from '../ui/squat';

/** The exercises of the body training, named as in the API. */
export type ExerciseId = 'push-ups' | 'squats';

/** What the pages say about an exercise and where its repetitions are in the level. */
export interface ExerciseInfo {
  exercise: Exercise;
  link: string;
  /** One of it, and many. */
  name: Message;
  plural: Message;
  animation: Message;
  perLevel: Message;
  left: Message;
  muscles: Message;
  steps: Message[];
  pace: Message;
  done(level: Level): number;
  target(level: Level): number;
}

export const EXERCISES: Record<ExerciseId, ExerciseInfo> = {
  'push-ups': {
    exercise: PUSH_UP,
    link: '/level-up/body',
    name: 'Push-up',
    plural: 'Push-ups',
    animation: 'Animation: how to do a push-up',
    perLevel: 'Every {n} push-ups raise your level',
    left: 'Push-ups left until level {n}: {left}',
    muscles: 'Working muscles: chest, triceps, shoulders and core',
    steps: [
      'Place your hands slightly wider than your shoulders.',
      'Keep your body in one line from head to heels.',
      'Lower yourself until your chest almost touches the floor, elbows at about 45° to the body.',
      'Push back up until your arms are straight.',
    ],
    pace: 'Start a set and keep his pace: the push-ups count themselves.',
    done: (l) => l.pushUps,
    target: (l) => l.pushUpsPerLevel,
  },
  squats: {
    exercise: SQUAT,
    link: '/level-up/squats',
    name: 'Squat',
    plural: 'Squats',
    animation: 'Animation: how to do a squat',
    perLevel: 'Every {n} squats raise your level',
    left: 'Squats left until level {n}: {left}',
    muscles: 'Working muscles: thighs and glutes',
    steps: [
      'Stand with your feet shoulder-width apart, toes turned slightly out.',
      'Push your hips back and bend your knees in the direction of your toes. Keep your back straight.',
      'Go down until your thighs are level with the floor. Your heels stay on the floor.',
      'Push through your whole foot and stand up straight.',
    ],
    pace: 'Start a set and keep his pace: the squats count themselves.',
    done: (l) => l.squats,
    target: (l) => l.squatsPerLevel,
  },
};
