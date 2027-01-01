import { clamp, wrapAngle } from '../core/math';
import { FIELD, type Point } from '../world/plan';
import type { Move } from './ballPlayer';

/** How a driver of the computer fights in the derby, and how much a hit hurts. Nothing here knows how any of it looks. */

/** A hit at less than so many m/s hurts nobody. */
const HARMLESS = 3.5;
/** A share of what the same crash does in the street: there three good ones are enough. Measured with `tests/derbyFight.test.ts`: a round lasts about a minute. */
export const DERBY_HARM = 0.6;
/** Against a wall nearly nothing happens, or the walls would win. */
export const WALL_HARM = 0.12;
/** Somebody has landed on the roof: so fast, in m/s, the same crash would be. Nothing hurts more: two who meet in the middle at full speed would otherwise be out with the first hit. */
export const ROOF = 24;
/**
 * The nose is the strongest part. So whoever hits somebody with it in the side wins more than they lose. (nx, nz) points from the other one to this car.
 */
export function weakness(yaw: number, nx: number, nz: number): number {
  const ahead = -(Math.sin(yaw) * nx + Math.cos(yaw) * nz);
  return ahead > 0 ? 1 - 0.65 * ahead : 1 + 0.25 * ahead;
}
/** How much of a car a hit breaks, from 0 to 1. `damage` is how soft it is, see `crash` in the catalog. */
export const derbyHarm = (speed: number, yaw: number, nx: number, nz: number, damage: number): number =>
  Math.max(0, Math.min(speed, ROOF) - HARMLESS) * damage * DERBY_HARM * weakness(yaw, nx, nz);

/** Seconds after a hit in which the next one does not count: in a tangle the same two touch again and again. */
export const SPARED = 0.6;

/** Somebody in the arena. */
export interface Rival extends Point {
  id: number;
  vx: number;
  vz: number;
  /** 0 is as good as new, and 1 is out. */
  damage: number;
}
/** In seconds. */
const RUN_UP = { every: 11, lasts: 2.2 };
const FULL = 21,
  TURNS = 11;
/** More than so many do not go for the same one: whoever plays against the computer would otherwise have all of them at once. */
const AT_ONCE = 2;
/** With so much damage one rather gets away, unless somebody is right there. But only while at least `FIT` others are better off: if all who are left hide in a corner each, nobody ever wins. */
const CAREFUL = 0.72,
  FIT = 2;
const onField = ({ x, z }: Point, margin = 7): Point => ({
  x: clamp(x, FIELD.x - FIELD.length + margin, FIELD.x + FIELD.length - margin),
  z: clamp(z, FIELD.z - FIELD.width + margin, FIELD.z + FIELD.width - margin),
});
const metres = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/** Whom somebody goes for: the nearest, or a little further away the one that is nearly broken. `hunted` are those that others go for already. */
export function pickRival<T extends Rival>(
  me: Rival,
  all: readonly T[],
  hunted: readonly number[] = [],
): T | undefined {
  const others = all.filter((r) => r.id !== me.id && r.damage < 1),
    free = others.filter((r) => hunted.filter((id) => id === r.id).length < AT_ONCE),
    cost = (r: Rival) => metres(me, r) - r.damage * 30;
  return (free.length ? free : others).reduce<T | undefined>((a, b) => (!a || cost(b) < cost(a) ? b : a), undefined);
}
/** Where to drive now, and how fast. `clock` are the seconds of the game. */
export function derbyMove(
  me: Rival & { yaw: number },
  rival: Rival | undefined,
  all: readonly Rival[],
  clock = 0,
): Move {
  if (!rival) return { to: { x: FIELD.x, z: FIELD.z }, speed: 0 };
  const far = metres(me, rival),
    others = all.filter((r) => r.id !== me.id && r.damage < 1);
  if (me.damage > CAREFUL && far > 14 && others.filter((r) => r.damage <= CAREFUL).length >= FIT) {
    // Away from the middle of all others, along the wall
    const x = others.reduce((sum, r) => sum + r.x, 0) / others.length,
      z = others.reduce((sum, r) => sum + r.z, 0) / others.length;
    return { to: onField({ x: me.x + (me.x - x) * 2, z: me.z + (me.z - z) * 2 }, 9), speed: TURNS + 4 };
  }
  // Behind somebody who is as fast there is nothing to win, and two who do that to each other drive in a circle for ever. So both turn to the middle, and there they meet.
  const away = ((rival.x - me.x) * rival.vx + (rival.z - me.z) * rival.vz) / Math.max(1, far);
  if (away > FULL * 0.6 && metres(me, FIELD) > 8) return { to: { x: FIELD.x, z: FIELD.z }, speed: FULL };
  // And from time to time everybody takes a new run-up from the middle, each at another moment. Without that two cars can find a way around each other on which they never meet.
  if (far > 9 && (clock + me.id * 3.7) % RUN_UP.every < RUN_UP.lasts)
    return { to: { x: FIELD.x, z: FIELD.z }, speed: FULL };
  // To where the other one is about to be: that hits the side and not the tail.
  const soon = Math.min(1.3, far / FULL),
    aim = onField({ x: rival.x + rival.vx * soon, z: rival.z + rival.vz * soon }, 3),
    turn = Math.abs(wrapAngle(Math.atan2(aim.x - me.x, aim.z - me.z) - me.yaw));
  // Right beside it there is no run-up: past it, and come back with some speed.
  if (far < 9 && turn > 0.9)
    return { to: onField({ x: me.x + Math.sin(me.yaw) * 24, z: me.z + Math.cos(me.yaw) * 24 }), speed: FULL };
  return { to: aim, speed: turn > 1 ? TURNS : FULL };
}
