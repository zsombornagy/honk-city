import { gapBetween, type MovingBody } from '../../src/world/motion';

interface Standing {
  x: number;
  y?: number;
  z: number;
  yaw: number;
}
/**
 * A whole car from bumper to bumper, as somebody who looks at it sees it. The game itself uses one circle for cars that are not long, and a test that did the
 * same would not notice a nose in somebody's boot.
 */
const whole = ({ length, width }: { length: number; width: number }, { x, y = 0, z, yaw }: Standing): MovingBody => {
  const r = width / 2,
    reach = length / 2 - r;
  return { x, y, z, vx: 0, vz: 0, r, long: { x: Math.sin(yaw) * reach, z: Math.cos(yaw) * reach } };
};
type Car = Standing & { spec: { length: number; width: number } };
/** Metres that two cars are in each other, 0 when they are apart. */
export const inside = (a: Car, b: Car): number =>
  Math.hypot(a.x - b.x, a.z - b.z) > 14 || Math.abs((a.y ?? 0) - (b.y ?? 0)) > 3
    ? 0
    : Math.max(0, -gapBetween(whole(a.spec, a), whole(b.spec, b)));
