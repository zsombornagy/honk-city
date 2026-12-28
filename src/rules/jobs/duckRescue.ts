import type { JobDefinition } from './types';

export const duckRescue: JobDefinition = {
  id: 'ducks',
  icon: '🦆',
  name: 'Duck rescue',
  about: 'The ducks ran away. Drive through them to pick them up.',
  color: 0xffe066,
  shows: 'duck',
  thanks: '🦆 Quack!',
  startsAt: (layout) => layout.duckPark,
  plan({ addHouse }) {
    for (let i = 0; i < 6; i++) addHouse('through', 150, 320);
  },
  timeLimit: (job) => Math.round(job.length / 7.5 + 20),
  announce: () => ({ title: '🦆 Six ducks ran away!', text: 'Just drive through them, no need to stop.' }),
  title: (job) => `🦆 Duck ${job.index + 1} of ${job.stops.length}`,
  marker: () => ({ icon: '🦆' }),
  arrive: ({ last, inTime }) => ({ pay: 5, tip: last && inTime ? 15 : 0 }),
  count(stats) {
    stats.ducks++;
  },
  finished: 'All ducks are back!',
};
