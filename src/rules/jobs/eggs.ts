import { planCountry } from '../../world/plan';
import type { JobDefinition, RideLines } from './types';

const LINES: RideLines = {
  good: ['Not one crack! Pancakes for everybody!', 'Eggcellent!', 'They are still warm!'],
  late: ['One of them is a chicken now.', 'We had toast. Again.'],
  shaken: ['I ordered eggs, not an omelette.', 'Is this... soup?'],
};
const farm = () => planCountry().buildings.find((b) => b.sign === 'EGGS & LEGS')!;
/** Whoever cooks or sells, but not the hens themselves. */
const kitchens = () =>
  planCountry().buildings.filter(
    (b) =>
      b !== farm() && b.kind !== 'station' && b.kind !== 'bar' && (b.kind === 'shop' || b.kind === 'diner' || !!b.sign),
  );

/** Nothing breaks as easily as an egg. */
export const eggs: JobDefinition = {
  id: 'eggs',
  icon: '🥚',
  name: 'Egg Express',
  about: 'Fresh eggs from Cabbage Corner. Drive as if they were made of glass.',
  onlyInHonkCity: true,
  color: 0xf4e3b0,
  fragile: { icon: '🥚', what: 'cargo', warning: '🥚 Crack!' },
  alwaysOnMap: true,
  startsAt: () => farm().stop,
  level: (stats) => stats.eggs,
  plan({ level, addFar }) {
    for (let i = 0; i < (level >= 4 ? 3 : 2); i++) addFar('deliver', kitchens(), 500, 1900);
  },
  announce: (job) => ({
    title: `🥚 ${job.stops.length} boxes of eggs!`,
    text: 'Bumps are bad. Potholes are worse. Do not even think of jumping.',
  }),
  title: (job) => `🥚 Eggs for ${job.stop.spot.label}`,
  marker: () => ({ icon: '🍳' }),
  arrive: (visit) => ({ pay: Math.round(10 + visit.distance / 40), tip: visit.tip(), say: visit.comment(LINES) }),
  count(stats, { perfect }) {
    if (perfect) stats.eggs++;
  },
  finished: 'All the eggs are there!',
};
