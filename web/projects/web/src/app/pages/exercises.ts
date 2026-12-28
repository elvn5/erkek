import { Level } from '@erkek/shared';
import { EXERCISE_MESSAGES } from '../core/i18n/exercise-messages';
import { addMessages } from '../core/i18n/i18n';
import { Message } from '../core/i18n/messages';
import { Exercise } from '../ui/exercise';
import { HANDSTAND_PUSH_UP } from '../ui/handstand-push-up';
import { NECK_CURL } from '../ui/neck-curl';
import { NECK_EXTENSION } from '../ui/neck-extension';
import { PIKE_PUSH_UP } from '../ui/pike-push-up';
import { PLANK } from '../ui/plank';
import { PUSH_UP } from '../ui/push-up';
import { SIDE_PLANK_RAISE } from '../ui/side-plank-raise';
import { SQUAT } from '../ui/squat';

addMessages(EXERCISE_MESSAGES);

/** The exercises of the body training, named as in the API. */
export type ExerciseId =
  | 'push-ups'
  | 'squats'
  | 'plank'
  | 'pike-push-ups'
  | 'handstand-push-ups'
  | 'side-plank-raises'
  | 'neck-curls'
  | 'neck-extensions';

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
  /** What it is good for. */
  why: Message;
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
    perLevel: 'Every {n} push-ups raise your body level',
    left: 'Push-ups left until body level {n}: {left}',
    why: 'Builds a broad chest and strong arms, and teaches the core to hold the body straight.',
    muscles: 'Working muscles: chest, triceps, shoulders and core',
    steps: [
      'Place your hands slightly wider than your shoulders.',
      'Keep your body in one line from head to heels.',
      'Lower yourself until your chest almost touches the floor, elbows at about 45° to the body.',
      'Push back up until your arms are straight.',
    ],
    pace: 'Start a set and keep his pace. When you finish, enter how many you did.',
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
    perLevel: 'Every {n} squats raise your body level',
    left: 'Squats left until body level {n}: {left}',
    why: 'Builds strong legs and firm glutes. It makes stairs, running and lifting easier.',
    muscles: 'Working muscles: thighs and glutes',
    steps: [
      'Stand with your feet shoulder-width apart, toes turned slightly out.',
      'Push your hips back and bend your knees in the direction of your toes. Keep your back straight.',
      'Go down until your thighs are level with the floor. Your heels stay on the floor.',
      'Push through your whole foot and stand up straight.',
    ],
    pace: 'Start a set and keep his pace. When you finish, enter how many you did.',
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
    perLevel: 'Every {n} minutes of plank raise your body level',
    left: 'Plank left until body level {n}: {left}',
    why: 'Strengthens the core that supports the lower back, and helps you keep a good posture.',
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
  'pike-push-ups': {
    exercise: PIKE_PUSH_UP,
    link: '/level-up/pike-push-ups',
    name: 'Pike push-up',
    plural: 'Pike push-ups',
    animation: 'Animation: how to do a pike push-up',
    perLevel: 'Every {n} pike push-ups raise your body level',
    left: 'Pike push-ups left until body level {n}: {left}',
    why: 'Makes the shoulders wider and stronger without weights and prepares you for the handstand push-up.',
    muscles: 'Working muscles: front deltoids, triceps and upper chest',
    steps: [
      'Stand on your hands and toes and push your hips up, so that your body makes a corner. Keep your legs straight.',
      'Place your hands slightly wider than your shoulders, fingers ahead.',
      'Bend your elbows and lower your head towards the floor between your hands.',
      'Push back up until your arms are straight. Your hips stay up all the time.',
    ],
    pace: 'Start a set and keep his pace. When you finish, enter how many you did.',
    max: 1000,
    done: (l) => l.pikePushUps,
    target: (l) => l.pikePushUpsPerLevel,
  },
  'handstand-push-ups': {
    exercise: HANDSTAND_PUSH_UP,
    link: '/level-up/handstand-push-ups',
    name: 'Handstand push-up',
    plural: 'Handstand push-ups',
    animation: 'Animation: how to do a handstand push-up',
    perLevel: 'Every {n} handstand push-ups raise your body level',
    left: 'Handstand push-ups left until body level {n}: {left}',
    why: 'Loads the shoulders with almost all of your weight: they grow strong and wide, and you learn to keep your balance.',
    muscles: 'Working muscles: front and middle deltoids, triceps and the upper trapezius',
    steps: [
      'Place your hands slightly wider than your shoulders and kick up into a handstand. Until you keep your balance, do it with your heels against a wall.',
      'Tighten your stomach and glutes and keep your body in one line. Don’t let your lower back sag.',
      'Slowly bend your elbows and lower your head a little ahead of your hands, almost to the floor. Do not drop onto your head.',
      'Push back up until your arms are straight. Stop if your neck hurts or your head spins; with high blood pressure or a neck injury, ask a doctor first.',
    ],
    pace: 'Start a set and keep his pace. When you finish, enter how many you did.',
    max: 1000,
    done: (l) => l.handstandPushUps,
    target: (l) => l.handstandPushUpsPerLevel,
  },
  'side-plank-raises': {
    exercise: SIDE_PLANK_RAISE,
    link: '/level-up/side-plank-raises',
    name: 'Side plank raise',
    plural: 'Side plank raises',
    animation: 'Animation: how to raise your hips in a side plank',
    perLevel: 'Every {n} side plank raises raise your body level',
    left: 'Side plank raises left until body level {n}: {left}',
    why: 'Strengthens the sides of the waist and the shoulder, so that the body stays steady when you turn or carry a load.',
    muscles: 'Working muscles: middle deltoid of the lower arm and the side of the core',
    steps: [
      'Lie on your side and stand on your forearm, the elbow right under your shoulder, one foot on the other.',
      'Raise your hips until your body is one straight line.',
      'Lower your hips almost to the floor. Push the floor away with your forearm: your shoulder must not sink.',
      'Do half of the repetitions on one side and half on the other.',
    ],
    pace: 'Start a set and keep his pace. When you finish, enter how many you did.',
    max: 1000,
    done: (l) => l.sidePlankRaises,
    target: (l) => l.sidePlankRaisesPerLevel,
  },
  'neck-curls': {
    exercise: NECK_CURL,
    link: '/level-up/neck-curls',
    name: 'Neck curl',
    plural: 'Neck curls',
    animation: 'Animation: how to do a neck curl',
    perLevel: 'Every {n} neck curls raise your body level',
    left: 'Neck curls left until body level {n}: {left}',
    why: 'Makes the neck thicker and stronger from the front and helps to hold the head straight.',
    muscles: 'Working muscles: the front and the sides of the neck',
    steps: [
      'Lie on your back, bend your knees and put your arms along your body.',
      'Slowly raise your head and bring your chin to your chest. Your shoulders stay on the floor.',
      'Lower your head slowly, almost to the floor, and do not rest it there.',
      'Move slowly, without jerks. Stop if your neck hurts or your head spins; after a neck injury, ask a doctor first.',
    ],
    pace: 'Start a set and keep his pace. When you finish, enter how many you did.',
    max: 1000,
    done: (l) => l.neckCurls,
    target: (l) => l.neckCurlsPerLevel,
  },
  'neck-extensions': {
    exercise: NECK_EXTENSION,
    link: '/level-up/neck-extensions',
    name: 'Neck extension',
    plural: 'Neck extensions',
    animation: 'Animation: how to do a neck extension on all fours',
    perLevel: 'Every {n} neck extensions raise your body level',
    left: 'Neck extensions left until body level {n}: {left}',
    why: 'Strengthens the back of the neck, which holds the head when you sit at a screen for long.',
    muscles: 'Working muscles: the back of the neck and the upper trapezius',
    steps: [
      'Stand on all fours: your hands under your shoulders, your knees under your hips, your back straight.',
      'Slowly lower your head and bring your chin to your chest.',
      'Raise your head until it is in line with your back or a little higher. Do not throw it back.',
      'Move slowly, without jerks. Stop if your neck hurts or your head spins; after a neck injury, ask a doctor first.',
    ],
    pace: 'Start a set and keep his pace. When you finish, enter how many you did.',
    max: 1000,
    done: (l) => l.neckExtensions,
    target: (l) => l.neckExtensionsPerLevel,
  },
};

/** Repetitions as they are, seconds as 1:05. */
export const amount = (e: ExerciseInfo, n: number) =>
  e.exercise.hold ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}` : `${n}`;
