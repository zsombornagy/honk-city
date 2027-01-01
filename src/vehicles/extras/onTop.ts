import * as THREE from 'three';
import { Batch } from '../../graphics/batch';
import type { CarSpec } from '../catalog';
import { detail } from '../materials';
import type { Surface } from './surface';

/** What stands on a car: spoilers on the boot, and funny things on the roof. */

const BLACK = 0x1d1f24;
export function spoiler(
  kind: string,
  at: Surface,
  { length, width }: CarSpec,
  paint: THREE.Material,
): THREE.Object3D[] {
  let z = -length / 2 + 0.28;
  while (at(0, z) === undefined && z < 0) z += 0.05;
  const y = at(0, z) ?? 0.8,
    legs = new Batch(),
    [wide, high, deep, thick] = {
      lip: [0.84, 0.07, 0.26, 0.05],
      wing: [0.96, 0.42, 0.4, 0.05],
      barn: [1.25, 0.85, 0.85, 0.08],
    }[kind] ?? [0.8, 0.1, 0.3, 0.05];
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(width * wide, thick, deep).rotateX(kind === 'lip' ? 0.3 : 0.2),
    paint,
  );
  plate.position.set(0, y + high, z);
  for (const s of [-1, 1]) {
    legs.box(BLACK, 0.06, high, 0.16, s * width * 0.3, y, z);
    // Plates at both ends, as racing cars have them
    if (kind !== 'lip')
      legs.box(BLACK, 0.045, 0.26 * (kind === 'barn' ? 2 : 1), deep * 1.1, (s * width * wide) / 2, y + high - 0.1, z);
  }
  if (kind === 'barn')
    // It is a real barn door, with boards and a cross.
    for (const k of [-2, -1, 0, 1, 2])
      legs.box(0x8a6242, 0.05, 0.02, deep * 0.96, (k * width * wide) / 5.4, y + high + thick * 0.6, z);
  const steel = new THREE.Mesh(legs.geometry()!, detail);
  return [plate, steel];
}
/** Something silly on top. Returns what turns, if anything does. */
export function roofThing(kind: string, at: Surface): { things: THREE.Object3D[]; spins?: THREE.Object3D } {
  // The highest place near the middle
  let z = 0;
  for (let k = -1.2; k <= 0.8; k += 0.1) if ((at(0, k) ?? 0) > (at(0, z) ?? 0) + 0.01) z = k;
  const y = (at(0, z) ?? 1.2) - 0.01,
    b = new Batch();
  if (kind === 'hat') {
    b.cylinder(BLACK, 0.42, 0.42, 0.04, 0, y, z, 28).cylinder(BLACK, 0.29, 0.26, 0.46, 0, y + 0.03, z, 28);
    b.cylinder(0xd23a2c, 0.272, 0.268, 0.09, 0, y + 0.05, z, 28);
  } else if (kind === 'crown') {
    b.add(new THREE.CylinderGeometry(0.34, 0.29, 0.2, 24, 1, true), 0xffc23a, 0, y + 0.11, z);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.add(new THREE.ConeGeometry(0.085, 0.2, 6), 0xffc23a, Math.sin(a) * 0.325, y + 0.28, z + Math.cos(a) * 0.325);
      b.ball(i % 2 ? 0xe0352b : 0x3aa0ff, 0.045, Math.sin(a) * 0.325, y + 0.4, z + Math.cos(a) * 0.325, 8);
    }
  } else if (kind === 'pizza') {
    b.cylinder(0xe0a458, 0.56, 0.54, 0.07, 0, y, z, 32).cylinder(0xf6cf5a, 0.48, 0.48, 0.02, 0, y + 0.065, z, 32);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4,
        r = 0.1 + (i % 4) * 0.095;
      b.cylinder(0xc8392b, 0.07, 0.07, 0.02, Math.sin(a) * r, y + 0.08, z + Math.cos(a) * r, 12);
    }
  } else if (kind === 'fin') {
    const shape = new THREE.Shape([
      new THREE.Vector2(0.42, 0),
      new THREE.Vector2(0.1, 0.36),
      new THREE.Vector2(-0.3, 0.6),
      new THREE.Vector2(-0.22, 0.28),
      new THREE.Vector2(-0.34, 0),
    ]);
    b.add(
      new THREE.ExtrudeGeometry(shape, {
        depth: 0.06,
        bevelEnabled: true,
        bevelSize: 0.03,
        bevelThickness: 0.03,
        bevelSegments: 2,
      })
        .translate(0, 0, -0.03)
        .rotateY(-Math.PI / 2),
      0x5f6b78,
      0,
      y,
      z,
    );
  } else {
    b.cylinder(0xd23a2c, 0.3, 0.34, 0.12, 0, y, z, 24).cylinder(0x8d949b, 0.03, 0.03, 0.22, 0, y + 0.1, z, 8);
    const blades = new Batch();
    for (const s of [-1, 1]) blades.soft(s > 0 ? 0xffc23a : 0x3aa0ff, 0.44, 0.025, 0.12, s * 0.24, 0, 0, 0.01);
    const spins = new THREE.Mesh(blades.geometry()!, detail);
    spins.position.set(0, y + 0.33, z);
    return { things: [new THREE.Mesh(b.geometry()!, detail), spins], spins };
  }
  return { things: [new THREE.Mesh(b.geometry()!, detail)] };
}
