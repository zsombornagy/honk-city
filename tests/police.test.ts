import { Group } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PoliceCar } from '../src/game/pursuit/policeCar';
import type { PlayerBody } from '../src/game/pursuit/roadCar';
import { Colliders } from '../src/world/colliders';
import { Driver } from '../src/world/driver';
import { directionOf, makeGround, makeLayout } from '../src/world/plan';
import { inside } from './fixtures/shape';

// Painting a car needs a browser, driving it does not.
vi.mock('../src/vehicles/carMesh', () => ({
  CarMesh: class {
    root = new Group();
    body = new Group();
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
          // Two bumpers that touch push each other apart, as in the game.
          c.touch(creep(t));
          least = Math.min(least, Math.hypot(c.x, c.z - t * 3));
        }
        const name = `${place} from ${x}`;
        expect(least, name).toBeGreaterThan(1.6);
        // It stays with the player. Who stands where exactly is seen with three of them, in `hunt.test.ts`.
        expect(Math.hypot(c.x, c.z - 36), name).toBeLessThan(9);
      }
  });
});

describe('a police car is a car', () => {
  const free = { obstacles: new Colliders(), ground: flat };
  /** Drives for some seconds towards places that `to` names. Calls `look` after every step. */
  const go = (
    c: PoliceCar,
    to: (t: number) => { x: number; z: number },
    want: number,
    seconds: number,
    look: (t: number, last: { yaw: number; speed: number }) => void = () => {},
  ) => {
    for (let t = 0; t < seconds; t += DT) {
      const last = { yaw: c.yaw, speed: c.speed };
      c.drive(to(t), want, DT, free, t);
      look(t, last);
    }
  };
  it('knows what ice is, and stays on the road in a bend', () => {
    /** How far it gets off a round road, 25 metres from the middle. */
    const off = (wet: number, ice: number) => {
      const c = new PoliceCar(),
        ground = { ...flat, slippery: () => ({ wet, ice }) };
      c.place(25, 0, 0);
      c.speed = 8;
      let most = 0;
      for (let t = 0; t < 25; t += DT) {
        const a = Math.atan2(c.z, c.x) + 0.45;
        c.drive({ x: Math.cos(a) * 25, z: Math.sin(a) * 25 }, 30, DT, { ...free, ground }, t);
        most = Math.max(most, Math.abs(Math.hypot(c.x, c.z) - 25));
      }
      return most;
    };
    expect(off(0, 1)).toBeLessThan(off(0, 0) + 1);
    expect(off(1, 0)).toBeLessThan(off(0, 0) + 1);
  });
  it('needs room for a bend: at speed it cannot turn on the spot', () => {
    for (const v of [8, 15, 25]) {
      const c = new PoliceCar();
      c.place(0, 0, 0);
      c.speed = v;
      let most = 0;
      go(
        c,
        () => ({ x: c.x + 50, z: c.z }),
        v,
        0.8,
        (_, last) => {
          most = Math.max(most, (Math.abs(c.yaw - last.yaw) / DT) * Math.max(3, last.speed));
        },
      );
      // Metres a second squared to the side. A kite had 26.
      expect(most, `${v} m/s`).toBeLessThan(17);
    }
  });
  it('knows how far its wheels turn, also very fast', () => {
    for (const v of [20, 42, 66]) {
      const c = new PoliceCar();
      c.place(0, 0, 0);
      c.speed = v;
      let most = 0;
      // A wide bend, for which there is grip enough
      const radius = Math.max(60, (v * v) / 8);
      go(
        c,
        () => {
          const a = Math.atan2(c.z, radius - c.x) + (v * 0.5) / radius;
          return { x: radius - Math.cos(a) * radius, z: Math.sin(a) * radius };
        },
        v,
        3,
        () => {
          most = Math.max(most, Math.abs(Math.hypot(radius - c.x, c.z) - radius));
        },
      );
      expect(most, `${v} m/s ${most.toFixed(2)}`).toBeLessThan(0.8);
    }
  });
  it('brakes before a corner, gets around it, and is fast again', () => {
    const c = new PoliceCar();
    c.place(0, 0, 0);
    c.speed = 24;
    let slowest = 99,
      furthest = 0;
    // Along z, and at z = 60 to the left
    const way = () => (c.z < 48 ? { x: 0, z: c.z + 14 } : { x: c.x + 12, z: 60 });
    go(c, way, 24, 9, () => {
      slowest = Math.min(slowest, c.speed);
      furthest = Math.max(furthest, c.z);
    });
    expect(slowest).toBeGreaterThan(3);
    expect(slowest).toBeLessThan(16);
    expect(furthest).toBeLessThan(74);
    expect(c.x).toBeGreaterThan(50);
    expect(c.speed).toBeGreaterThan(18);
  });
  it('comes back to somebody behind it, with a turn and not by magic', () => {
    const c = new PoliceCar();
    c.place(0, 0, 0);
    c.speed = 10;
    let nearest = 99;
    go(
      c,
      () => ({ x: 0, z: -40 }),
      15,
      12,
      () => {
        nearest = Math.min(nearest, Math.hypot(c.x, c.z + 40));
      },
    );
    expect(nearest).toBeLessThan(4);
  });
  it('backs out when it stands against a wall', () => {
    const walls = new Colliders();
    walls.add({ x: -2.4, z: 6, hw: 3, hd: 1 });
    const c = new PoliceCar();
    c.place(0, 2, 0);
    for (let t = 0; t < 26; t += DT) c.drive({ x: 0, z: 40 }, 12, DT, { obstacles: walls, ground: flat }, t);
    expect(c.z).toBeGreaterThan(9);
  });
  it('pushes a car of the traffic aside, and does not drive through it', () => {
    const other = new Driver(0);
    Object.assign(other, { x: 1.2, y: 0, z: 30, yaw: 0, speed: 0 });
    const c = new PoliceCar();
    c.place(0, 0, 0);
    c.speed = 20;
    let deep = 0,
      slowest = 99;
    for (let t = 0; t < 3; t += DT) {
      c.drive({ x: 0, z: 200 }, 20, DT, { ...free, traffic: [other] }, t);
      if (other.dizzy > 0) other.slide(DT);
      deep = Math.max(deep, inside(c, { x: other.x, z: other.z, yaw: other.yaw, spec: other.mesh.spec }));
      slowest = Math.min(slowest, c.speed);
    }
    expect(deep).toBeLessThan(0.6);
    expect(c.z).toBeGreaterThan(40);
    expect(slowest).toBeLessThan(20);
  });
});

describe('police cars and others', () => {
  const free = { obstacles: new Colliders(), ground: flat };
  it('two that meet nose to nose stop, and find a way past each other', () => {
    const a = new PoliceCar(),
      b = new PoliceCar();
    a.place(0, 0, 0);
    b.place(0, 40, Math.PI);
    a.speed = b.speed = 18;
    let pressing = 0;
    for (let t = 0; t < 20; t += DT) {
      a.drive({ x: 0, z: 90 }, 18, DT, free, t);
      b.drive({ x: 0, z: -50 }, 18, DT, free, t);
      a.part(b);
      // Bumper to bumper, and still with full power
      if (Math.hypot(a.x - b.x, a.z - b.z) < 5.2 && Math.cos(a.yaw - b.yaw) < -0.8 && a.speed + b.speed > 12)
        pressing += DT;
    }
    expect(pressing).toBeLessThan(0.4);
    expect(a.z - b.z).toBeGreaterThan(20);
  });
  it('do not let go of the player because somebody drives further ahead', () => {
    const drive = (other: number) => {
      const c = new PoliceCar(),
        calm = new Driver(0);
      Object.assign(calm, { x: 0, y: 0, z: other, yaw: 0 });
      c.place(0, 0, 0);
      c.speed = 20;
      let aside = 0;
      for (let t = 0; t < 0.6; t += DT) {
        c.drive({ x: 0, z: c.z + 6 }, 20, DT, { ...free, traffic: [calm] }, t);
        aside = Math.max(aside, Math.abs(c.x));
        calm.z += 20 * DT;
      }
      return aside;
    };
    expect(drive(18)).toBeLessThan(0.3);
  });
  it('are put back on the shore when somebody pushes them into the water', () => {
    const river = { height: () => 0, surface: (x: number) => (x > 4 ? 'water' : 'grass'), hilly: () => false } as never,
      c = new PoliceCar();
    c.place(3, 0, 0);
    c.drive({ x: 3, z: 50 }, 5, DT, { ...free, ground: river }, 0);
    c.x += 2;
    for (let t = 0; t < 4; t += DT) c.drive({ x: 60, z: 40 }, 15, DT, { ...free, ground: river }, t);
    expect(c.x).toBeLessThan(4.5);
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
      // On the kerb, and not on the ramp
      expect(Math.max(...heights), `${r.x} ${r.z}`).toBeLessThan(0.2);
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
