import { Group } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type ChaseEvent, Police } from '../src/game/pursuit/police';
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
/** Along a street at an even speed. */
const cruise = (t: number, v: number): PlayerBody => ({ ...still, z: -200 + t * v, vz: v });
/** In a circle that never leaves the police behind. */
const circle = (t: number): PlayerBody => {
  const a = t * 0.4;
  return {
    ...still,
    x: Math.sin(a) * 30,
    z: Math.cos(a) * 30,
    vx: Math.cos(a) * 12,
    vz: -Math.sin(a) * 12,
    yaw: a + Math.PI / 2,
  };
};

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

describe('the usual chase', () => {
  /** Plays a whole chase. Once caught, the player stands still, as the game makes it do. */
  function chase(player: (t: number) => PlayerBody, seconds = 90) {
    const police = new Police(),
      events: [ChaseEvent, number][] = [];
    police.call(player(0));
    let held: PlayerBody | undefined,
      most = 0;
    for (let t = 0; t < seconds; t += DT) {
      const event = police.update(DT, t, held ?? player(t), around, true);
      most = Math.max(most, police.caught);
      if (event) events.push([event, t]);
      if (event === 'caught') held = { ...player(t), vx: 0, vz: 0 };
      if (event) break;
    }
    return { police, events, most, held };
  }
  it('catches somebody who drives on and does not shake them off', () => {
    const { events } = chase(circle);
    expect(events[0][0]).toBe('caught');
    expect(events[0][1]).toBeLessThan(60);
  });
  it('is lost by somebody who is much faster', () => {
    const { events, most } = chase((t) => cruise(t, 60), 20);
    expect(events[0]?.[0]).toBe('escaped');
    expect(most).toBeLessThan(0.5);
  });
  it('ends with the police beside the car, and then they drive away', () => {
    const { police, events, held } = chase(circle);
    expect(events[0][0]).toBe('caught');
    expect(police.arrest).toBeDefined();
    const shown = () => police.cars.filter((c) => c.visible).length,
      start = events[0][1];
    let stood = 0,
      gone = 0,
      nearest = Infinity;
    for (let t = 0; t < 14; t += DT) {
      expect(police.update(DT, start + t, held!, around, true)).toBeUndefined();
      if (police.arrest) {
        stood += DT;
        expect(police.active).toBe(true);
        expect(shown()).toBeGreaterThan(0);
        nearest = Math.min(nearest, police.nearest);
      } else if (shown()) gone += DT;
    }
    expect(stood).toBeGreaterThan(1.4);
    expect(stood).toBeLessThan(6.5);
    expect(nearest).toBeLessThan(9);
    // They are seen driving away, and then they are not there any more.
    expect(gone).toBeGreaterThan(2);
    expect(police.active).toBe(false);
    expect(shown()).toBe(0);
  });
  it('and a hunt are over in the water', () => {
    const police = new Police();
    police.startHunt(60);
    for (let t = 0; t < 8; t += DT) police.update(DT, t, circle(t), around, true);
    expect(police.fishOut()?.total).toBe(60);
    expect(police.active || police.hunt).toBeFalsy();
    // No new chase while the player is still wet
    for (let t = 8; t < 20; t += DT) expect(police.update(DT, t, cruise(t, 40), around, true)).toBeUndefined();
  });
  it('is over at once when somebody ends it from outside', () => {
    const { police } = chase(circle);
    police.stop();
    expect(police.arrest).toBeUndefined();
    expect(police.cars.some((c) => c.visible)).toBe(false);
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
