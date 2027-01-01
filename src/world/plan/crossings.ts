import { BLOCKS, roadAt } from './grid';
import { NETWORK, type Node } from './network';

/** The crossing of two roads of Honk City, by their numbers. */
const crossing = (i: number, j: number): Node | undefined =>
  [...NETWORK.nodes.values()].find((n) => n.crossing?.[0] === i && n.crossing[1] === j);

/** Whether one can drive on in this direction: along the next block, or out over a bridge. */
function goesOn(i: number, j: number, dx: number, dz: number): boolean {
  const ni = i + dx,
    nj = j + dz;
  if (ni >= 0 && ni <= BLOCKS && nj >= 0 && nj <= BLOCKS) return true;
  const node = crossing(i, j);
  return !!node?.edges.some((e) => {
    if (!e.road) return false;
    // A few metres further on, where the road has shown its direction
    const p = NETWORK.along(e, e.a === node ? 12 : e.length - 12),
      x = p.x - roadAt(i),
      z = p.z - roadAt(j);
    return (x * dx + z * dz) / Math.hypot(x, z) > 0.8;
  });
}

/** What is painted on a street of Honk City where it comes to a crossing. */
export interface Paint {
  /** An arrow that points straight ahead. Not where there is only grass or the sea. */
  ahead: boolean;
  /** Stripes for people who walk. Not on the streets at the edge: on their other side there is only a meadow. */
  zebra: boolean;
}
/** `road` is the number of the street and `block` that of the block beside it, `end` the side to which one drives. */
export function paintAt(northSouth: boolean, road: number, block: number, end: 1 | -1): Paint {
  const at = block + (end > 0 ? 1 : 0);
  return {
    ahead: northSouth ? goesOn(road, at, 0, end) : goesOn(at, road, end, 0),
    zebra: road > 0 && road < BLOCKS,
  };
}
