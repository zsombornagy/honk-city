import { clamp, damp } from '../../core/math';
import type { Contact, MovingBody } from '../motion';
import { slabAt } from '../walks';
import type { Walker } from './walker';

/** So much air is between somebody and a car, from the middle of the body, and so far is a way around one at most. In metres. */
const ELBOW = 0.55;
export const FAR_ROUND = 12;

/** Where somebody can stand and go: on the ground, not through a house, and around cars. */
export class Feet {
  /** Every car that somebody could walk into, from bumper to bumper. */
  solid: readonly MovingBody[] = [];

  /** `wall` pushes a circle out of a house. */
  constructor(
    readonly ground: { height(x: number, z: number, y?: number): number },
    readonly wall: (x: number, z: number, r: number, y: number) => Contact | undefined,
  ) {}
  floorAt(p: Walker) {
    return Math.max(this.ground.height(p.x, p.z, p.floor + 1), slabAt(p.x, p.z) ?? -Infinity);
  }
  /** Down from a kerb one comes softly. Up it goes at once, or the feet would be in it for a moment. */
  stand(p: Walker, y: number, dt: number) {
    p.floor = Math.max(y, damp(p.floor, y, 14, dt));
  }
  /** The car that is less than an arm's length from this place, and the way out of there. */
  carAt(x: number, z: number, floor: number): Contact | undefined {
    let nearest: Contact | undefined;
    for (const o of this.solid) {
      if (Math.abs(o.x - x) > 9 || Math.abs(o.z - z) > 9 || Math.abs(o.y - floor) > 2) continue;
      // From the nearest place on the line between its two ends
      const { x: lx, z: lz } = o.long ?? { x: 0, z: 0 },
        k = clamp(((x - o.x) * lx + (z - o.z) * lz) / (lx * lx + lz * lz || 1), -1, 1),
        dx = x - o.x - lx * k,
        dz = z - o.z - lz * k,
        d = Math.hypot(dx, dz) || 0.01,
        depth = o.r + ELBOW - d;
      if (depth > (nearest?.depth ?? 0)) nearest = { nx: dx / d, nz: dz / d, depth };
    }
    return nearest;
  }
  /** One step towards a place, and around a car that stands in the way: always on around it on the same side, or somebody would turn back at every corner. */
  stepTo(p: Walker, x: number, z: number, speed: number, dt: number) {
    const dx = x - p.x,
      dz = z - p.z,
      d = Math.hypot(dx, dz) || 1e-6,
      step = Math.min(d, speed * dt);
    let to = { x: dx / d, z: dz / d };
    const car = this.carAt(p.x + to.x * step, p.z + to.z * step, p.floor);
    p.free = car ? 0 : p.free + dt;
    if (p.free > 1) p.side = 0;
    if (car) {
      const { nx, nz } = car,
        along = to.x * -nz + to.z * nx;
      if (!p.side) p.side = along < 0 ? -1 : 1;
      if (to.x * nx + to.z * nz < 0) to = { x: -nz * p.side, z: nx * p.side };
    }
    p.x += to.x * step;
    p.z += to.z * step;
    if (car) {
      const wall = this.wall(p.x, p.z, 0.35, p.floor + 0.6);
      if (wall) {
        // No way through between the car and the house
        p.x += wall.nx * wall.depth;
        p.z += wall.nz * wall.depth;
        p.side = -p.side;
      }
      const deep = this.carAt(p.x, p.z, p.floor);
      if (deep) {
        p.x += deep.nx * deep.depth;
        p.z += deep.nz * deep.depth;
      }
    }
    return Math.atan2(to.x, to.z);
  }
}
