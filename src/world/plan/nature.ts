import type { Edges } from './chart';
import { shore } from './grid';
import * as island from './island/shape';
import { chosenPlace } from './place/chosen';
import { type PlaceNature, placeNature } from './place/nature';

/** What the rest of the plan wants to know about the land, whichever map is played. */
export interface Nature {
  /** The square of the world that has land in it, with some sea around. */
  WORLD: Edges;
  /** Metres to the coast: positive on land. */
  coast(x: number, z: number): number;
  /** How much of a region is here, 0 to 1. */
  inRegion(region: island.Region, x: number, z: number): number;
  /** The land as nature made it: before there were roads. */
  wildHeight(x: number, z: number): number;
  /** Height at which a road is built: over the water, not down in its bed. */
  roadBed(x: number, z: number): number;
  /** Height of a lake or a river here, or undefined where there is neither. */
  freshWater(x: number, z: number): number | undefined;
  /** Height of the water that one can drive through, or undefined: rivers, and everything else near its shore. */
  ford(x: number, z: number): number | undefined;
  /** How many metres below that water wheels find firm ground. */
  bedDepth(x: number, z: number): number;
  /** Metres to the island of Honk City: negative on it. Endless on maps that do not have it. */
  fromCity(x: number, z: number): number;
}

const place = chosenPlace();
/** Rivers and ponds of a real place. */
export const placeWaters: Pick<PlaceNature, 'rivers' | 'ponds' | 'water'> | undefined = place && placeNature(place);
const chosen: Nature = (placeWaters as PlaceNature | undefined) ?? {
  ...island,
  // The roads of the island were drawn around its water.
  roadBed: island.wildHeight,
  fromCity: shore,
};

/** Whether Honk City is on this map, with its grid of streets, its beaches and its big island. */
export const HONK_CITY = !place;
export const { WORLD, coast, inRegion, wildHeight, roadBed, freshWater, ford, bedDepth, fromCity } = chosen;

/** On the island of Honk City, or in the water close around it. There the plan of the city counts. */
export const atHonkCity = (x: number, z: number) => fromCity(x, z) < 34;
/** How much one hears of the sea: 1 at the water, 0 inland. */
export function seaside(x: number, z: number): number {
  const inland = Math.max(-fromCity(x, z), coast(x, z));
  return Math.min(1, Math.max(0, 1 - inland / 60));
}
/** Whether many people live around here. */
export function inBigTown(x: number, z: number): boolean {
  if (atHonkCity(x, z)) return true;
  const id = HONK_CITY ? island.townAt(x, z)?.id : undefined;
  return id === 'newCity' || id === 'oldTown';
}
/** The town of the island at this place. Real places are not divided into towns. */
export const townAt = (x: number, z: number) => (HONK_CITY ? island.townAt(x, z) : undefined);
