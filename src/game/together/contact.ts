import { type Contact, circlesOf, type MovingBody, outlineOf } from '../../world/motion';

/** The car of a player, as far as the others can bump into it. */
export interface Bumper extends MovingBody {
  mass: number;
}
/**
 * Traffic is two circles, so one circle is enough for a car that touches it. Here nobody else has more, and with one circle each a nose
 * would be two metres inside of the other car. So every car has a circle at both ends.
 */
export function bumperOf(
  spec: { length: number; width: number; mass: number },
  at: Parameters<typeof outlineOf>[1],
): Bumper {
  const body = outlineOf(spec, at),
    reach = spec.length / 2 - body.r;
  return { ...body, long: { x: Math.sin(at.yaw) * reach, z: Math.cos(at.yaw) * reach }, mass: spec.mass };
}
/** Cars bounce a little. */
const BOUNCE = 1.35;
/** One car on the bridge and one below it do not touch, in metres. */
const LEVEL = 2;

/** Closer than this, in metres, there is no direction from one to the other. */
const SAME = 1e-6;
/** Then each goes back to where it came from. If both stand, they go to opposite sides. */
function apart(mine: Bumper, other: Bumper, lower: boolean): { nx: number; nz: number } {
  const vx = other.vx - mine.vx,
    vz = other.vz - mine.vz,
    speed = Math.hypot(vx, vz);
  return speed > 0.1 ? { nx: vx / speed, nz: vz / speed } : { nx: lower ? 1 : -1, nz: 0 };
}

export interface PlayerContact extends Contact {
  /** How fast they hit each other; less than nothing when they part already. */
  speed: number;
  /** What the crash adds to the speed of each of them. */
  mine: { vx: number; vz: number };
  theirs: { vx: number; vz: number };
}

/**
 * Where the cars of two players touch: (nx, nz) points from the other one to the own car. Both computers calculate this for the same two
 * cars and come to the same end, and each of them moves only its own car. `lower`: the own number is the lower one. Two cars in exactly the
 * same place, for example on the same spot after a jump on the map, have to know who goes left and who goes right.
 */
export function playersTouch(mine: Bumper, other: Bumper, lower = true): PlayerContact | undefined {
  if (Math.abs(mine.y - other.y) > LEVEL) return undefined;
  let best: Contact | undefined;
  for (const a of circlesOf(mine))
    for (const b of circlesOf(other)) {
      const ox = a.x - b.x,
        oz = a.z - b.z,
        d = Math.hypot(ox, oz),
        depth = a.r + b.r - d;
      if (depth <= 0 || (best && depth <= best.depth)) continue;
      best = d > SAME ? { nx: ox / d, nz: oz / d, depth } : { ...apart(mine, other, lower), depth };
    }
  if (!best) return undefined;
  const { nx, nz } = best,
    speed = -((mine.vx - other.vx) * nx + (mine.vz - other.vz) * nz),
    force = (Math.max(0, speed) * BOUNCE) / (mine.mass + other.mass),
    push = (mass: number) => ({ vx: nx * force * mass, vz: nz * force * mass }),
    back = push(-mine.mass);
  return { ...best, speed, mine: push(other.mass), theirs: back };
}
