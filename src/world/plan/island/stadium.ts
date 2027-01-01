import { STADIUM } from './drawing';
import type { Stand } from './places';

/**
 * The Rumble Bowl: a field with walls for games with cars. It lies along x, with a goal at each end, and its gate looks to the south, where the road comes.
 * All numbers are metres.
 */
const [x, z] = STADIUM.at,
  { y } = STADIUM;
/** Half the length and half the width of the field, between the walls. */
export const FIELD = { x, z, y, length: 72, width: 44 };
/** A hole in the short wall: half its width, its height, and how far it goes back. */
export const GOAL = { half: 9, high: 4.8, deep: 7 };
/** The walls around the field, and half the width of the gate in the southern one. */
export const WALL = { high: 2.4, thick: 0.8, gate: 6 };

/** On the flat ground of the stadium. Nothing grows or is built there. */
export const inStadium = (px: number, pz: number, margin = 0) =>
  Math.abs(px - x) <= STADIUM.half[0] + margin && Math.abs(pz - z) <= STADIUM.half[1] + margin;
/** Inside of the walls, or in one of the goals. */
export const onField = (px: number, pz: number) => {
  const dx = Math.abs(px - x),
    dz = Math.abs(pz - z);
  return (dx < FIELD.length && dz < FIELD.width) || (dx < FIELD.length + GOAL.deep && dz < GOAL.half);
};

/**
 * Cars that jump would get over the walls. So whoever is on the field stays there from nose to tail, however high, and comes back from the edge as from a wall. Camera, planes
 * and paint know nothing of it.
 */
export function keepOnField(
  c: { x: number; z: number; yaw: number; vx: number; vz: number },
  { length, width }: { length: number; width: number },
) {
  const r = width / 2,
    half = length / 2 - r,
    // How far it reaches along x and along z
    ex = Math.abs(Math.sin(c.yaw)) * half + r,
    ez = Math.abs(Math.cos(c.yaw)) * half + r;
  const along = (most: number) => {
      const d = c.x - x;
      if (Math.abs(d) <= most) return;
      c.x = x + Math.sign(d) * most;
      if (c.vx * d > 0) c.vx *= -0.3;
    },
    across = (most: number) => {
      const d = c.z - z;
      if (Math.abs(d) <= most) return;
      c.z = z + Math.sign(d) * most;
      if (c.vz * d > 0) c.vz *= -0.3;
    };
  across(FIELD.width - ez);
  const behind = Math.abs(c.x - x) + ex - FIELD.length,
    beside = Math.abs(c.z - z) + ez - GOAL.half;
  if (behind <= 0) return;
  // Some of it is behind the line. In the opening that is the goal. Beside it there is a post: out on the shorter way, and that is never far.
  if (beside <= 0) along(FIELD.length + GOAL.deep - ex);
  else if (behind < beside) along(FIELD.length - ex);
  else across(GOAL.half - ez);
}
/**
 * Where the cars stand at the kick-off: two teams that look at each other. `team` 0 begins in the west, `slot` is the place in the team.
 */
export function kickOff(team: 0 | 1, slot: number): Stand {
  const side = team ? 1 : -1;
  return { x: x + side * (30 + slot * 11), y, z: z + (slot % 2 ? 7 : -4) * side, yaw: (-side * Math.PI) / 2 };
}
/** In the derby up to eight cars stand around the field and look to its middle. Whoever comes next stands opposite, so that those who know each other are not neighbours. */
export function derbyStart(slot: number): Stand {
  const a = (([0, 4, 2, 6, 1, 5, 3, 7][slot % 8] + 0.5) / 8) * Math.PI * 2,
    at = { x: x + Math.cos(a) * 54, z: z + Math.sin(a) * 31 };
  return { ...at, y, yaw: Math.atan2(x - at.x, z - at.z) };
}
/** Beside the gate, for somebody who is out. */
export const OUTSIDE: Stand = { x: x + 16, y, z: z + FIELD.width + 9, yaw: Math.PI };
/** The ring on the road in front of it, where a game begins. */
export const STADIUM_RING = { x, y, z: z + FIELD.width + 18 };
/** The gate, as somebody drives in. */
export const GATE: Stand = { x, y, z: z + FIELD.width + 8, yaw: Math.PI };
