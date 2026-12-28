import * as THREE from 'three';
import { Batch } from '../../graphics/batch';
import { trim } from './materials';
import { RoadCar } from './roadCar';

/** A white pickup with stripes and flashing lights. */
export class PoliceCar extends RoadCar {
  private lights: THREE.MeshStandardMaterial[] = [];
  /** Seconds without getting anywhere. */
  stuck = 0;
  /** Metres to the player. */
  distance = 999;
  constructor() {
    super('pickup', 0xf4f6f8);
    const b = new Batch();
    for (const s of [-1, 1])
      b.box(0x2456b0, 0.02, 0.26, 1.88, s * 1.0, 0.72, 0).box(0xffd23e, 0.022, 0.06, 1.88, s * 1.0, 0.63, 0);
    b.box(0x17181c, 1.24, 0.06, 0.3, 0, 1.87, -0.05);
    this.mesh.body.add(b.mesh(trim)!);
    for (const [s, c] of [
      [-1, 0x2060ff],
      [1, 0xff2020],
    ]) {
      const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, roughness: 0.3 });
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.17, 0.26), m);
      box.position.set(s * 0.31, 2.0, -0.05);
      this.lights.push(m);
      this.mesh.body.add(box);
    }
  }
  flash(time: number) {
    this.lights.forEach((m, i) => {
      m.emissiveIntensity = Math.sin(time * 15 + i * Math.PI) > 0 ? 3.5 : 0.1;
    });
  }
}
