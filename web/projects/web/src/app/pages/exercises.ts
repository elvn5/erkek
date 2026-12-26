import { Level } from '@erkek/shared';
import { Message } from '../core/i18n/messages';
import { Exercise } from '../ui/exercise';
import { PLANK } from '../ui/plank';
import { PUSH_UP } from '../ui/push-up';
import { SQUAT } from '../ui/squat';

/** The exercises of the body training, named as in the API. */
export type ExerciseId = 'push-ups' | 'squats' | 'plank';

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
  /** The most one set may hold. */
  max: number;
  /** Repetitions, or seconds of a position to hold. */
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
    max: 1000,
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
    max: 1000,
    done: (l) => l.squats,
    target: (l) => l.squatsPerLevel,
  },
  plank: {
    exercise: PLANK,
    link: '/level-up/plank',
    name: 'Plank',
    plural: 'Plank',
    animation: 'Animation: how to hold a plank',
    perLevel: 'Every {n} minutes of plank raise your level',
    left: 'Plank left until level {n}: {left}',
    muscles: 'Working muscles: core, shoulders and glutes',
    steps: [
      'Put your forearms on the floor, elbows right under your shoulders.',
      'Stand on your toes and keep your body in one line from head to heels.',
      'Tighten your stomach and glutes. Don’t let your lower back sag.',
      'Look at the floor and breathe evenly.',
    ],
    pace: 'Start a set: you have 5 seconds to get into position, then the time runs by itself.',
    max: 3600,
    done: (l) => l.plankSeconds,
    target: (l) => l.plankSecondsPerLevel,
  },
};

/** Repetitions as they are, seconds as 1:05. */
export const amount = (e: ExerciseInfo, n: number) =>
  e.exercise.hold ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}` : `${n}`;
