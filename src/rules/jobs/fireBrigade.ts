import type { JobDefinition } from './types';

const THANKS = [
  'Hooray! My house is wet!',
  'You saved my toast!',
  'Thank you, fire hero!',
  'I only wanted to bake a cake.',
];

export const fireBrigade: JobDefinition = {
  id: 'fire',
  icon: '🚒',
  name: 'Fire brigade',
  about: 'Three houses are on fire! Your car has a hose.',
  color: 0xff4d2e,
  mayDriveFast: true,
  siren: true,
  startsAt: (layout) => layout.fireStation.stop,
  plan({ addHouse }) {
    for (let i = 0; i < 3; i++) addHouse('hose', 260, 620);
  },
  announce: () => ({ title: '🚒 Fire! Three houses!', text: 'Stop in the ring and hold still while the water runs.' }),
  title: (job) => `🚒 Put out fire ${job.index + 1} of ${job.stops.length}`,
  marker: () => ({ icon: '🔥' }),
  arrive: (visit) => ({ pay: 14, tip: Math.round(visit.inTime ? 3 + visit.timeLeft * 9 : 0), say: visit.say(THANKS) }),
  count(stats) {
    stats.fires++;
  },
  finished: 'All fires are out!',
};
