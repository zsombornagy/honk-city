import { Group } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PoliceCar } from '../src/game/pursuit/policeCar';
import type { PlayerBody } from '../src/game/pursuit/roadCar';
import { Colliders } from '../src/world/colliders';
import { directionOf, makeGround, makeLayout } from '../src/world/plan';

// Painting a car needs a browser, driving it does not.
vi.mock('../src/vehicles/carMesh', () => ({
  CarMesh: class {
    root = new Group();
    constructor(readonly spec: unknown) {}
    decorate() {}
    repair() {}
    update() {}
  },
}));

const DT = 1 / 60;
const layout = makeLayout();
/** Nothing but a flat field. */
const flat = Object.assign(Object.create(null), { height: () => 0, surface: () => 'road', hilly: () => false });
const around = { obstacles: new Colliders(), ground: makeGround(layout) };
const still: PlayerBody = { x: 3.4, y: 0, z: 0, vx: 0, vz: 0, r: 1.1, yaw: 0, mass: 1 };
beforeEach(() => {
  let n = 1;
  vi.spyOn(Math, 'random').mockImplementation(() => {
    n = (n * 16807) % 2147483647;
    return n / 2147483647;
  });
});

describe('a police car that touches the player', () => {
  const touch = (faster: number) => {
    const c = new PoliceCar();
    c.place(3.4, -3.5, 0);
    c.speed = 20 + faster;
    const hit = c.touch({ ...still, vz: 20 });
    return { c, hit };
  };
  it('stays at the bumper, and does not bounce off', () => {
    const { c, hit } = touch(4);
    expect(hit?.into).toBeCloseTo(4, 1);
    expect(c.dizzy).toBe(0);
    expect(c.speed).toBeCloseTo(20, 1);
  });
  it('is thrown aside by a real crash', () => {
    expect(touch(12).c.dizzy).toBeGreaterThan(0);
  });
});

describe('a police car around a slow player', () => {
  it('goes around it, and never through', () => {
    const creep = (t: number): PlayerBody => ({ x: 0, y: 0, z: t * 3, vx: 0, vz: 3, r: 1.2, yaw: 0, mass: 1 });
    for (const place of ['front', 'left', 'right', undefined] as const)
      for (const [x, z] of [
        [3.5, 0],
        [-3.5, 0],
        [0.5, -9],
      ]) {
        const c = new PoliceCar();
        c.place(x, z, 0);
        c.speed = 3;
        let least = 99;
        for (let t = 0; t < 12; t += DT) {
          const { aim, want } = c.chase(creep(t), t, DT, place);
          c.drive(aim, want, DT, { ...around, ground: flat }, t);
          least = Math.min(least, Math.hypot(c.x, c.z - t * 3));
        }
        const name = `${place} from ${x}`;
        expect(least, name).toBeGreaterThan(1.9);
        if (place === 'left') expect(c.x, name).toBeGreaterThan(1.5);
        if (place === 'right') expect(c.x, name).toBeLessThan(-1.5);
        if (place === 'front') expect(c.z - 36, name).toBeGreaterThan(2);
      }
  });
});

describe('a police car on its way', () => {
  /** Along a ramp from `from` metres before its middle, at 15 m/s; how high it is in every frame. */
  const over = (from: number) =>
    layout.ramps.map((r) => {
      const along: number[] = [];
      const c = new PoliceCar(),
        [dx, dz] = directionOf(r.facing),
        way = -Math.sign(from),
        aim = { x: r.x + dx * way * 90, z: r.z + dz * way * 90 },
        heights: number[] = [];
      c.place(r.x + dx * from, r.z + dz * from, Math.atan2(dx * way, dz * way));
      c.speed = 15;
      for (let t = 0; t < 4; t += DT) {
        c.drive(aim, 15, DT, around, t);
        heights.push(c.y);
        along.push((c.x - r.x) * dx + (c.z - r.z) * dz + r.l / 2);
      }
      return { r, heights, along, c };
    });
  it('drives up a ramp, flies, and comes down again', () => {
    for (const { r, heights, along } of over(-20)) {
      const top = Math.max(...heights);
      expect(top).toBeGreaterThan(r.h * 0.9);
      expect(top).toBeLessThan(r.h + 1.5);
      // On the ramp it is as high as the ramp, and does not fly over it.
      for (const [i, s] of along.entries())
        if (s > 0 && s < r.l - 0.3) expect(heights[i], `${s.toFixed(1)} m up`).toBeLessThan((s / r.l) * r.h + 0.15);
      // In the air it does not fall down at once.
      expect(heights.filter((y) => y > 0.3).length * DT).toBeGreaterThan(0.9);
      for (const [i, y] of heights.entries()) if (i) expect(Math.abs(y - heights[i - 1])).toBeLessThan(0.5);
    }
  });
  it('does not go through the high side of a ramp', () => {
    for (const { r, heights, c } of over(20)) {
      expect(Math.max(...heights), `${r.x} ${r.z}`).toBeLessThan(0.1);
      // It counts as stuck, so another one can come.
      expect(c.speed).toBeLessThan(2);
    }
  });
  it('stays out of the water', () => {
    const c = new PoliceCar();
    c.place(200, 60, Math.PI / 2);
    c.speed = 25;
    for (let t = 0; t < 12; t += DT) {
      c.drive({ x: 900, z: 60 }, 25, DT, around, t);
      expect(around.ground.surface(c.x, c.z, c.y)).not.toBe('water');
    }
  });
});

it('stays where it is on a ramp when no time has passed, and does not become "not a number"', () => {
  const c = new PoliceCar(),
    ramp = Object.assign(Object.create(null), { height: () => 1, surface: () => 'road', hilly: () => false });
  c.place(0, 0, 0, 1);
  c.speed = 5;
  const drive = (dt: number) =>
    c.drive({ x: 0, z: 50 }, 10, dt, { ...around, obstacles: new Colliders(), ground: ramp }, 0);
  drive(0);
  for (let i = 0; i < 5; i++) drive(DT);
  const { rotation, position } = c.mesh.root;
  for (const v of [c.x, c.y, c.z, c.speed, rotation.x, rotation.y, position.y]) expect(v).toBeTypeOf('number');
  expect([c.x, c.y, c.z, c.speed, rotation.x, rotation.y, position.y].every(Number.isFinite)).toBe(true);
  expect(c.z).toBeGreaterThan(0);
});
