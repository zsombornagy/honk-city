/** Something on the small map. */
export interface MapPin {
  x: number;
  z: number;
  icon: string;
  /** Sticks to the edge of the small map when it is further away. */
  far?: boolean;
  /** Where the player wants to go. It is always in its true place, on top of the others. */
  goal?: boolean;
  /** Somebody who drives. When they are close they are beside the arrow of the player, not below it. */
  drives?: boolean;
}

/** All in points of the picture of the map, from its middle: how far out pins may be, their size, how much room two need, and the arrow of the player. */
export const MAP = { edge: 172, pin: 27, apart: 50, arrow: { x: 0, y: 50, room: 46 } };
const ROUNDS = 16;

/** Adds where the player wants to go. When that is another player, their own pin would be pushed aside, and there would be two of them. */
export function withGoal(pins: MapPin[], goal: MapPin): MapPin[] {
  return [...pins.filter((p) => !(p.drives && p.icon === goal.icon)), { ...goal, goal: true }];
}

/**
 * Where to draw the pins, given where they really are. Several places in the same direction would lie on top of each other at
 * the edge of the map, and nobody could tell what is there, so they make room for each other.
 */
export function spreadPins<T extends { x: number; y: number; goal?: boolean; drives?: boolean }>(pins: T[]): T[] {
  const all = pins.map((p) => ({ ...p })),
    { arrow, apart, edge } = MAP;
  for (let round = 0; round < ROUNDS; round++) {
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i],
          b = all[j];
        if (a.goal && b.goal) continue;
        let dx = b.x - a.x,
          dy = b.y - a.y,
          d = Math.hypot(dx, dy);
        if (d >= apart) continue;
        // In exactly the same place: any direction will do, but always the same one, or they would tremble.
        if (d < 0.01) [dx, dy, d] = [Math.cos(i + j), Math.sin(i + j), 1];
        const push = (apart - Math.min(d, apart)) / d / (a.goal || b.goal ? 1 : 2);
        if (!a.goal) {
          a.x -= dx * push;
          a.y -= dy * push;
        }
        if (!b.goal) {
          b.x += dx * push;
          b.y += dy * push;
        }
      }
    for (const p of all) {
      if (p.goal) continue;
      if (p.drives) {
        const dx = p.x - arrow.x,
          dy = p.y - arrow.y,
          d = Math.hypot(dx, dy);
        if (d < arrow.room) {
          // Exactly on top of the player: behind, where they usually are.
          p.x = arrow.x + (d < 0.01 ? 0 : dx / d) * arrow.room;
          p.y = arrow.y + (d < 0.01 ? 1 : dy / d) * arrow.room;
        }
      }
      const out = Math.hypot(p.x, p.y);
      if (out > edge) {
        p.x *= edge / out;
        p.y *= edge / out;
      }
    }
  }
  return all.sort((a, b) => Number(a.goal ?? false) - Number(b.goal ?? false));
}
