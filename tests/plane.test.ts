import { describe, expect, it } from 'vitest';
import type { CarInput } from '../src/core/controls';
import { RING_RADIUS, skyRings } from '../src/rules/skyRings';
import { PlanePhysics } from '../src/vehicles/planePhysics';
import { Colliders, makeColliders } from '../src/world/colliders';
import { airportWalls } from '../src/world/island/airport';
import { settlementColliders } from '../src/world/island/settlements';
import {
  AIRPORT,
  AIRPORT_HOUSES,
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
  flat = { height: () => 0, surface: () => 'road' as const };

const fly = (p: PlanePhysics, seconds: number, input: Partial<CarInput>, look: () => void = () => {}) => {
  for (let t = 0; t < seconds; t += DT) {
    p.step({ ...idle, ...input }, DT);
    look();
  }
};
/** In the air over nothing but a flat field. */
const cruising = (y = 80, world = flat as ConstructorParameters<typeof PlanePhysics>[0]) => {
  const p = new PlanePhysics(world, WORLD);
  p.place(0, -800, 0);
  Object.assign(p, { y, flying: true, speed: 44 });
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

describe('a plane', () => {
  it('takes off from the runway with nothing but the gas', () => {
    const p = new PlanePhysics(ground, WORLD);
    p.place(TAKE_OFF.x, TAKE_OFF.z, TAKE_OFF.yaw);
    let left = 0;
    fly(p, 12, { gas: 1 }, () => {
      if (!p.flying) left = p.x;
    });
    expect(p.flying).toBe(true);
    // Not only at the very end of it
    expect(left).toBeLessThan(RUNWAY.x + RUNWAY.w / 2 - 150);
    expect(p.y).toBeGreaterThan(40);
  });
  it('gas is up, brake is down, and without both it flies straight on', () => {
    const level = cruising(),
      up = cruising(),
      down = cruising();
    fly(level, 4, {});
    fly(up, 4, { gas: 1 });
    fly(down, 4, { brake: 1 });
    expect(level.y).toBeCloseTo(80, 0);
    expect(up.y).toBeGreaterThan(110);
    expect(down.y).toBeLessThan(60);
    // Nose up is negative.
    expect(up.pitch).toBeLessThan(-0.1);
    expect(down.pitch).toBeGreaterThan(0.1);
  });
  it('turns to the side to which it leans', () => {
    const right = cruising();
    fly(right, 1, { steer: 1 });
    // North is -z, so right of a plane that looks to the south is west.
    expect(right.x).toBeLessThan(-2);
    expect(right.roll).toBeGreaterThan(0.5);
    fly(right, 3, {});
    expect(right.roll).toBeCloseTo(0, 1);
  });
  it('lands softly with the brake alone, and stands still', () => {
    const p = cruising(60);
    let touch = 0;
    fly(p, 25, { brake: 1 }, () => {
      touch = Math.max(touch, p.landed);
    });
    expect(p.flying).toBe(false);
    expect(touch).toBeGreaterThan(0);
    expect(touch).toBeLessThan(3);
    fly(p, 1, {});
    expect(p.parked || p.speed < 0).toBe(true);
  });
  it('flies over every mountain, however low one steers it', () => {
    for (const [x, yaw] of [
      [-735, 0],
      [-560, 0],
      [-40, 0],
      [620, 0],
      [930, 0],
    ]) {
      const p = new PlanePhysics(ground, WORLD);
      p.place(x, -2050, yaw);
      Object.assign(p, { flying: true, y: 30, speed: 44 });
      let last = p.y;
      fly(p, 50, {}, () => {
        expect(p.y - ground.height(p.x, p.z)).toBeGreaterThan(-0.01);
        expect(p.y - last).toBeLessThan(1);
        last = p.y;
      });
    }
  });
  it('does not land in the water', () => {
    const sea = { height: () => -3, surface: () => 'water' as const },
      p = cruising(20, sea);
    // Not for a moment
    fly(p, 12, { brake: 1 }, () => expect(p.flying).toBe(true));
    expect(p.y).toBeGreaterThan(-2);
  });
  it('is turned around at the end of the world', () => {
    const p = cruising();
    p.yaw = Math.PI / 2;
    fly(p, 120, { gas: 0.2 });
    expect(p.x).toBeLessThan(WORLD.east + 200);
    expect(p.x).toBeGreaterThan(WORLD.west - 200);
  });
  it('rolls once for each pull of the handbrake', () => {
    const p = cruising();
    let most = 0;
    fly(p, 3, { handbrake: true }, () => {
      most = Math.max(most, Math.abs(p.roll));
    });
    expect(most).toBeGreaterThan(6);
    expect(p.roll).toBeCloseTo(0, 1);
  });
  it('bounces off a house instead of breaking', () => {
    const p = cruising();
    expect(p.bounce(0, -1, 0.5)).toBeCloseTo(44, 0);
    expect(Math.cos(p.yaw)).toBeCloseTo(-1);
    expect(p.flying).toBe(true);
  });
});
