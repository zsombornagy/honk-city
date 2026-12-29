import type { Layout } from '../types';
import { chosenPlace } from './chosen';
import { planPlace, stopBeside } from './country';
import { edgesOf } from './shapes';
import { standBefore } from './sights';

/** The first drive is so many metres long: to the pizza. */
const START = 48;

/** What the jobs need, on the map of a real place. There is no grid of blocks, so everything of Honk City is empty. */
export function placeLayout(): Layout {
  const { roles, homes } = planPlace(),
    { pizzeria, school } = roles,
    map = chosenPlace()!;
  // A bit down the street from the school, so that two rings do not lie on each other
  const free = homes.filter((b) => {
    const far = Object.values(roles).map((r) => Math.hypot(r.stop.x - b.stop.x, r.stop.z - b.stop.z));
    return Math.min(...far) > 35;
  });
  const nearest = (p: { x: number; z: number }) =>
    free.reduce(
      (a, b) => (Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? b : a),
      free[0] ?? pizzeria,
    );
  const taxi = nearest(school);
  // The ducks live at the pond that is nearest to the village and to a street.
  const ponds = map.ponds
    .map((shape) => edgesOf(shape))
    .map((e) => ({ x: (e.west + e.east) / 2, z: (e.north + e.south) / 2 }))
    .filter((p) => stopBeside(p.x, p.z))
    .sort((a, b) => Math.hypot(a.x - pizzeria.x, a.z - pizzeria.z) - Math.hypot(b.x - pizzeria.x, b.z - pizzeria.z));
  const others = free.filter((b) => Math.hypot(b.stop.x - taxi.stop.x, b.stop.z - taxi.stop.z) > 60),
    duck = ponds[0] ? stopBeside(ponds[0].x, ponds[0].z)! : (others[others.length >> 1] ?? taxi).stop;
  return {
    ...roles,
    taxiStand: { ...taxi.stop, label: 'Taxi' },
    duckPark: { ...duck, label: 'Duck pond' },
    start: standBefore(pizzeria.x, pizzeria.z, START)!,
    homes,
    blocks: [],
    buildings: [],
    ramps: [],
    props: [],
    trees: [],
    stars: [],
    bowlingAlleys: [],
  };
}
