import { clamp } from '../core/math';
import { FIELD, GOAL } from '../world/plan';

/** The ball of the stadium. Nothing here knows how it looks, or on which computer it rolls. */
export const BALL_RADIUS = 1.3;
const GRAVITY = 22,
  /** What is left of its speed after the ground, and after a wall. */
  BOUNCE = 0.62,
  WALL_BOUNCE = 0.74,
  /** Share of the speed that it loses in a second, in the air and on the turf. */
  AIR = 0.06,
  TURF = 0.32,
  /** Nobody can follow a faster one. */
  FASTEST = 46,
  /** And nobody reaches one that goes up faster: from the turf that is two metres high. */
  RISES = 9.5;
/** A car throws the ball back a little harder than it comes, and a little upwards. */
const KICK = 1.45,
  LIFT = 0.12,
  /** So much of a push from below it takes along. */
  UP = 0.62,
  /** Height of the middle of a car: below it the ball is pushed down, above it up. */
  CAR_MIDDLE = 0.75;

export interface BallState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}
/** A car that can touch it: a line with a radius around it. */
export interface Kicker {
  x: number;
  y: number;
  z: number;
  vx: number;
  /** While it jumps. */
  vy?: number;
  vz: number;
  r: number;
  long?: { x: number; z: number };
  /** A small car is 1. */
  mass?: number;
}
export const ballAtRest = (): BallState => ({
  x: FIELD.x,
  y: FIELD.y + BALL_RADIUS,
  z: FIELD.z,
  vx: 0,
  vy: 0,
  vz: 0,
});

/** The ball on the field. The walls go up for ever for it: it can fly over the heads of everybody, but never out. */
export class Ball {
  readonly state = ballAtRest();
  /** Who has touched it last, by their place in the list of kickers. */
  last?: number;
  /** How hard it was hit in the last step, in m/s, for the ear. */
  knocked = 0;

  reset() {
    Object.assign(this.state, ballAtRest());
    this.last = undefined;
    this.knocked = 0;
  }
  /**
   * One step. Returns the team that has a goal: 0 when the ball is in the eastern goal, 1 when it is in the western one. `pushed` hears which car
   * has touched it and how hard.
   */
  step(
    dt: number,
    cars: readonly (Kicker | undefined)[],
    pushed: (car: number, speed: number) => void = () => {},
  ): 0 | 1 | undefined {
    const b = this.state;
    this.knocked = 0;
    for (const [i, car] of cars.entries()) if (car) this.meet(car, i, pushed);
    b.vy -= GRAVITY * dt;
    const onTurf = b.y < FIELD.y + BALL_RADIUS + 0.05,
      slower = Math.exp(-(onTurf ? TURF : AIR) * dt);
    b.vx *= slower;
    b.vz *= slower;
    const speed = Math.hypot(b.vx, b.vy, b.vz);
    if (speed > FASTEST) for (const k of ['vx', 'vy', 'vz'] as const) b[k] *= FASTEST / speed;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    this.ground();
    return this.walls();
  }
  private knock(speed: number) {
    this.knocked = Math.max(this.knocked, Math.abs(speed));
  }
  private ground() {
    const b = this.state,
      floor = FIELD.y + BALL_RADIUS;
    if (b.y >= floor) return;
    b.y = floor;
    if (b.vy < -2.2) {
      this.knock(b.vy);
      b.vy *= -BOUNCE;
    } else b.vy = Math.max(0, b.vy);
  }
  private walls(): 0 | 1 | undefined {
    const b = this.state,
      side = Math.sign(b.x - FIELD.x) || 1,
      out = Math.abs(b.x - FIELD.x),
      off = b.z - FIELD.z,
      wall = FIELD.length - BALL_RADIUS,
      // Through the hole it has to fit as a whole.
      fits = Math.abs(off) < GOAL.half - BALL_RADIUS * 0.6 && b.y < FIELD.y + GOAL.high - BALL_RADIUS * 0.5,
      inside = out > FIELD.length;
    if (out > wall && !fits && !inside) {
      b.x = FIELD.x + side * wall;
      if (b.vx * side > 0) {
        this.knock(b.vx);
        b.vx *= -WALL_BOUNCE;
      }
    }
    const wide = (inside ? GOAL.half : FIELD.width) - BALL_RADIUS;
    if (Math.abs(off) > wide) {
      b.z = FIELD.z + Math.sign(off) * wide;
      if (b.vz * off > 0) {
        this.knock(b.vz);
        b.vz *= -WALL_BOUNCE;
      }
    }
    // The net at the back of the goal: it catches the ball, and does not throw it back onto the field.
    const back = FIELD.length + GOAL.deep - BALL_RADIUS;
    if (out > back) {
      b.x = FIELD.x + side * back;
      if (b.vx * side > 0) {
        b.vx *= -0.06;
        b.vz *= 0.3;
      }
    }
    // Behind the line with all of it
    if (out > FIELD.length + BALL_RADIUS * 0.9) return side > 0 ? 0 : 1;
    return undefined;
  }
  /** Where the nearest point of a car touches the ball, and what that does to it. */
  private meet(car: Kicker, number: number, pushed: (car: number, speed: number) => void) {
    const b = this.state,
      { x: lx, z: lz } = car.long ?? { x: 0, z: 0 },
      t = clamp(((b.x - car.x) * lx + (b.z - car.z) * lz) / (lx * lx + lz * lz || 1), -1, 1),
      dx = b.x - car.x - lx * t,
      dy = b.y - car.y - CAR_MIDDLE,
      dz = b.z - car.z - lz * t,
      // A car is flat: seen from above it is as wide as its radius, and it is not as high.
      far = Math.hypot(dx, dy, dz),
      reach = BALL_RADIUS + car.r * 0.85;
    if (far >= reach || far < 1e-6) return;
    const [nx, ny, nz] = [dx / far, dy / far, dz / far],
      into = (car.vx - b.vx) * nx + ((car.vy ?? 0) - b.vy) * ny + (car.vz - b.vz) * nz;
    // Out of the car first, or it would be hit again in the next step. Never into the ground.
    b.x += nx * (reach - far);
    b.y = Math.max(FIELD.y + BALL_RADIUS, b.y + ny * (reach - far));
    b.z += nz * (reach - far);
    if (into <= 0) return;
    // A heavy car pushes it harder, but not so much that only heavy ones were any good.
    const push = into * KICK * clamp(((car.mass ?? 1.2) / 1.2) ** 0.22, 0.88, 1.3);
    b.vx += nx * push;
    b.vz += nz * push;
    // Whoever jumps higher than the ball hits it down. And on the ground it may not go up too much, or it would fly over everybody.
    b.vy += (ny > 0 ? ny * UP : ny) * push + (into > 5 && ny > -0.2 ? into * LIFT : 0);
    b.vy = Math.min(b.vy, RISES);
    this.last = number;
    this.knock(into);
    pushed(number, into);
  }
}

/** The team of a player: every other one, in the order of their numbers. Team 0 begins in the west and shoots to the east. */
export const teamOf = (players: readonly number[], id: number): 0 | 1 | undefined => {
  const at = players.indexOf(id);
  return at < 0 ? undefined : at % 2 ? 1 : 0;
};
export const TEAMS = [
  { name: 'Red', icon: '🔴' },
  { name: 'Blue', icon: '🔵' },
] as const;
/** Goals that win the game. The first is what most will want. */
export const GOALS_TO_WIN = [5, 3, 10] as const;
