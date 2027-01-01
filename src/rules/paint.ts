import { clamp } from '../core/math';

/** The paint gun of the planes: how blobs fly, and whom they hit. Nothing here knows how any of it looks. */

/** Metres a second, on top of the speed of the plane. */
const SPEED = 190,
  /** Seconds after which a blob has come apart in the air. */
  LIFE = 1.5,
  /** It falls a little on its way, in m/s². */
  FALL = 7;
/** Seconds between two blobs while the button is held. */
export const FIRE_EVERY = 0.13;
/**
 * Somebody who aims nearly right hits: within this angle a blob goes to where the other one is about to be. With a steering wheel nobody
 * aims to a tenth of a degree, and the fun is in the chase.
 */
const HELP_ANGLE = 0.13,
  HELP_REACH = 340;
/** Seconds after a hit in which another one brings no point, or one unlucky player would be everybody's ten points. */
export const PROTECTED = 2;
/** Hits that win the game: the first is what most will want. */
export const GOALS_OF_PAINT = [10, 5, 20] as const;
/** What another computer has asked for, if that is one of the choices. */
export const goalOf = ([goal]: readonly number[]): number =>
  (GOALS_OF_PAINT as readonly number[]).includes(goal) ? goal : GOALS_OF_PAINT[0];

interface Spot3 {
  x: number;
  y: number;
  z: number;
}
/** Something that can be painted: a ball around its middle. */
export interface Target extends Spot3 {
  r: number;
  /** How it moves, for whoever aims at it. */
  vx?: number;
  vy?: number;
  vz?: number;
  /** Nobody is helped to aim at it: there are a hundred cars down there, and only a few players. */
  plain?: boolean;
}
export interface Blob3 extends Spot3 {
  vx: number;
  vy: number;
  vz: number;
  /** Seconds since it was shot. */
  age: number;
  color: number;
  /** Shot by this player. Those of others are only to be seen: whom they hit is decided on their computer. */
  own: boolean;
}

const length = (x: number, y: number, z: number) => Math.hypot(x, y, z);

/** How far on its way from `a` to `b` something comes into the ball, 0 to 1. Undefined if it flies past. */
export function meets(a: Spot3, b: Spot3, { x, y, z, r }: Target): number | undefined {
  const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z],
    [fx, fy, fz] = [a.x - x, a.y - y, a.z - z],
    far = dx * dx + dy * dy + dz * dz,
    along = fx * dx + fy * dy + fz * dz,
    off = fx * fx + fy * fy + fz * fz - r * r;
  // It begins inside.
  if (off <= 0) return 0;
  const inside = along * along - far * off;
  if (!far || inside < 0) return undefined;
  const at = (-along - Math.sqrt(inside)) / far;
  return at >= 0 && at <= 1 ? at : undefined;
}

/** Where somebody is when the blob arrives, seen from here. The blob has the speed of the own plane as well, and it falls. */
function whereItMeets(from: Spot3, own: Spot3, t: Target): Spot3 {
  let to = { x: t.x - from.x, y: t.y - from.y, z: t.z - from.z };
  // How long it flies depends on where they meet, and that on how long it flies. Three rounds are good enough.
  for (let i = 0; i < 3; i++) {
    const time = length(to.x, to.y, to.z) / SPEED;
    to = {
      x: t.x + ((t.vx ?? 0) - own.x) * time - from.x,
      y: t.y + ((t.vy ?? 0) - own.y) * time + (FALL * time * time) / 2 - from.y,
      z: t.z + ((t.vz ?? 0) - own.z) * time - from.z,
    };
  }
  return to;
}
/**
 * The direction for a blob from here: straight ahead, or to where somebody is about to be who is nearly in front. Whoever aims looks at the other plane and
 * not at the empty sky before it, so both count as well aimed.
 */
export function aimAt(from: Spot3, ahead: Spot3, own: Spot3, targets: readonly Target[]): Spot3 {
  const off = ({ x, y, z }: Spot3) =>
    Math.acos(clamp((x * ahead.x + y * ahead.y + z * ahead.z) / length(x, y, z), -1, 1));
  let best = ahead,
    least = HELP_ANGLE;
  for (const t of targets) {
    const seen = { x: t.x - from.x, y: t.y - from.y, z: t.z - from.z },
      far = length(seen.x, seen.y, seen.z);
    if (t.plain || far > HELP_REACH || far < 1) continue;
    const to = whereItMeets(from, own, t),
      angle = Math.min(off(seen), off(to)),
      long = length(to.x, to.y, to.z);
    if (angle >= least) continue;
    least = angle;
    best = { x: to.x / long, y: to.y / long, z: to.z / long };
  }
  return best;
}

/** All blobs that are in the air. */
export class Blobs {
  readonly all: Blob3[] = [];
  constructor(private readonly most = 120) {}

  /** `own` is how the plane moves. */
  shoot(from: Spot3, way: Spot3, own: Spot3, color: number): Blob3 {
    return this.add({
      ...from,
      vx: way.x * SPEED + own.x,
      vy: way.y * SPEED + own.y,
      vz: way.z * SPEED + own.z,
      age: 0,
      color,
      own: true,
    });
  }
  add(blob: Blob3): Blob3 {
    if (this.all.length >= this.most) this.all.shift();
    this.all.push(blob);
    return blob;
  }
  /**
   * Moves them on. `hit` gets every blob that meets something, with the number of the target, or nothing for the ground: `solid` says whether something is there.
   */
  update(
    dt: number,
    targets: readonly Target[],
    solid: (at: Spot3) => boolean,
    hit: (blob: Blob3, at: Spot3, target?: number) => void,
  ) {
    for (let i = this.all.length - 1; i >= 0; i--) {
      const b = this.all[i],
        to = { x: b.x + b.vx * dt, y: b.y + b.vy * dt - (FALL * dt * dt) / 2, z: b.z + b.vz * dt };
      let first = 2,
        which: number | undefined;
      // It is fast: in one picture it flies three metres, and must not jump over anybody.
      for (const [k, t] of targets.entries()) {
        const at = meets(b, to, t);
        if (at !== undefined && at < first) {
          first = at;
          which = k;
        }
      }
      const gone = which !== undefined || solid(to);
      if (gone) {
        const part = which === undefined ? 1 : first,
          at = { x: b.x + (to.x - b.x) * part, y: b.y + (to.y - b.y) * part, z: b.z + (to.z - b.z) * part };
        this.all.splice(i, 1);
        hit(b, at, which);
        continue;
      }
      Object.assign(b, to);
      b.vy -= FALL * dt;
      b.age += dt;
      if (b.age > LIFE) this.all.splice(i, 1);
    }
  }
}

/** Who was hit when: for two seconds more paint sticks, but it brings no point. */
export class Protection {
  private readonly last = new Map<number, number>();
  /** True if this hit counts. */
  hit(who: number, now: number): boolean {
    const before = this.last.get(who);
    if (before !== undefined && now - before < PROTECTED) return false;
    this.last.set(who, now);
    return true;
  }
  clear() {
    this.last.clear();
  }
}
