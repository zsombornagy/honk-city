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
 * Cars that jump would get over the walls. So whoever is on the field stays there, however high: `r` is the size of the car. It comes back from the edge as from a wall. Camera, planes
 * and paint know nothing of it.
 */
export function keepOnField(c: { x: number; z: number; vx: number; vz: number }, r: number) {
  const dx = c.x - x,
    dz = c.z - z,
    // Behind the line there is only the goal, and its sides are its walls.
    inGoal = Math.abs(dx) > FIELD.length - r && Math.abs(dz) < GOAL.half + 0.4,
    long = FIELD.length + (inGoal ? GOAL.deep : 0) - r,
    wide = (inGoal ? GOAL.half : FIELD.width) - r;
  if (Math.abs(dx) > long) {
    c.x = x + Math.sign(dx) * long;
    if (c.vx * dx > 0) c.vx *= -0.3;
  }
  if (Math.abs(dz) > wide) {
    c.z = z + Math.sign(dz) * wide;
    if (c.vz * dz > 0) c.vz *= -0.3;
  }
}
/**
 * Where the cars stand at the kick-off: two teams that look at each other. `team` 0 begins in the west, `slot` is the place in the team.
 */
export function kickOff(team: 0 | 1, slot: number): Stand {
  const side = team ? 1 : -1;
  return { x: x + side * (30 + slot * 11), y, z: z + (slot % 2 ? 7 : -4) * side, yaw: (-side * Math.PI) / 2 };
}
/** The gate, as somebody drives in. */
export const GATE: Stand = { x, y, z: z + FIELD.width + 8, yaw: Math.PI };
