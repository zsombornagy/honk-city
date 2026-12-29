import { CarPhysics } from './carPhysics';
import type { CarSpec } from './catalog';

const known = new Map<CarSpec, number>();

/**
 * How fast a car gets on a flat road, in km/h. It is driven to find out: the last gear could go faster than the air lets
 * it, so the numbers of the gears would promise too much.
 */
export function topSpeed(spec: CarSpec): number {
  let top = known.get(spec);
  if (top === undefined) {
    const car = new CarPhysics(spec, { height: () => 0, surface: () => 'road' }),
      gas = { steer: 0, gas: 1, brake: 0, clutch: 0, handbrake: false, shiftUp: false, shiftDown: false };
    // After a minute no car gets any faster.
    for (let i = 0; i < 60 * 60; i++) car.step(gas, 1 / 60);
    top = car.speed * 3.6;
    known.set(spec, top);
  }
  return top;
}
