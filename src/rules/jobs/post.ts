import { type Building, onWay, planCountry, townAt } from '../../world/plan';
import type { JobDefinition, RideLines } from './types';

const LINES: RideLines = {
  good: [
    'A parcel! Is it my new trombone?',
    'You found my house! Nobody finds my house!',
    'It is a smaller parcel! I love parcels!',
    'Quick! And nothing rattles!',
  ],
  late: ['This was for my last birthday.', 'I moved here to wait for it.'],
  shaken: ['It was a vase. Now it is a puzzle.', 'It rattles. It did not rattle before.'],
};
const NOBODY_LIVES: Building['kind'][] = ['barn', 'windmill', 'station', 'bar'];
/** Everybody who lives outside of the big towns. */
const villagers = () =>
  planCountry().buildings.filter((b) => {
    const town = townAt(b.x, b.z)?.id;
    return town && town !== 'newCity' && !NOBODY_LIVES.includes(b.kind);
  });

/** Long ways over the whole island. */
export const post: JobDefinition = {
  id: 'post',
  icon: '📮',
  name: 'Island Post',
  about: 'Parcels from Tootopolis to villages all over the island.',
  onlyInHonkCity: true,
  color: 0xe05a4a,
  fragile: { icon: '📦', what: 'cargo', warning: '📦 Crunch! Was that the parcel?' },
  alwaysOnMap: true,
  startsAt: () => ({ ...onWay('Glass Street', 0.4), label: 'Island Post' }),
  level: (stats) => stats.parcels,
  plan({ level, addFar }) {
    const parcels = level >= 9 ? 4 : level >= 3 ? 3 : 2;
    for (let i = 0; i < parcels; i++) addFar('deliver', villagers(), 600, 2200);
  },
  announce: (job) => ({
    title: `📮 ${job.stops.length} parcels for the island!`,
    text: `The first one goes to ${job.stop.spot.label}.`,
  }),
  title: (job) => `📮 Parcel ${job.index + 1} of ${job.stops.length}`,
  marker: () => ({ icon: '📦' }),
  arrive: (visit) => ({ pay: Math.round(10 + visit.distance / 40), tip: visit.tip(), say: visit.comment(LINES) }),
  count(stats) {
    stats.parcels++;
  },
  finished: 'All parcels are there!',
};
