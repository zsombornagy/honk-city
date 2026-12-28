import { DIZZY, type JobDefinition, type RideLines } from './types';

const LINES: RideLines = {
  good: ['Smooth! Like butter!', 'Best taxi in Honk City!', 'Here, buy yourself a hat!'],
  late: ['Did we go around the world?', 'I grew a beard on the way.'],
  shaken: ['My hat is in my shoe now.', 'Is the spinning over?', 'I think I will walk next time.'],
};

/** Whoever waits at the taxi sign gets in at once. Later two people share the taxi. */
export const taxi: JobDefinition = {
  id: 'taxi',
  icon: '🚕',
  name: 'Taxi',
  about: 'Somebody is waiting at the taxi sign. Take them where they want to go.',
  color: 0xffd23e,
  fragile: { icon: '😀', what: 'riders', warning: DIZZY },
  alwaysOnMap: true,
  chat: [
    'I forgot my trousers. Do not look.',
    'Are we there yet?',
    'My other car is a banana.',
    'Can you honk? I love honking.',
    'I am late for my nap!',
    'I once ate 40 pancakes.',
    'Is that seagull following us?',
    'Nice car! Does it swim?',
  ],
  startsAt: (layout) => layout.taxiStand,
  level: (stats) => stats.taxi,
  ridersAtStart: (level) => (level >= 3 ? 2 : 1),
  plan({ level, addHouse }) {
    for (let i = 0; i < (level >= 3 ? 2 : 1); i++) addHouse('dropoff', 420, 900);
  },
  announce: (job) => ({
    title: job.stops.length > 1 ? '🚕 Two people get in!' : '🚕 Your passenger gets in!',
    text: `To ${job.stop.spot.label}, please! Smooth driving means a bigger tip.`,
  }),
  title: () => '🚕 Take your passenger',
  marker: () => ({ icon: '🏠' }),
  arrive(visit) {
    visit.job.riders--;
    return { pay: Math.round(8 + visit.distance / 28), tip: visit.tip(), say: visit.comment(LINES) };
  },
  count(stats, { perfect }) {
    stats.taxi++;
    if (perfect) stats.happyTaxi++;
  },
  finished: 'Taxi ride done!',
};
