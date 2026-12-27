import { GUIDE_MESSAGES } from '../core/i18n/guide-messages';
import { addMessages } from '../core/i18n/i18n';
import { Message } from '../core/i18n/messages';

addMessages(GUIDE_MESSAGES);

/** The sections to read for a quest, by the names the API gives them. */
export type GuideId = 'nutrition' | 'relationships';

export interface Guide {
  title: Message;
  subtitle: Message;
  /** Shows how to calculate the body mass index first and asks for it last. */
  bmi: boolean;
  parts: { title: Message; items: Message[] }[];
  /** A list to tick off after the parts. */
  products?: { title: Message; items: Message[] };
  note: Message;
}

export const GUIDES: Record<GuideId, Guide> = {
  nutrition: {
    title: 'Nutrition',
    subtitle: 'What and how much to eat to gain mass',
    bmi: true,
    parts: [
      {
        title: 'How much to eat',
        items: [
          'To keep your weight you need roughly 32 kcal per kilogram a day. With 70 kg that is 70 × 32 = 2240 kcal.',
          'To gain mass, add 300–500 kcal: with 70 kg eat about 2650 kcal a day.',
          'If your body mass index is 25 or more, do not add calories: watch only the protein and the quality of the food.',
        ],
      },
    ],
    products: {
      title: 'Products for a day: about 2650 kcal and 120 g of protein',
      items: [
        'Oats, 80 g',
        'Milk, 300 ml',
        'Eggs, 2',
        'Banana, 1',
        'Bread and butter, 1 slice',
        'Buckwheat, 100 g dry',
        'Chicken, 120 g',
        'Pasta, 100 g dry',
        'Fish, 120 g',
        'Vegetables and salad',
        'Vegetable oil, 1 tablespoon',
        'Kefir, 300 ml',
        'Nuts, 40 g',
        'Dried fruit, a handful',
      ],
    },
    note: 'These are rough figures for healthy adults. If you have diabetes, kidney disease or another chronic illness, talk to a doctor before you change your diet.',
  },
  relationships: {
    title: 'Relationships',
    subtitle: 'How to meet, date and build a relationship',
    bmi: false,
    parts: [
      {
        title: 'How to start a conversation',
        items: [
          'Come up from the front, calmly and with a smile. Say hello and introduce yourself: “Hi, I’m …”.',
          'Say honestly what caught your attention: her style, the book in her hands, her laugh. One sincere detail is better than a prepared line.',
          'Ask open questions and listen more than you speak. Short answers and a look to the side mean she is not in the mood: wish her a good day and go.',
        ],
      },
      {
        title: 'The first date',
        items: [
          'Invite her to something specific: a place, a day and a time. “Coffee on Saturday at three?” is easier to answer than “let’s meet some day”.',
          'Choose a public place where you can talk and keep the first meeting short: an hour or an hour and a half.',
          'Come on time and tidy, and put your phone away. Tell about yourself without boasting and be curious about her life.',
        ],
      },
      {
        title: 'How to build a relationship',
        items: [
          'Keep your word: call when you said you would. Trust grows from small promises that are kept.',
          'Speak about what you feel and want, directly and calmly. Discuss a quarrel the same day, without insults.',
          'Keep your own life: work, training and friends. Support hers too.',
        ],
      },
    ],
    note: '“No” means no: do not press, do not follow and do not write again. Get closer only when you both clearly want it and both are adults.',
  },
};
