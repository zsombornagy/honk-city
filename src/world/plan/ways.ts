import type { Dot } from './island/curve';
import * as island from './island/drawing';
import { chosenPlace } from './place/chosen';
import { placeWays } from './place/ways';

const place = chosenPlace(),
  chosen = place ? placeWays(place) : island;

/** Places where roads meet. Height is only given where it matters. */
export const NODES: Record<string, { at: Dot; y?: number }> = chosen.NODES;
/** All roads outside of Honk City. */
export const WAYS: island.Way[] = chosen.WAYS;
/** Towns with flat ground, drawn by hand. Real places have none: their houses are everywhere along the roads. */
export const TOWNS: island.Town[] = place ? [] : island.TOWNS;
