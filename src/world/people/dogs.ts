import * as THREE from 'three';
import { damp, makeRng, wrapAngle } from '../../core/math';
import { Dog } from '../../graphics/people/dog';
import type { Feet } from './feet';
import type { Walker } from './walker';

/** One of so many has a dog. It wants to be so far beside them and in front of them, in metres. */
const DOGS = 9,
  LEASH = { side: 0.62, ahead: 0.35 };

/** Dogs, and the leashes from every hand to every collar. */
export class Dogs {
  private readonly owners: Walker[];
  /** Two points for each. */
  private readonly leashes: THREE.LineSegments;

  constructor(
    people: readonly Walker[],
    group: THREE.Group,
    material: THREE.Material,
    private readonly feet: Feet,
  ) {
    const kennel = makeRng(77);
    // Whoever has company has enough to look after. And nobody takes a dog into a bus or a car: it would be left alone in the street.
    this.owners = people.filter(
      (p, i) => i % DOGS === 3 && !p.friend && !p.seat && p.busStop === undefined && p.round?.hidden === undefined,
    );
    for (const p of this.owners) {
      p.dog = new Dog(kennel, material);
      p.dog.group.position.set(p.x, p.floor, p.z);
      group.add(p.dog.group);
    }
    this.leashes = new THREE.LineSegments(
      new THREE.BufferGeometry().setAttribute(
        'position',
        new THREE.BufferAttribute(new Float32Array(this.owners.length * 6), 3),
      ),
      new THREE.LineBasicMaterial({ color: 0x3a2a22 }),
    );
    this.leashes.frustumCulled = false;
    group.add(this.leashes);
  }
  /** The dog runs to its place beside its owner, and around a car as everybody does. It is only there where one sees its legs. */
  walk(p: Walker, dog: Dog, dt: number, time: number) {
    const { group } = dog,
      at = group.position,
      yaw = p.mesh.rotation.y,
      // Somebody who rolls over the ground has let go.
      holds = p.state === 'walk' || p.state === 'stare' || p.state === 'cheer';
    group.visible = !!p.body;
    if (!p.body) {
      at.set(p.x + Math.cos(yaw) * LEASH.side, p.floor, p.z - Math.sin(yaw) * LEASH.side);
      return;
    }
    const to = {
        x: p.x + Math.cos(yaw) * LEASH.side + Math.sin(yaw) * LEASH.ahead,
        z: p.z - Math.sin(yaw) * LEASH.side + Math.cos(yaw) * LEASH.ahead,
      },
      dx = to.x - at.x,
      dz = to.z - at.z,
      d = Math.hypot(dx, dz),
      was = { x: at.x, z: at.z };
    if (holds && d > 0.06) {
      const step = Math.min(d, Math.min(4.5, 0.4 + d * 4) * dt);
      at.x += (dx / d) * step;
      at.z += (dz / d) * step;
    }
    // Not through a car, and not through its owner
    const car = this.feet.carAt(at.x, at.z, p.floor);
    if (car) {
      at.x += car.nx * car.depth;
      at.z += car.nz * car.depth;
    }
    const ox = at.x - p.x,
      oz = at.z - p.z,
      away = Math.hypot(ox, oz) || 0.01,
      right = Math.max(away, 0.4);
    at.x = p.x + (ox / away) * right;
    at.z = p.z + (oz / away) * right;
    at.y = damp(at.y, p.floor, 14, dt);
    const gone = Math.hypot(at.x - was.x, at.z - was.z),
      goes = gone > 0.25 * dt;
    // It looks where it runs, and at its owner when there is nothing to do.
    const look = goes ? Math.atan2(at.x - was.x, at.z - was.z) : Math.atan2(p.x - at.x, p.z - at.z) + 0.6;
    group.rotation.y += wrapAngle(look - group.rotation.y) * Math.min(1, dt * (goes ? 9 : 2));
    dog.move(goes ? gone : 0, dt, time + p.phase, !goes || p.state === 'cheer');
  }
  /** From every hand to every collar. */
  leash() {
    const line = this.leashes.geometry.attributes.position as THREE.BufferAttribute;
    let n = 0;
    for (const p of this.owners) {
      if (!p.dog) continue;
      if (p.body && p.state === 'walk') {
        const hand = p.body.hand(UP);
        line.setXYZ(n, hand.x, hand.y, hand.z);
        const neck = p.dog.collar(UP);
        line.setXYZ(n + 1, neck.x, neck.y, neck.z);
      } else for (const k of [n, n + 1]) line.setXYZ(k, 0, -99, 0);
      n += 2;
    }
    line.needsUpdate = true;
  }
}
const UP = new THREE.Vector3();
