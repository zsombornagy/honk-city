import type { JobDefinition, RideLines } from './types';

const LINES: RideLines = {
  good: [
    'Mmm, still hot!',
    'You are my hero!',
    'Extra cheese! Yes!',
    'I will name my cat after you.',
    'Fastest pizza ever!',
  ],
  late: ['Cold pizza is... also pizza.', 'I got hungry and ate a sock.', 'Did you walk?'],
  shaken: ['Why is it a triangle?', 'My pizza is upside down!', 'Is this pizza or soup?'],
};

/** The first job: more pizzas and longer ways with every round. */
export const pizza: JobDefinition = {
  id: 'pizza',
  icon: '🍕',
  name: 'Pizza delivery',
  about: 'Bring hot pizza to hungry people.',
  color: 0xffa726,
  fragile: { icon: '🍕', what: 'cargo', warning: '🍕 Careful, the pizza!' },
  alwaysOnMap: true,
  startsAt: (layout) => layout.pizzeria.stop,
  level: (stats) => stats.pizzaRounds,
  plan({ level, addHouse }) {
    const pizzas = Math.min(5, 2 + Math.floor(level / 2));
    for (let i = 0; i < pizzas; i++) addHouse('deliver', 230, 430 + Math.min(level, 8) * 40);
  },
  announce: (job) => ({ title: `🍕 ${job.stops.length} pizzas to deliver!`, text: 'Be quick, and do not shake them.' }),
  title: (job) => `🍕 Pizza ${job.index + 1} of ${job.stops.length}`,
  marker: () => ({ icon: '📦' }),
  arrive: (visit) => ({ pay: Math.round(6 + visit.distance / 40), tip: visit.tip(), say: visit.comment(LINES) }),
  count(stats, { perfect }) {
    stats.pizzas++;
    if (perfect) stats.perfectPizzas++;
  },
  countFinished(stats) {
    stats.pizzaRounds++;
  },
  finished: 'All pizzas delivered!',
};
