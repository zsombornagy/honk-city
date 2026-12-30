import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { BEAM, Nature } from '../src/effects';
import { Birds, type Plumage } from '../src/effects/nature/birds';
import { Butterflies } from '../src/effects/nature/butterflies';
import type { Meadows } from '../src/effects/nature/places';
import type { Winged } from '../src/effects/nature/wings';
import { type Colliders, makeColliders } from '../src/world/colliders';
import { addIslandColliders } from '../src/world/island';
import { makeGround, makeLayout } from '../src/world/plan';

const layout = makeLayout(),
  ground = makeGround(layout),
  walls: Colliders = makeColliders(layout),
  DT = 1 / 60;
addIslandColliders(walls);

/** Everything with wings that can be seen at the moment. */
const seen = ({ mesh }: Winged, from = 0, to = mesh.count) => {
  const m = new THREE.Matrix4(),
    size = new THREE.Vector3();
  return Array.from({ length: to - from }, (_, i) => {
    mesh.getMatrixAt(from + i, m);
    return { p: new THREE.Vector3().setFromMatrixPosition(m), size: size.setFromMatrixScale(m).x };
  }).filter((b) => b.size > 0.01);
};
/** Somebody drives back and forth on the eastern side of Honk City. `look` is asked in every frame. */
const drive = (
  day: number | ((t: number) => number),
  seconds: number,
  look: (n: Nature, car: { x: number; y: number; z: number }) => void,
  x = 219,
) => {
  const nature = new Nature(ground, (x, z, r, y) => walls.hit(x, z, r, y)),
    car = { x, y: 0, z: -200, vx: 0, vz: 13 },
    eye = new THREE.Vector3();
  for (let t = 0; t < seconds; t += DT) {
    car.z += car.vz * DT;
    if (Math.abs(car.z) > 205) car.vz = -Math.sign(car.z) * 13;
    nature.update(DT, t, car, eye.set(car.x, 3, car.z - 8), typeof day === 'number' ? day : day(t), false);
    look(nature, car);
  }
  return nature;
};

describe('birds', () => {
  it('sit down on dry land, and all of them fly away before a car is there', () => {
    let starts = 0,
      before = 'none',
      nearest = Infinity;
    const watch = (n: Nature, car: { x: number; y: number; z: number }) => {
      const { state } = n.birds;
      if (state === 'sits' && before !== 'sits')
        for (const { p } of seen(n.birds.winged, 0, 13)) {
          expect(ground.surface(p.x, p.z)).not.toBe('water');
          expect(walls.hit(p.x, p.z, 0.3, p.y)).toBeUndefined();
          expect(Math.abs(p.y - ground.height(p.x, p.z))).toBeLessThan(0.3);
        }
      if (state === 'flies' && before === 'sits') starts++;
      before = state;
      if (state !== 'none')
        for (const { p } of seen(n.birds.winged, 0, 13))
          if (p.y < car.y + 1.6) nearest = Math.min(nearest, Math.hypot(p.x - car.x, p.z - car.z));
    };
    drive(1, 90, watch);
    // On wet sand, where half of the places are in the sea
    drive(1, 60, watch, 264);
    expect(starts).toBeGreaterThan(2);
    expect(nearest).toBeGreaterThan(2.5);
  });
  it('cross the sky high over the houses, and sleep at night', () => {
    const day = drive(1, 20, (n, car) => {
      for (const { p } of seen(n.birds.winged, 13)) {
        expect(p.y).toBeGreaterThan(12);
        expect(Math.hypot(p.x - car.x, p.z - car.z)).toBeLessThan(500);
      }
    });
    expect(seen(day.birds.winged, 13).length).toBe(27);
    expect(seen(drive(0.05, 5, () => {}).birds.winged)).toHaveLength(0);
  });
});

describe('birds and butterflies on a hill', () => {
  /** Half a metre up for each metre to the east, and a lake that begins at x = 40. */
  const height = (x: number) => x * 0.5,
    asked = { times: 0 },
    look = (x: number) => {
      asked.times++;
      return x > 40 ? undefined : height(x);
    },
    hill: Meadows = { grass: look, dry: look, height };
  const car = (z: number, y = height(20)) => ({ x: 20, y, z, vx: 0, vz: 12 });

  it('keeps butterflies over the grass, also frightened ones, and away from the water', () => {
    const b = new Butterflies(hill);
    let seenOnes = 0,
      frightened = 0;
    for (let t = 0; t < 60; t += DT) {
      b.update(DT, t, car(Math.sin(t * 0.4) * 30), 1);
      for (const { p } of seen(b.winged)) {
        seenOnes++;
        if (p.y - height(p.x) > 2.8) frightened++;
        expect(p.y - height(p.x)).toBeGreaterThan(0.05);
        expect(p.x).toBeLessThan(41);
      }
    }
    expect(seenOnes).toBeGreaterThan(1000);
    expect(frightened).toBeGreaterThan(10);
  });
  it('lets flocks keep their colour while somebody sees them', () => {
    const b = new Birds(hill),
      colors = () => Array.from(b.winged.mesh.instanceColor!.array.slice(13 * 3));
    const live = (from: number, to: number, kind: Plumage, awake = true) => {
      for (let t = from; t < to; t += DT) b.update(DT, t, { ...car(0), vz: 0 }, awake, kind);
    };
    live(0, 3, 'gull');
    const before = colors();
    live(3, 8, 'pigeon');
    expect(colors()).toEqual(before);
    // They sleep somewhere else.
    live(8, 11, 'pigeon', false);
    live(11, 13, 'pigeon');
    expect(colors()).not.toEqual(before);
  });
  it('lets nobody pop up or vanish from one picture to the next', () => {
    const birds = new Birds(hill),
      butterflies = new Butterflies(hill);
    let before = 0,
      most = 0;
    for (let t = 0; t < 30; t += DT) {
      const day = t > 8 && t < 14 ? 0 : 1;
      birds.update(DT, t, { ...car(0), vz: 0 }, day > 0.4, 'crow');
      butterflies.update(DT, t, { ...car(0), vz: 0 }, day);
      const size = [...seen(birds.winged), ...seen(butterflies.winged)].reduce((a, b) => a + b.size, 0);
      expect(Math.abs(size - before)).toBeLessThan(3);
      before = size;
      most = Math.max(most, size);
      if (t > 11 && t < 13) expect(size).toBe(0);
    }
    expect(most).toBeGreaterThan(50);
  });
  it('does not look for places all the time when there are none', () => {
    const b = new Birds(hill);
    asked.times = 0;
    for (let t = 0; t < 10; t += DT) b.update(DT, t, car(t * 12, 200), true, 'crow');
    expect(b.state).toBe('none');
    expect(asked.times).toBeLessThan(40);
  });
});

describe('butterflies', () => {
  it('live over the meadow by day, never over the water', () => {
    let most = 0;
    drive(1, 30, (n) => {
      most = Math.max(most, n.butterflies.count);
      for (const { p } of seen(n.butterflies.winged)) expect(p.y - ground.height(p.x, p.z)).toBeGreaterThan(0);
    });
    expect(most).toBeGreaterThan(12);
    // They are awake for ten seconds, and then it gets dark.
    const evening = drive(
      (t) => (t < 10 ? 1 : 0.1),
      12,
      () => {},
    );
    expect(evening.butterflies.count).toBe(0);
    expect(seen(evening.butterflies.winged)).toHaveLength(0);
  });
});

describe('nature', () => {
  it('leaves the luck of the game alone', () => {
    // Police, jobs and people draw from Math.random: whoever takes numbers from it changes what they do.
    const luck = vi.spyOn(Math, 'random');
    drive(1, 5, () => {});
    // Three.js itself gives every object a name with it, but only when it is made.
    const made = luck.mock.calls.length;
    luck.mockClear();
    drive(1, 25, () => {});
    expect(luck.mock.calls.length).toBeLessThanOrEqual(made);
    luck.mockRestore();
  });
});

describe('the beam over a ring', () => {
  it('begins high over the road and ends high over the houses', () => {
    const roofs = layout.buildings.map((b) => b.h).sort((a, b) => a - b);
    expect(BEAM.from).toBeGreaterThan(12);
    expect(BEAM.to).toBeGreaterThan(roofs[Math.floor(roofs.length * 0.9)]);
  });
});
