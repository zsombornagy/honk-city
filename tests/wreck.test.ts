import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { carParts, drawCar } from '../src/vehicles/carParts';
import { CAR_SPECS } from '../src/vehicles/catalog';
import { Flight, type Surroundings } from '../src/vehicles/looseMotion';
import { crashAt } from '../src/vehicles/wreck';
import { type PieceId, wreckParts } from '../src/vehicles/wreckParts';

const PIECES: PieceId[] = [
  'bonnet',
  'boot',
  'doorLeft',
  'doorRight',
  'bumperFront',
  'bumperBack',
  'mirrorLeft',
  'mirrorRight',
];
const corners = (g?: THREE.BufferGeometry) => (g ? (g.index?.count ?? g.attributes.position.count) : 0);

describe.each(CAR_SPECS.map((s) => [s.id, s] as const))('%s as a wreck', (_, spec) => {
  const { rest, panes, pieces } = wreckParts(spec),
    all = [rest, ...Object.values(pieces)];

  it('has all its pieces, and none of them is empty', () => {
    expect(Object.keys(pieces).sort()).toEqual([...PIECES].sort());
    for (const id of PIECES) {
      const p = pieces[id]!;
      const size = [...p.skins, p.painted, p.detail, p.shiny].reduce((sum, g) => sum + corners(g), 0);
      expect(size, id).toBeGreaterThan(50);
    }
  });
  it('is the same car, only sawn: nothing is missing or there twice', () => {
    const car = drawCar(spec);
    const skins = all.flatMap((p) => p.skins).concat(panes.map((p) => p.shape));
    expect(skins.reduce((sum, g) => sum + corners(g), 0)).toBe(corners(car.shell) + corners(car.cabin));
    for (const k of ['painted', 'detail', 'shiny', 'plates', 'windows'] as const)
      expect(
        all.reduce((sum, p) => sum + corners(p[k]), 0),
        k,
      ).toBe(corners(car[k].geometry()));
  });
  it('has left things on the left and front things in front', () => {
    expect(pieces.doorLeft!.middle.x).toBeGreaterThan(0.5);
    expect(pieces.doorRight!.middle.x).toBeLessThan(-0.5);
    expect(pieces.bonnet!.middle.z).toBeGreaterThan(0.8);
    expect(pieces.boot!.middle.z).toBeLessThan(-1.2);
  });
});

describe('crashes', () => {
  const spec = CAR_SPECS[0];
  it('are felt on the side where they happen, wherever the car looks', () => {
    for (const yaw of [0, 1, 2.5, -2]) {
      const sin = Math.sin(yaw),
        cos = Math.cos(yaw);
      // The normal points from the wall to the car.
      const ahead = crashAt(spec, yaw, { nx: -sin, nz: -cos }, 10);
      expect(ahead.front).toBeCloseTo(1);
      expect(ahead.at.z).toBeGreaterThan(1);
      expect(ahead.push.z).toBeLessThan(-0.3);
      const left = crashAt(spec, yaw, { nx: -cos, nz: sin }, 10);
      expect(left.left).toBeCloseTo(1);
      expect(left.at.x).toBeGreaterThan(0.5);
      expect(left.push.x).toBeLessThan(-0.3);
    }
  });
});

describe('a piece that flies off', () => {
  const flat: Surroundings = { scene: new THREE.Group(), ground: () => 0, wall: () => undefined };
  const fly = (wheel: number) => {
    const object = new THREE.Group(),
      flight = new Flight(object, new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), 0.1, wheel);
    flight.speed.set(4, 5, 3);
    flight.spin.set(5, 3, -6);
    let knocks = 0;
    for (let t = 0; t < 14; t += 1 / 60) if (flight.update(1 / 60, flat) > 0) knocks++;
    return { flight, object, knocks };
  };
  it.each([
    ['door', 0],
    ['wheel', 0.34],
  ])('lands, lies flat and stays there (%s)', (_, wheel) => {
    const { flight, knocks } = fly(wheel);
    expect(knocks).toBeGreaterThan(0);
    expect(flight.resting).toBe(true);
    expect(flight.at.y).toBeCloseTo(0.18, 1);
    const up = new THREE.Vector3(1, 0, 0).applyQuaternion(flight.turn);
    expect(Math.abs(up.y)).toBeGreaterThan(0.99);
  });
  it('comes back exactly to its place on the car', () => {
    const { flight, object } = fly(0),
      car = new THREE.Matrix4().makeRotationY(0.7).setPosition(3, 0.1, -8);
    flight.comeBack(1, car);
    object.updateMatrix();
    object.matrix.elements.forEach((v, i) => {
      expect(v).toBeCloseTo(car.elements[i], 5);
    });
  });
});

describe.each(CAR_SPECS.map((s) => [s.id, s] as const))('%s from close by', (_, spec) => {
  const car = drawCar(spec);
  it('has somebody at the wheel who fits inside', () => {
    const { interior, shell, cabin } = carParts(spec);
    const outer = new THREE.Box3();
    for (const g of [shell, cabin]) if (g) outer.union(new THREE.Box3().setFromBufferAttribute(at(g)));
    const inner = new THREE.Box3().setFromBufferAttribute(at(interior));
    expect(outer.containsBox(inner), JSON.stringify({ inner, outer })).toBe(true);
  });
  it('has pictures on its lamps, each inside its own field', () => {
    for (const batch of [car.lamps, car.brakes]) {
      const uv = batch.geometry()!.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        expect(uv.getX(i)).toBeGreaterThan(0);
        expect(uv.getX(i)).toBeLessThan(1);
        expect(uv.getY(i)).toBeGreaterThan(0);
        expect(uv.getY(i)).toBeLessThan(1);
      }
    }
  });
});
const at = (g: THREE.BufferGeometry) => g.attributes.position as THREE.BufferAttribute;
