import { describe, expect, it } from 'vitest';
import type { CarInput } from '../src/core/controls';
import { lerp, wrapAngle } from '../src/core/math';
import { RING_RADIUS, skyRings } from '../src/rules/skyRings';
import { type Air, PlanePhysics } from '../src/vehicles/planePhysics';
import { PLANES, planeSpec } from '../src/vehicles/planes';
import { type Collider, Colliders, makeColliders } from '../src/world/colliders';
import { addHideoutColliders } from '../src/world/hideouts';
import { addIslandColliders } from '../src/world/island';
import { airportWalls } from '../src/world/island/airport';
import { settlementColliders } from '../src/world/island/settlements';
import {
  AIRPORT,
  AIRPORT_HOUSES,
  atHonkCity,
  BOARDING,
  inAirport,
  land,
  makeGround,
  makeLayout,
  NETWORK,
  onTarmac,
  planCountry,
  RUNWAY,
  TAKE_OFF,
  WORLD,
} from '../src/world/plan';

const idle: CarInput = { steer: 0, gas: 0, brake: 0, clutch: 0, shiftUp: false, shiftDown: false, handbrake: false },
  DT = 1 / 120,
  layout = makeLayout(),
  ground = makeGround(layout),
  flat: Air = { height: () => 0, surface: () => 'road', below: () => ({ y: 0, water: false }) };

/** `until`: it stops as soon as `look` says so. */
const fly = (
  p: PlanePhysics,
  seconds: number,
  input: Partial<CarInput>,
  look: () => unknown = () => {},
  until = false,
) => {
  for (let t = 0; t < seconds; t += DT) {
    p.step({ ...idle, ...input }, DT);
    if (look() === true && until) return;
  }
};
/** In the air over nothing but a flat field. */
const cruising = (y = 80, world = flat, spec = PLANES[0]) => {
  const p = new PlanePhysics(world, WORLD, spec);
  p.place(0, -800, 0);
  Object.assign(p, { y, flying: true, speed: lerp(spec.slow, spec.fast, p.lever) });
  return p;
};

describe('the airport', () => {
  it('has a flat runway of asphalt, with nothing at its ends', () => {
    for (let x = RUNWAY.x - RUNWAY.w / 2 + 1; x < RUNWAY.x + RUNWAY.w / 2; x += 10)
      for (const side of [-10, 0, 10]) {
        expect(ground.surface(x, RUNWAY.z + side)).toBe('road');
        expect(ground.height(x, RUNWAY.z + side)).toBeCloseTo(AIRPORT.y, 0);
      }
  });
  it('can be reached by road, and its houses stand on grass beside the asphalt', () => {
    expect(NETWORK.nearest(BOARDING).edge.name).toBe('Airport Road');
    expect(onTarmac(BOARDING.x, BOARDING.z, -5)).toBe(true);
    for (const { x, z, w, d } of Object.values(AIRPORT_HOUSES))
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
        [0, 0],
      ]) {
        const px = x + (a * w) / 2,
          pz = z + (b * d) / 2;
        expect(inAirport(px, pz), `${px} ${pz}`).toBe(true);
        expect(onTarmac(px, pz), `${px} ${pz}`).toBe(false);
        expect(land.roads.near(px, pz, 1), `${px} ${pz}`).toBeUndefined();
      }
  });
});

describe('the rings in the sky', () => {
  it('hang free in the air, and each can be reached from the one before', () => {
    const rings = skyRings(),
      walls = new Colliders();
    for (const c of settlementColliders()) walls.add(c);
    for (const c of airportWalls()) walls.add(c);
    let from = { x: RUNWAY.x + RUNWAY.w / 2, y: AIRPORT.y, z: RUNWAY.z };
    for (const [i, ring] of rings.entries()) {
      expect(ring.y - ground.height(ring.x, ring.z), `ring ${i}`).toBeGreaterThan(RING_RADIUS + 5);
      expect(walls.hit(ring.x, ring.z, RING_RADIUS, ring.y - RING_RADIUS), `ring ${i}`).toBeUndefined();
      const far = Math.hypot(ring.x - from.x, ring.z - from.z);
      expect(far, `ring ${i}`).toBeGreaterThan(200);
      // It climbs 13 metres in a second and flies 60 in that time.
      expect((ring.y - from.y) / far, `ring ${i}`).toBeLessThan(0.18);
      from = ring;
    }
  });
});

describe('houses and a plane', () => {
  it('nothing at all is solid high in the sky', () => {
    const all: Collider[] = [],
      walls = Object.assign(new Colliders(), { add: (c: Collider) => all.push(c) });
    addIslandColliders(walls);
    addHideoutColliders(walls);
    expect(all.length).toBeGreaterThan(1000);
    const endless = all.filter((c) => c.high === undefined || c.high > ground.height(c.x, c.z) + 250);
    expect(endless.map((c) => `${Math.round(c.x)} ${Math.round(c.z)}`)).toEqual([]);
  });
  it('are solid up to the roof, and free above', () => {
    const walls = new Colliders();
    for (const c of settlementColliders()) walls.add(c);
    const b = planCountry().buildings.reduce((a, c) => (c.h > a.h ? c : a)),
      top = (b.y ?? 0) + b.h;
    expect(walls.hit(b.x, b.z, 2.4, top - 1)).toBeDefined();
    expect(walls.hit(b.x, b.z, 2.4, top + 6)).toBeUndefined();
    for (const h of layout.buildings) {
      const city = makeColliders(layout);
      expect(city.hit(h.x, h.z, 1, 1)).toBeDefined();
      expect(city.hit(h.x, h.z, 1, h.h + 8)).toBeUndefined();
      break;
    }
  });
});

const kinds = PLANES.map((spec) => [spec.id, spec] as const);

describe('a plane', () => {
  it.each(kinds)('%s takes off from the runway with nothing but the gas', (_, spec) => {
    const p = new PlanePhysics(ground, WORLD, spec);
    p.place(TAKE_OFF.x, TAKE_OFF.z, TAKE_OFF.yaw);
    let left = 0;
    fly(p, 9, { gas: 1 }, () => {
      if (!p.flying) left = p.x;
    });
    expect(p.flying).toBe(true);
    // Not only at the very end of it
    expect(left).toBeLessThan(RUNWAY.x + RUNWAY.w / 2 - 120);
    expect(p.y).toBeGreaterThan(AIRPORT.y + 30);
  });
  it('does not fly a loop right after the start because the pedal is still down', () => {
    const p = new PlanePhysics(ground, WORLD);
    p.place(TAKE_OFF.x, TAKE_OFF.z, TAKE_OFF.yaw);
    fly(p, 12, { gas: 1 }, () => {
      expect(p.pitch).toBeGreaterThan(-0.6);
    });
    // Let go once, and the pedal does everything again.
    fly(p, 0.3, {});
    let over = false;
    fly(p, 6, { gas: 1, stick: 6 }, () => {
      over ||= p.top.y < -0.5;
    });
    expect(over).toBe(true);
  });
  it.each(kinds)('%s leaves the ground also when nobody pulls', (_, spec) => {
    const p = new PlanePhysics(ground, WORLD, spec);
    p.place(TAKE_OFF.x, TAKE_OFF.z, TAKE_OFF.yaw);
    fly(p, 12, { gas: 1, lift: 0 });
    expect(p.flying).toBe(true);
    expect(p.y).toBeGreaterThan(AIRPORT.y + 5);
  });
  it.each(kinds)('%s flies straight on when nobody touches anything', (_, spec) => {
    const p = cruising(200, flat, spec);
    fly(p, 8, {});
    expect(p.y).toBeCloseTo(200, 0);
    expect(p.x).toBeCloseTo(0, 0);
    expect(p.roll).toBeCloseTo(0, 2);
  });
  it('lifts its nose with the gas pedal and lowers it with the brake, and it stays there', () => {
    const up = cruising(),
      down = cruising();
    fly(up, 0.5, { gas: 1 });
    fly(down, 0.5, { brake: 1 });
    // Nose up is negative.
    expect(up.pitch).toBeLessThan(-0.25);
    expect(down.pitch).toBeGreaterThan(0.2);
    // The hand on the stick is a little late, and then nothing moves any more.
    fly(up, 0.6, {});
    const { pitch } = up;
    fly(up, 1, {});
    expect(up.pitch).toBeCloseTo(pitch, 1);
  });
  it.each(kinds)('%s flies a loop, and comes out of it where it went in', (_, spec) => {
    const p = cruising(300, flat, spec);
    p.speed = spec.fast;
    let onItsBack = false,
      high = 0;
    fly(
      p,
      12,
      { lift: 1, stick: 6 },
      () => {
        onItsBack ||= p.top.y < -0.9;
        high = Math.max(high, p.y);
        return onItsBack && p.top.y > 0.98;
      },
      true,
    );
    expect(onItsBack).toBe(true);
    expect(high).toBeGreaterThan(340);
    expect(p.top.y).toBeGreaterThan(0.95);
    // To the same side as before, and no step aside
    expect(Math.abs(p.yaw)).toBeLessThan(0.1);
    expect(Math.abs(p.x)).toBeLessThan(5);
  });
  it('gets fast in a dive and slow in a climb', () => {
    const down = cruising(600),
      up = cruising(100),
      level = cruising(100);
    down.point(0, 0.9);
    up.point(0, -0.9);
    for (const p of [down, up, level]) fly(p, 3, {});
    expect(down.speed).toBeGreaterThan(level.speed + 15);
    expect(up.speed).toBeLessThan(level.speed - 12);
  });
  it('lets its nose fall when it has become too slow, and flies again', () => {
    const p = cruising(400);
    p.point(0, -1.5);
    p.lever = 0;
    let slowest = 99;
    fly(p, 15, {}, () => {
      slowest = Math.min(slowest, p.speed);
    });
    expect(slowest).toBeLessThan(p.spec.slow * 0.75);
    expect(p.speed).toBeGreaterThan(p.spec.slow * 0.9);
    expect(p.y).toBeGreaterThan(50);
  });
  it('does not hang on its tail for ever, however exactly it points up', () => {
    for (const pitch of [-Math.PI / 2, -1.569, -1.56]) {
      const p = cruising(300);
      p.point(0, pitch);
      let highest = 0;
      fly(p, 40, {}, () => {
        highest = Math.max(highest, p.y);
      });
      expect(highest, `${pitch}`).toBeLessThan(720);
      expect(p.speed, `${pitch}`).toBeGreaterThan(p.spec.slow * 0.75);
    }
  });
  it('turns upright by itself when somebody on his back lets go', () => {
    const p = cruising(400);
    p.top = { x: 0, y: -1, z: 0 };
    fly(p, 3, {});
    expect(p.top.y).toBeGreaterThan(0.95);
  });
  it('turns to the side to which it leans', () => {
    const right = cruising();
    fly(right, 1, { steer: 1 });
    // North is -z, so right of a plane that looks to the south is west.
    expect(right.x).toBeLessThan(-2);
    expect(right.roll).toBeGreaterThan(0.5);
    // Without losing height: one can look for somebody else meanwhile.
    fly(right, 3, { steer: 1 });
    expect(Math.abs(right.y - 80)).toBeLessThan(3);
    fly(right, 3, {});
    expect(right.roll).toBeCloseTo(0, 1);
  });
  it('turns tighter for whoever pulls as well', () => {
    const lazy = cruising(300),
      keen = cruising(300),
      angle = (p: PlanePhysics, lift: number) => {
        let all = 0,
          last = p.yaw;
        fly(p, 2, { steer: 1, lift }, () => {
          all += Math.abs(wrapAngle(p.yaw - last));
          last = p.yaw;
        });
        return all;
      };
    expect(angle(keen, 1)).toBeGreaterThan(angle(lazy, 0) * 1.5);
  });
  it('rolls once with the button, and flies on as before', () => {
    const p = cruising(300);
    let over = false;
    fly(p, DT, { handbrake: true });
    fly(p, 2, {}, () => {
      over ||= p.top.y < -0.9;
    });
    expect(over).toBe(true);
    expect(p.top.y).toBeGreaterThan(0.98);
    expect(Math.abs(p.y - 300)).toBeLessThan(6);
  });
  it('has a lever for the power: the gear stick, two paddles or the triggers', () => {
    const speed = (input: Partial<CarInput>, first = {}) => {
      const p = cruising(300);
      fly(p, DT, first);
      fly(p, 16, input);
      return p.speed;
    };
    expect(speed({ stick: 1 })).toBeCloseTo(PLANES[0].slow, 0);
    expect(speed({ stick: 6 })).toBeCloseTo(PLANES[0].fast, 0);
    expect(speed({}, { shiftUp: true })).toBeGreaterThan(speed({}) + 5);
    expect(speed({}, { shiftDown: true })).toBeLessThan(speed({}) - 5);
    expect(speed({ boost: 1 })).toBeCloseTo(PLANES[0].fast, 0);
    expect(speed({ boost: -1 })).toBeCloseTo(PLANES[0].slow, 0);
  });
  it('lands when it comes down gently, and stands still', () => {
    const p = cruising(25);
    p.point(0, 0.15);
    let touch = 0;
    fly(p, 12, { stick: 1 }, () => {
      touch = Math.max(touch, p.landed);
    });
    expect(p.flying).toBe(false);
    expect(touch).toBeGreaterThan(0);
    fly(p, 6, { brake: 1 });
    fly(p, 1, {});
    expect(Math.abs(p.speed)).toBeLessThan(5);
  });
  it('stays on the ground when the nose was pulled up a little for the landing', () => {
    for (const spec of PLANES) {
      const p = cruising(12, flat, spec);
      p.speed = spec.slow;
      p.point(0, 0.14);
      fly(p, 0.5, { stick: 1 });
      let hops = 0;
      fly(p, 8, { stick: 1 }, () => !p.flying, true);
      p.tookOff = false;
      // The hand is still on the stick.
      fly(p, 2, { lift: 0.3, gas: 0.3, stick: 1 }, () => {
        if (p.tookOff) hops++;
        p.tookOff = false;
      });
      expect([p.flying, hops], spec.id).toEqual([false, 0]);
      // Let go, and it may fly again.
      fly(p, 0.3, {});
      fly(p, 6, { gas: 1 });
      expect(p.flying, spec.id).toBe(true);
    }
  });
  it('takes off again at once for whoever touches the ground and pulls hard', () => {
    for (const spec of PLANES) {
      const p = cruising(8, flat, spec);
      p.speed = spec.slow;
      p.point(0, 0.14);
      fly(p, 8, { stick: 1 }, () => !p.flying, true);
      fly(p, 0.2, { lift: 0.3, gas: 0.3 });
      fly(p, 4, { lift: 1, gas: 1 });
      expect(p.flying, spec.id).toBe(true);
    }
  });
  it('stands still for everybody while it waits for a game', () => {
    const p = cruising(200);
    p.waits = true;
    fly(p, 1, { gas: 1 });
    expect([p.y, p.speed]).toEqual([200, 0]);
    p.waits = false;
    // And then at once as fast as it was
    expect(p.speed).toBeGreaterThan(30);
  });
  it.each(kinds)('%s bounces off the ground from a dive, and flies on', (_, spec) => {
    const p = cruising(120, flat, spec);
    p.point(0, 1.2);
    let hard = 0;
    fly(p, 6, {}, () => {
      hard = Math.max(hard, p.bumped);
      expect(p.y).toBeGreaterThan(-0.01);
    });
    expect(hard).toBeGreaterThan(10);
    expect(p.flying).toBe(true);
    expect(p.top.y).toBeGreaterThan(0.3);
  });
  it('never gets into a mountain, however somebody flies', () => {
    for (const spec of PLANES)
      for (const [x, yaw] of [
        [-735, 0],
        [-560, 0],
        [-40, 0],
        [620, 0],
        [930, 0],
      ]) {
        const p = new PlanePhysics(ground, WORLD, spec);
        p.place(x, -2050, yaw);
        Object.assign(p, { flying: true, y: 30, speed: 44 });
        fly(p, 40, {}, () => {
          expect(p.y - ground.below(p.x, p.z, p.y + 2).y).toBeGreaterThan(-0.6);
          expect(Number.isFinite(p.yaw + p.roll + p.pitch + p.x)).toBe(true);
        });
      }
  });
  it('only swims with floats, and then it takes off from the water again', () => {
    // Deep sea: its bed is far below its surface.
    const sea: Air = { height: () => -13, surface: () => 'water', below: () => ({ y: -0.9, water: true }) },
      wheels = cruising(8, sea),
      floats = cruising(8, sea, planeSpec('sea'));
    for (const p of [wheels, floats]) p.point(0, 0.12);
    fly(wheels, 12, { stick: 1 }, () => expect(wheels.flying).toBe(true));
    fly(floats, 8, { stick: 1 });
    expect([floats.flying, floats.afloat]).toEqual([false, true]);
    expect(floats.y).toBeCloseTo(-0.9, 1);
    fly(floats, 9, { gas: 1 });
    expect([floats.flying, floats.y > 10]).toEqual([true, true]);
  });
  it('is held up by water, by the hill over a tunnel, and by a bridge only from above', () => {
    // Out in the bay, in the lake and in the river, everywhere where a wheel would be in the water
    let deep = 0;
    for (let x = WORLD.west - 400; x < WORLD.east + 400; x += 60)
      for (let z = WORLD.north - 400; z < WORLD.south + 400; z += 60) {
        const { y, water } = ground.below(x, z, 100);
        expect(y, `${x} ${z}`).toBeGreaterThan(-1.5);
        if (water && ground.height(x, z) < -10) deep++;
      }
    expect(deep).toBeGreaterThan(50);
    let bridges = 0,
      tunnels = 0;
    for (const { points, over } of land.roads.roads.flatMap((r) =>
      r.points.map((p) => ({ points: p, over: land.roads.overAt(p.x, p.z) })),
    )) {
      if (!over) continue;
      const { x, z } = points,
        open = land.open(x, z);
      if (atHonkCity(x, z)) continue;
      if (over.over === 'tunnel') {
        tunnels++;
        expect(ground.below(x, z, over.y + 1).y).toBeCloseTo(open);
      } else if (over.y - open > 4) {
        bridges++;
        expect(ground.below(x, z, over.y + 5).y).toBeCloseTo(over.y);
        // Under it nobody is lifted onto it.
        expect(ground.below(x, z, over.y - 3).y).toBeLessThan(over.y - 0.7);
      }
    }
    expect(Math.min(bridges, tunnels)).toBeGreaterThan(3);
  });
  it('hops off a roof, and bounces off a wall', () => {
    const p = cruising(30);
    p.point(0, 0.2);
    expect(p.hop(30.2)).toBe(true);
    expect([p.y, p.vy > 0]).toEqual([30.2, true]);
    expect(p.hop(45)).toBe(false);
    // It flies to the south, and the wall points to the north.
    const wall = cruising(30);
    expect(wall.bounce(0, -1, 0.5)).toBeGreaterThan(20);
    expect(wall.ahead.z).toBeLessThan(0);
    expect(wall.top.y).toBeGreaterThan(0.5);
  });
  it('is turned around by the wind at the end of the world', () => {
    for (const spec of PLANES) {
      const p = new PlanePhysics(flat, WORLD, spec);
      p.place(WORLD.east - 50, -800, Math.PI / 2);
      Object.assign(p, { flying: true, y: 100, speed: spec.fast });
      let furthest = 0;
      fly(p, 30, { steer: 0, stick: 6 }, () => {
        furthest = Math.max(furthest, p.x);
      });
      expect(furthest, spec.id).toBeLessThan(WORLD.east + 650);
      expect(p.x, spec.id).toBeLessThan(WORLD.east);
    }
  });
});
