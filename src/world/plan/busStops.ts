import { BLOCK_HALF, directionOf, type Facing } from './grid';
import type { Block, Building, Prop, Tree } from './types';

/** The middle of a shelter is so far inside the kerb, and so much room it needs, in metres. People walk past in front of it. */
const INSIDE = 3.9,
  ROOM = { wide: 2.1, deep: 0.95 };
/** In every third block, as far as there is a free place. */
const EVERY = 3;
/** Out of their gates drive cars. */
const GATES = ['garage', 'fireStation', 'policeStation', 'hospital'];

/** Shelters at the kerb where nothing else stands. They look at the street. */
export function shelters(
  blocks: readonly Block[],
  { buildings, props, trees }: { buildings: readonly Building[]; props: readonly Prop[]; trees: readonly Tree[] },
): Prop[] {
  const all: Prop[] = [];
  blocks.forEach((block, i) => {
    if (i % EVERY !== 1 || GATES.includes(block.kind)) return;
    for (let k = 0; k < 4; k++) {
      const facing = ((i + k) % 4) as Facing,
        [dx, dz] = directionOf(facing);
      for (const along of [-6, 6, -17, 17, 0]) {
        const out = BLOCK_HALF - INSIDE,
          x = block.x + dx * out + dz * along,
          z = block.z + dz * out + dx * along,
          // Half of its size from west to east, and from north to south
          [hx, hz] = dx ? [ROOM.deep, ROOM.wide] : [ROOM.wide, ROOM.deep],
          free =
            buildings.every((b) => {
              const [w, d] = b.facing % 2 ? [b.d, b.w] : [b.w, b.d];
              return Math.abs(b.x - x) > w / 2 + hx || Math.abs(b.z - z) > d / 2 + hz;
            }) &&
            props.every((p) => Math.abs(p.x - x) > hx + 0.8 || Math.abs(p.z - z) > hz + 0.8) &&
            trees.every((t) => Math.abs(t.x - x) > hx + 1 || Math.abs(t.z - z) > hz + 1);
        if (!free) continue;
        all.push({ kind: 'shelter', x, z, yaw: Math.atan2(dx, dz) });
        return;
      }
    }
  });
  return all;
}
