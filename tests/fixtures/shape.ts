import { gapBetween, wholeOf } from '../../src/world/motion';

interface Standing {
  x: number;
  y?: number;
  z: number;
  yaw: number;
}
type Car = Standing & { spec: { length: number; width: number } };
/** The whole car. The game itself uses one circle for most of them, and a test that did the same would not notice a nose in somebody's boot. */
const still = ({ spec, x, y = 0, z, yaw }: Car) => wholeOf(spec, { x, y, z, yaw, vx: 0, vz: 0 });
/** Metres that two cars are in each other, 0 when they are apart. */
export const inside = (a: Car, b: Car): number =>
  Math.hypot(a.x - b.x, a.z - b.z) > 14 || Math.abs((a.y ?? 0) - (b.y ?? 0)) > 3
    ? 0
    : Math.max(0, -gapBetween(still(a), still(b)));
