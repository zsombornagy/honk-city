import * as THREE from 'three';
import { Batch } from '../../graphics/batch';
import { CAR_CATALOG } from '../../vehicles/catalog';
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
    const b = new Batch(),
      [doorBack] = CAR_CATALOG.pickup.panels.door;
    // In two parts, so that the front one opens with the door.
    const stripe = (into: Batch, s: number, from: number, to: number) =>
      into
        .box(0x2456b0, 0.02, 0.26, to - from, s * 1.0, 0.72, (from + to) / 2)
        .box(0xffd23e, 0.022, 0.06, to - from, s * 1.0, 0.63, (from + to) / 2);
    for (const [s, door] of [
      [-1, 'doorRight'],
      [1, 'doorLeft'],
    ] as const) {
      stripe(b, s, -0.94, doorBack);
      this.mesh.decorate(stripe(new Batch(), s, doorBack, 0.94).geometry()!, trim, door);
    }
    b.box(0x17181c, 1.24, 0.06, 0.3, 0, 1.87, -0.05);
    this.mesh.decorate(b.geometry()!, trim);
    for (const [s, c] of [
      [-1, 0x2060ff],
      [1, 0xff2020],
    ]) {
      const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, roughness: 0.3 });
      this.lights.push(m);
      this.mesh.decorate(new THREE.BoxGeometry(0.52, 0.17, 0.26).translate(s * 0.31, 2, -0.05), m);
    }
  }
  flash(time: number) {
    this.lights.forEach((m, i) => {
      m.emissiveIntensity = Math.sin(time * 15 + i * Math.PI) > 0 ? 3.5 : 0.1;
    });
  }
}
