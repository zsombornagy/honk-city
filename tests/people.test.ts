import { describe, expect, it } from 'vitest';
import { makeColliders } from '../src/world/colliders';
import { type MovingBody, wholeOf } from '../src/world/motion';
import { People } from '../src/world/people';
import { BLOCK_HALF, makeLayout } from '../src/world/plan';

const DT = 1 / 60,
  layout = makeLayout(),
  obstacles = makeColliders(layout),
  nobody: MovingBody = { x: 900, y: 0, z: 900, vx: 0, vz: 0, r: 1 },
  makePeople = () => new People(layout, 60, { height: () => 0 }, (x, z, r, y) => obstacles.hit(x, z, r, y)),
  SIZES = { small: { length: 3.5, width: 1.7 }, bus: { length: 9.6, width: 2.4 } };
/** Metres from somebody to the metal of a car. */
const gap = (p: { x: number; z: number }, car: MovingBody) => {
  const { long = { x: 0, z: 0 } } = car;
  let least = Infinity;
  for (let k = -1; k <= 1; k += 0.05)
    least = Math.min(least, Math.hypot(p.x - car.x - long.x * k, p.z - car.z - long.z * k) - car.r);
  return least;
};

describe('people and a car that is parked on the pavement', () => {
  for (const [name, size] of Object.entries(SIZES))
    for (const turned of [0, 0.5, Math.PI / 2])
      it(`go around it and never through it: ${name}, turned by ${turned.toFixed(1)}`, () => {
        // In the middle of one side of the block where the first ones live
        const block = layout.blocks[3],
          car = wholeOf(size, { x: block.x, y: 0, z: block.z - BLOCK_HALF + 1.7, vx: 0, vz: 0, yaw: turned }),
          people = makePeople(),
          side = people.walkers.map(() => new Set<number>());
        let closest = Infinity;
        for (let t = 0; t < 150; t += DT) {
          people.update(DT, t, { ...nobody, x: block.x, z: block.z - 60 }, [], [car]);
          if (t < 5) continue;
          people.walkers.forEach((p, i) => {
            if (Math.abs(p.z - car.z) > 9 || Math.abs(p.x - car.x) > 25) return;
            closest = Math.min(closest, gap(p, car));
            if (Math.abs(p.x - car.x) > 7) side[i].add(Math.sign(p.x - car.x));
          });
        }
        expect(closest).toBeGreaterThan(0.2);
        // And they get past it.
        expect(side.filter((s) => s.size === 2).length).toBeGreaterThan(0);
      });
});

describe('somebody who is hit by a car', () => {
  it('rolls over the ground and not through it, with every hand and foot', () => {
    const people = makePeople(),
      // Two metres in front of somebody, and fast
      [who] = people.walkers,
      car = { ...nobody, x: who.x + 1.2, z: who.z, vx: -18, r: 1.3 };
    let deepest = 0,
      rolled = 0;
    for (let t = 0; t < 4; t += DT) {
      people.update(DT, t, t < 0.1 ? car : { ...car, x: who.x + 12, vx: 0 });
      const all = people.inspect().filter((p) => p.state === 'tumble' || p.state === 'flat');
      rolled += all.length;
      for (const p of all) deepest = Math.max(deepest, p.under);
    }
    expect(rolled).toBeGreaterThan(60);
    expect(deepest).toBeLessThan(0.05);
  });
});

describe('somebody in the way of the police', () => {
  it('leaps aside and is not pushed along in front of the car', () => {
    const people = makePeople(),
      [who] = people.walkers,
      police = (x: number): MovingBody => wholeOf(SIZES.small, { x, y: 0, z: who.z, vx: 20, vz: 0, yaw: Math.PI / 2 });
    const states = new Set<string>();
    let furthest = 0;
    for (let t = 0; t < 1.5; t += DT) {
      people.update(DT, t, { ...nobody, x: who.x, z: who.z + 30 }, [], [police(who.x - 15 + t * 20)]);
      const [p] = people.inspect(0);
      states.add(p.state);
      furthest = Math.max(furthest, Math.abs(p.x - who.x));
    }
    expect([...states].some((s) => s === 'jump' || s === 'tumble')).toBe(true);
    expect(furthest).toBeLessThan(8);
  });
});

describe('the bodies with joints', () => {
  it('go to whoever is near, also after a jump to the other end of the world', () => {
    const people = makePeople(),
      joints = () =>
        (people as unknown as { list: { body?: unknown; x: number; z: number }[] }).list.filter((p) => p.body),
      [who] = people.walkers,
      there = { ...nobody, x: who.x + 6, z: who.z + 6 };
    people.update(DT, 0, there);
    expect(joints().length).toBeGreaterThan(0);
    // Far away from everybody, in one moment
    people.update(DT, 1, { ...nobody, x: 9000, z: 9000 });
    expect(joints()).toHaveLength(0);
    people.update(DT, 2, there);
    expect(joints().length).toBeGreaterThan(0);
  });
});
