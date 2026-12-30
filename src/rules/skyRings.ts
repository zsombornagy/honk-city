import { land, onWay, PLACES, type Point } from '../world/plan';

/** Coins for each ring in the sky, and for the last one of a round. */
export const RING_COINS = 3,
  ROUND_COINS = 30;
/** Inside of this many metres from its middle a plane has flown through. */
export const RING_RADIUS = 14;

export interface SkyRing extends Point {
  y: number;
}
/** Metres over the ground. The first ones are low, for somebody who has just learned to fly. */
const HIGH = 38;
const over = ({ x, z }: Point, high = HIGH): SkyRing => ({ x, z, y: Math.max(land.open(x, z), 0) + high });
const sight = (id: string) => PLACES.find((p) => p.id === id)!;

/** A round over the island from the east end of the runway, past everything worth seeing, and back to the west end. */
export const skyRings = (): SkyRing[] => [
  over({ x: 1290, z: 300 }, 45),
  over({ x: 1310, z: -250 }),
  over(sight('windmill')),
  over(sight('canyon'), 55),
  over({ x: 330, z: -1440 }),
  over(sight('lake'), 30),
  over(sight('cabbage')),
  over(sight('clearing')),
  over(onWay('West Bridge', 0.7), 45),
  over({ x: 0, z: 0 }, 75),
  over({ x: 440, z: 350 }, 42),
];
