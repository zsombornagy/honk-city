import { clamp } from '../core/math';
import { FIELD, GOAL, type Point } from '../world/plan';
import { BALL_RADIUS, type BallState } from './ball';

/** What a player of the computer does with the ball: where it wants to be now, and how fast it drives there. */
export interface Move {
  to: Point;
  speed: number;
  /** Now: the ball is in the air and near. */
  jump?: boolean;
}
/** Metres behind the ball from where it takes its run. */
const RUN_UP = 7.5,
  /** Full speed of these drivers, in m/s. A person who plays well is faster. */
  FULL = 19,
  EASY = 13,
  SLOW = 7.5;
const side = (team: 0 | 1) => (team ? -1 : 1);
/** Not into a wall: there it only stands and pushes. */
const onTurf = ({ x, z }: Point): Point => ({
  x: clamp(x, FIELD.x - FIELD.length + 2.4, FIELD.x + FIELD.length - 2.4),
  z: clamp(z, FIELD.z - FIELD.width + 2.4, FIELD.z + FIELD.width - 2.4),
});

/** How high a ball has to be for a jump, over the turf, and how high a car gets to it. */
const HIGH = [2.1, 4.6] as const;
/** A ball in the air that one only reaches with a jump, and that is there when the car is up. */
export function shouldJump(me: Point & { vx?: number; vz?: number }, ball: BallState): boolean {
  const soon = 0.35,
    x = ball.x + (ball.vx - (me.vx ?? 0)) * soon - me.x,
    z = ball.z + (ball.vz - (me.vz ?? 0)) * soon - me.z,
    y = ball.y + ball.vy * soon - 11 * soon * soon - FIELD.y;
  return Math.hypot(x, z) < 2.6 && y > HIGH[0] && y < HIGH[1];
}
/**
 * One of the team goes to the ball, whoever is nearer, and the others stay between it and their own goal. Whoever goes to the ball gets behind it first and
 * then drives right through it towards the other goal. `mates` are all others of the team, people as well.
 */
export function ballMove(me: Point, ball: BallState, team: 0 | 1, mates: readonly Point[]): Move {
  // Where the ball is about to be: whoever drives to where it is comes too late.
  const far = Math.hypot(ball.x - me.x, ball.z - me.z),
    soon = Math.min(1.1, far / 22),
    at = onTurf({ x: ball.x + ball.vx * soon, z: ball.z + ball.vz * soon }),
    way = side(team),
    nearer = mates.some((m) => Math.hypot(ball.x - m.x, ball.z - m.z) < far - 2);
  if (nearer) {
    const own = FIELD.x - way * FIELD.length;
    return { to: onTurf({ x: (at.x + own) / 2, z: FIELD.z + (at.z - FIELD.z) * 0.45 }), speed: EASY };
  }
  const goal = { x: FIELD.x + way * (FIELD.length + GOAL.deep / 2), z: FIELD.z },
    gx = goal.x - at.x,
    gz = goal.z - at.z,
    g = Math.hypot(gx, gz) || 1,
    [nx, nz] = [gx / g, gz / g],
    // How far behind the ball, and how far beside the line from the ball to the goal
    behind = (at.x - me.x) * nx + (at.z - me.z) * nz,
    beside = (at.x - me.x) * nz - (at.z - me.z) * nx;
  if (behind > 1.5 && Math.abs(beside) < 1.3 + behind * 0.2)
    return { to: { x: at.x + nx * 5, z: at.z + nz * 5 }, speed: FULL };
  // Behind it, but not in line: onto the line bit by bit on the way, as on a curve. Straight to one place a car with its large turning circle would go round it for ever.
  if (behind > 3) return { to: onTurf({ x: at.x - nx * behind * 0.5, z: at.z - nz * behind * 0.5 }), speed: EASY };
  // On the wrong side: around the ball and not through it, or that would be a goal for the others. Slowly, because that is a tight bend.
  const around = behind > -BALL_RADIUS - 9 && Math.abs(beside) < BALL_RADIUS + 3 ? (beside >= 0 ? -1 : 1) * 7 : 0;
  return {
    to: onTurf({ x: at.x - nx * RUN_UP + nz * around, z: at.z - nz * RUN_UP - nx * around }),
    speed: far > 18 ? FULL : SLOW,
  };
}
