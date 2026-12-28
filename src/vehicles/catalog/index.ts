import { bean } from './bean';
import { icecream } from './icecream';
import { monster } from './monster';
import { pickup } from './pickup';
import { rocket } from './rocket';
import type { CarDefinition, CarId, CarSpec } from './types';

/** Every car in the game, in the order of the garage. */
export const CAR_CATALOG: Record<CarId, CarDefinition> = { bean, pickup, icecream, rocket, monster };
export const CAR_SPECS: CarSpec[] = Object.values(CAR_CATALOG).map((c) => c.spec);
/** Falls back to the first car, so a save from another version never breaks the game. */
export const carSpec = (id: string): CarSpec => CAR_SPECS.find((c) => c.id === id) ?? CAR_SPECS[0];

export type { CarDefinition, CarId, CarSpec, Seat } from './types';
