import { type Contact, circlesOf, type MovingBody } from '../../world/motion';

/** The car of a player, as far as the others can bump into it. */
export interface Bumper extends MovingBody {
  mass: number;
}
/** Cars bounce a little. */
const BOUNCE = 1.35;
/** One car on the bridge and one below it do not touch, in metres. */
const LEVEL = 2;

export interface PlayerContact extends Contact {
  /** How fast they hit each other; less than nothing when they part already. */
  speed: number;
  /** What the crash adds to the speed of each of them. */
  mine: { vx: number; vz: number };
  theirs: { vx: number; vz: number };
}

/**
 * Where the cars of two players touch: (nx, nz) points from the other one to the own car. Both computers calculate this for the same two
 * cars and come to the same end, and each of them moves only its own car.
 */
export function playersTouch(mine: Bumper, other: Bumper): PlayerContact | undefined {
  if (Math.abs(mine.y - other.y) > LEVEL) return undefined;
  let best: Contact | undefined;
  for (const a of circlesOf(mine))
    for (const b of circlesOf(other)) {
      const ox = a.x - b.x,
        oz = a.z - b.z,
        d = Math.hypot(ox, oz) || 0.01,
        depth = a.r + b.r - d;
      if (depth > 0 && (!best || depth > best.depth)) best = { nx: ox / d, nz: oz / d, depth };
    }
  if (!best) return undefined;
  const { nx, nz } = best,
    speed = -((mine.vx - other.vx) * nx + (mine.vz - other.vz) * nz),
    force = (Math.max(0, speed) * BOUNCE) / (mine.mass + other.mass),
    push = (mass: number) => ({ vx: nx * force * mass, vz: nz * force * mass }),
    back = push(-mine.mass);
  return { ...best, speed, mine: push(other.mass), theirs: back };
}
