import * as THREE from 'three';
import type { CarMesh } from '../../vehicles/carMesh';
import { carParts } from '../../vehicles/carParts';

/** The same for all of them, so nobody throws it away. */
const SHAPE = new THREE.BoxGeometry(0.4, 0.16, 0.24);

/** A blue and a red light on the roof: this car is the police in a game of cops and robbers, whatever model it is. */
export class Beacon {
  private readonly lamps = [0x2060ff, 0xff2020].map(
    (color) => new THREE.MeshStandardMaterial({ color, emissive: color, roughness: 0.3 }),
  );
  private readonly group = new THREE.Group();

  constructor() {
    this.lamps.forEach((lamp, i) => {
      const mesh = new THREE.Mesh(SHAPE, lamp);
      mesh.position.x = i ? 0.21 : -0.21;
      this.group.add(mesh);
    });
  }
  /** On the roof of this car, or on none. */
  put(car: CarMesh | undefined) {
    if (!car) {
      this.group.removeFromParent();
      return;
    }
    if (this.group.parent === car.body) return;
    const { roof, eye } = carParts(car.spec).seat;
    this.group.position.set(0, roof + 0.16, eye[2]);
    car.body.add(this.group);
  }
  dispose() {
    this.put(undefined);
    for (const lamp of this.lamps) lamp.dispose();
  }
  flash(time: number) {
    this.lamps.forEach((lamp, i) => {
      lamp.emissiveIntensity = Math.sin(time * 15 + i * Math.PI) > 0 ? 3.5 : 0.1;
    });
  }
}
