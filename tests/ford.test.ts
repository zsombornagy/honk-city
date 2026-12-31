import { describe, expect, it } from 'vitest';
import type { CarInput } from '../src/core/controls';
import { CarPhysics } from '../src/vehicles/carPhysics';
import { CAR_SPECS } from '../src/vehicles/catalog';
import { ford, freshWater, land, makeGround, makeLayout, riverPoints } from '../src/world/plan';

const ground = makeGround(makeLayout()),
  DT = 1 / 120,
  gas: CarInput = { steer: 0, gas: 1, brake: 0, clutch: 0, handbrake: false, shiftUp: false, shiftDown: false };
/** Places in the middle of the river, with the direction across it, away from bridges and from the sea. */
const crossings = riverPoints.slice(4, -12).flatMap((p, i) => {
  const q = riverPoints[i + 5],
    long = Math.hypot(q.x - p.x, q.z - p.z),
    [ax, az] = [(q.z - p.z) / long, -(q.x - p.x) / long];
  const free = [-34, -17, 0, 17, 34].every((s) => {
    const [x, z] = [p.x + ax * s, p.z + az * s];
    return !land.roads.near(x, z, 6) && !land.roads.overAt(x, z, 6);
  });
  return free ? [{ ...p, ax, az }] : [];
});
/** From one bank to the other at full gas. Returns what happened on the way. */
function cross(spec: (typeof CAR_SPECS)[0], { x, z, ax, az }: (typeof crossings)[0]) {
  const car = new CarPhysics(spec, ground);
  car.place(x - ax * 38, z - az * 38, Math.atan2(ax, az));
  car.vx = ax * 14;
  car.vz = az * 14;
  let wet = 0,
    deepest = 0,
    swims = false,
    fastest = 0,
    t = 0;
  for (; t < 40 && (car.x - x) * ax + (car.z - z) * az < 32; t += DT) {
    // On its line, whatever the bank does to the car
    car.yaw = Math.atan2(ax, az);
    car.step(gas, DT);
    const kind = ground.surface(car.x, car.z, car.y);
    swims ||= kind === 'water';
    if (kind !== 'ford') continue;
    wet += DT;
    if (wet > 1.5) fastest = Math.max(fastest, car.speed);
    deepest = Math.max(deepest, (freshWater(car.x, car.z) ?? -99) - car.y);
  }
  return { t, wet, deepest, swims, fastest };
}

describe('the river', () => {
  it('has places to cross it all along', () => {
    expect(crossings.length).toBeGreaterThan(8);
  });
  it('can be driven through by every car, slowly, and nobody has to swim', () => {
    for (const [i, spec] of CAR_SPECS.entries()) {
      const { t, wet, deepest, swims, fastest } = cross(spec, crossings[(i * 5) % crossings.length]);
      expect(swims, spec.id).toBe(false);
      expect(t, spec.id).toBeLessThan(20);
      expect(wet, spec.id).toBeGreaterThan(1);
      // The wheels are in the water, and the seats are not.
      expect(deepest, spec.id).toBeGreaterThan(0.35);
      expect(deepest, spec.id).toBeLessThan(0.75);
      expect(fastest, spec.id).toBeLessThan(16);
    }
  });
  it('is deep below a bridge, because no car fits between the gravel and the deck', () => {
    const tracks = [...land.roads.roads, ...(land.roads.rails ? [land.roads.rails.track] : [])];
    let below = 0;
    for (const { points, half } of tracks)
      for (const [i, p] of points.entries()) {
        const q = points[i + 1];
        if (!q || p.over !== 'bridge') continue;
        const long = Math.hypot(q.x - p.x, q.z - p.z),
          [rx, rz] = [(q.z - p.z) / long, -(q.x - p.x) / long];
        for (let s = -half - 5; s <= half + 5; s += 1) {
          const [x, z] = [p.x + rx * s, p.z + rz * s],
            // Down there, and not on the deck
            low = p.y - 6;
          if (ford(x, z) === undefined || land.roads.near(x, z, 3)) continue;
          below++;
          expect(ground.surface(x, z, low), `${x.toFixed(0)} ${z.toFixed(0)}`).not.toBe('ford');
        }
      }
    // It has really looked at the river.
    expect(below).toBeGreaterThan(100);
  });
  it('is no way through the lake or into the sea: those are deep', () => {
    expect(ground.surface(120, -905)).toBe('water');
    expect(ground.surface(700, 560)).toBe('water');
  });
});
