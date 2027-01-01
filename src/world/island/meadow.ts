import * as THREE from 'three';
import { GrassField } from '../grassField';
import {
  atHonkCity,
  doorPaths,
  freshWater,
  GRID,
  HONK_CITY,
  inRegion,
  inYard,
  land,
  onTarmac,
  planCountry,
  SEA,
  SHELL,
  SNOW_LINE,
} from '../plan';
import { nearestOn } from '../plan/island/curve';
import { DRAWN } from './terrain';

/** Corners of the map of the ground around the camera, on each side. */
const CORNERS = 24;

/** Grass on the big island. It needs to know how high the ground is, so a small map of that travels along. */
export class Meadow {
  private readonly data = new Uint16Array(CORNERS * CORNERS * 2);
  private readonly texture = new THREE.DataTexture(this.data, CORNERS, CORNERS, THREE.RGFormat, THREE.HalfFloatType);
  private readonly middle = { value: new THREE.Vector2(1e6, 1e6) };
  private readonly field: GrassField;
  private readonly squares = planCountry().squares;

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
  /** Where the roof of a tunnel looks out of the meadow, the grass would stand on the road below. */
  private underRoof(x: number, z: number, y: number) {
    const over = land.roads.overAt(x, z, 4);
    return over?.over === 'tunnel' && y < over.y + SHELL.walls + SHELL.up + 1;
  }
  /** On the pavement of a town. A lawn between houses lies on top of it, and has grass. */
  private paved(x: number, z: number) {
    const on = this.squares.filter(({ x: sx, z: sz, w, round }) =>
      round ? Math.hypot(x - sx, z - sz) < w / 2 + 2 : Math.max(Math.abs(x - sx), Math.abs(z - sz)) < w / 2 + 2,
    );
    return (
      on.length > 0 &&
      !on.some((s) => s.kind === 'grass' && Math.max(Math.abs(x - s.x), Math.abs(z - s.z)) < s.w / 2 - 3)
    );
  }
  private survey(i0: number, j0: number) {
    const half = THREE.DataUtils.toHalfFloat,
      side = CORNERS * GRID,
      paths = doorPaths().filter(
        ({ from }) =>
          Math.abs(from.x / GRID - i0 - CORNERS / 2) * GRID < side &&
          Math.abs(from.z / GRID - j0 - CORNERS / 2) * GRID < side,
      ),
      // The corners of this map are further apart than a way is wide, so the grass is short a little beside it, too.
      trodden = (x: number, z: number) =>
        paths.some(({ from, to, wide }) => nearestOn(from.x, from.z, to.x, to.z, x, z).d < wide / 2 + 1.4);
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
          !this.underRoof(x, z, y) &&
          !this.paved(x, z) &&
          !trodden(x, z) &&
          !(HONK_CITY && onTarmac(x, z, 2)) &&
          !inYard(x, z) &&
          freshWater(x, z) === undefined;
        const at = (j * CORNERS + i) * 2;
        this.data[at] = half(grows ? 1 : 0);
        this.data[at + 1] = half(y + DRAWN - 0.02);
      }
    this.texture.needsUpdate = true;
  }
}
