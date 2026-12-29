import * as THREE from 'three';
import { GrassField } from '../grassField';
import { atHonkCity, freshWater, GRID, inRegion, land, SEA, SNOW_LINE } from '../plan';
import { DRAWN } from './terrain';

/** Corners of the map of the ground around the camera, on each side. */
const CORNERS = 24;

/** Grass on the big island. It needs to know how high the ground is, so a small map of that travels along. */
export class Meadow {
  private readonly data = new Uint16Array(CORNERS * CORNERS * 2);
  private readonly texture = new THREE.DataTexture(this.data, CORNERS, CORNERS, THREE.RGFormat, THREE.HalfFloatType);
  private readonly middle = { value: new THREE.Vector2(1e6, 1e6) };
  private readonly field: GrassField;

  constructor() {
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
    this.field = new GrassField(this.texture, { span: CORNERS * GRID, middle: this.middle, wild: true });
  }
  get mesh() {
    return this.field.mesh;
  }
  update(camera: THREE.Vector3, time: number) {
    const i = Math.round(camera.x / GRID),
      j = Math.round(camera.z / GRID),
      // The middle of the first pixel is a corner of the ground.
      x = (i - 0.5) * GRID,
      z = (j - 0.5) * GRID,
      { value } = this.middle;
    if (value.x !== x || value.y !== z) {
      value.set(x, z);
      this.survey(i - CORNERS / 2, j - CORNERS / 2);
    }
    this.field.update(time, camera, camera.y - land.drawn(camera.x, camera.z));
  }
  private survey(i0: number, j0: number) {
    const half = THREE.DataUtils.toHalfFloat;
    for (let j = 0; j < CORNERS; j++)
      for (let i = 0; i < CORNERS; i++) {
        const y = land.corner(i0 + i, j0 + j),
          x = (i0 + i) * GRID,
          z = (j0 + j) * GRID,
          steep = Math.hypot(land.corner(i0 + i + 1, j0 + j) - y, land.corner(i0 + i, j0 + j + 1) - y) / GRID;
        const grows =
          !atHonkCity(x, z) &&
          y > SEA + 3 &&
          y < SNOW_LINE - 25 &&
          steep < 0.6 &&
          inRegion('desert', x, z) < 0.4 &&
          !land.roads.near(x, z, 2.2) &&
          freshWater(x, z) === undefined;
        const at = (j * CORNERS + i) * 2;
        this.data[at] = half(grows ? 1 : 0);
        this.data[at + 1] = half(y + DRAWN - 0.02);
      }
    this.texture.needsUpdate = true;
  }
}
