import { bean } from './bean';
import { bus } from './bus';
import { camper } from './camper';
import { comet } from './comet';
import { duck } from './duck';
import { fireengine } from './fireengine';
import { goat } from './goat';
import { hotdog } from './hotdog';
import { hotrod } from './hotrod';
import { icecream } from './icecream';
import { limo } from './limo';
import { monster } from './monster';
import { muscle } from './muscle';
import { pickup } from './pickup';
import { rocket } from './rocket';
import { taxi } from './taxi';
import type { CarDefinition, CarId, CarSpec } from './types';
import { wagon } from './wagon';

/** Every car in the game, in the order of the garage: from cheap to dear. */
export const CAR_CATALOG: Record<CarId, CarDefinition> = {
  bean,
  wagon,
  taxi,
  pickup,
  goat,
  icecream,
  camper,
  hotdog,
  bus,
  rocket,
  muscle,
  fireengine,
  monster,
  hotrod,
  limo,
  duck,
  comet,
};
export const CAR_SPECS: CarSpec[] = Object.values(CAR_CATALOG).map((c) => c.spec);
/** Falls back to the first car, so a save from another version never breaks the game. */
export const carSpec = (id: string): CarSpec => CAR_SPECS.find((c) => c.id === id) ?? CAR_SPECS[0];

export type { CarDefinition, CarId, CarSpec, Seat } from './types';
