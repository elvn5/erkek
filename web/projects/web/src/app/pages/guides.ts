import { GUIDE_MESSAGES } from '../core/i18n/guide-messages';
import { addMessages } from '../core/i18n/i18n';
import { Message } from '../core/i18n/messages';

addMessages(GUIDE_MESSAGES);

/** The sections to read for a quest, by the names the API gives them. */
export type GuideId = 'nutrition' | 'business';

export interface Guide {
  title: Message;
  subtitle: Message;
  /** Shows how to calculate the body mass index first and asks for it last. */
  bmi: boolean;
  /** `from` numbers the items as steps, starting with it. */
  parts: { title: Message; from?: number; items: Message[] }[];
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
  business: {
    title: 'Business',
    subtitle: 'How to start a business and promote it',
    bmi: false,
    parts: [
      {
        title: 'Start: 5 steps',
        from: 1,
        items: [
          'Choose what to sell. Write down what you can do and what people around you already pay for, and start where the two meet.',
          'Talk to 10 possible customers. Ask how they solve the problem now and what it costs them. Listen, do not sell.',
          'Count the money. The price minus the costs of one sale is your profit from it. Price 1000, costs 600, rent and other monthly expenses 20,000: you need 20,000 ÷ 400 = 50 sales a month to break even.',
          'Make the simplest version and sell it to your first 3 customers. The office, the logo and the website can wait.',
          'Register the business and find out which taxes you pay: the rules depend on the country. Keep its money apart from your own.',
        ],
      },
      {
        title: 'Promotion: 5 steps',
        from: 6,
        items: [
          'Say in one sentence whom you help, what you do and what they get.',
          'Choose one place where your customers already are: a social network, maps, classified ads or messengers. Work on it alone for a month.',
          'Show your work three times a week: before and after, prices, answers to common questions.',
          'Ask every happy customer for an honest review and to recommend you to friends.',
          'Test advertising with a small sum. Divide what you spent by the number of new customers: spend more only if a customer costs less than the profit they bring.',
        ],
      },
      {
        title: 'What to be careful about',
        items: [
          'Do not start on borrowed money. Put in only what you can afford to lose.',
          'Do not leave your job until the business has brought in enough to live on for several months in a row.',
          'Keep away from those who promise a guaranteed income or ask you to pay to join.',
        ],
      },
    ],
    note: 'This is general information, not legal or financial advice. Ask a lawyer or an accountant in your country about taxes, permits and contracts.',
  },
};
