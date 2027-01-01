import { baron } from './baron';
import { bean } from './bean';
import { booster } from './booster';
import { boxy } from './boxy';
import { bus } from './bus';
import { camper } from './camper';
import { comet } from './comet';
import { coupe } from './coupe';
import { duck } from './duck';
import { estate } from './estate';
import { fireengine } from './fireengine';
import { goat } from './goat';
import { hotdog } from './hotdog';
import { hotrod } from './hotrod';
import { icecream } from './icecream';
import { limo } from './limo';
import { monster } from './monster';
import { muscle } from './muscle';
import { needle } from './needle';
import { pickup } from './pickup';
import { rocket } from './rocket';
import { streak } from './streak';
import { taxi } from './taxi';
import type { CarDefinition, CarId, CarSpec } from './types';
import { wagon } from './wagon';
import { wedge } from './wedge';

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
  estate,
  hotrod,
  boxy,
  limo,
  baron,
  duck,
  coupe,
  wedge,
  comet,
  streak,
  booster,
  needle,
};
export const CAR_SPECS: CarSpec[] = Object.values(CAR_CATALOG).map((c) => c.spec);
/** Falls back to the first car, so a save from another version never breaks the game. */
export const carSpec = (id: string): CarSpec => CAR_SPECS.find((c) => c.id === id) ?? CAR_SPECS[0];

export type { CarDefinition, CarId, CarSpec, Seat } from './types';
