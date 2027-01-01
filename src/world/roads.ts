import type * as THREE from 'three';
import { makeRng } from '../core/math';
import { Batch } from '../graphics/batch';
import { surface } from '../graphics/textures';
import type { Decals } from './decals';
import { BLOCK_HALF, BLOCKS, CITY_HALF, PITCH, paintAt, ROAD_HALF, roadAt } from './plan';

const TAR = 0x6d6c6c,
  WHITE = 0xf4f0e6;
/** Top of the paint on the road. */
const PAINT_Y = 0.104;

/** Asphalt, lines, and everything that years of traffic leave behind. */
export function makeRoads(decals: Decals): THREE.Object3D[] {
  const road = new Batch(),
    lines = new Batch(),
    rng = makeRng(31),
    length = CITY_HALF * 2 + ROAD_HALF * 2;
  /** `along` the road and `across` it, for a road from north to south or from west to east. */
  const line = (ns: boolean, at: number, across: number, along: number, wide: number, long: number) =>
    ns
      ? lines.wall(WHITE, wide, 0.02, long, at + across, 0.1, along)
      : lines.wall(WHITE, long, 0.02, wide, along, 0.1, at + across);

  for (let i = 0; i <= BLOCKS; i++) {
    const at = roadAt(i);
    road.wall(TAR, ROAD_HALF * 2, 0.1, length, at, 0, 0);
    road.wall(TAR, length, 0.1, ROAD_HALF * 2, 0, 0.004, at);
    for (let j = 0; j < BLOCKS; j++)
      for (const ns of [true, false]) {
        const mid = roadAt(j) + PITCH / 2,
          stop = BLOCK_HALF - 4.8;
        for (let k = -4; k <= 4; k++) line(ns, at, 0, mid + k * 5.2, 0.18, 2.6);
        for (const s of [-1, 1]) line(ns, at, s * (ROAD_HALF - 0.45), mid, 0.13, stop * 2);
        for (const end of [-1, 1] as const) {
          const paint = paintAt(ns, i, j, end);
          for (let k = -4; paint.zebra && k <= 4; k++)
            line(ns, at, k * 1.45, mid + end * (BLOCK_HALF - 2.5), 0.75, 2.6);
          // Everybody drives on the right: the stop line is only on that half.
          const lane = (ns ? -end : end) * (ROAD_HALF / 2 - 0.15);
          line(ns, at, lane, mid + end * stop, ROAD_HALF - 0.75, 0.4);
          const put = (
            kind: Parameters<Decals['add']>[0],
            across: number,
            along: number,
            w: number,
            d: number,
            turn = 0,
          ) =>
            ns
              ? decals.add(kind, at + across, PAINT_Y, along, w, d, turn)
              : decals.add(kind, along, PAINT_Y, at + across, w, d, turn + Math.PI / 2);
          const ahead = ns ? (end > 0 ? Math.PI : 0) : end > 0 ? Math.PI : 0;
          if (paint.ahead) put('arrow', lane, mid + end * (stop - 5), 1.5, 3.6, ahead);
          // Rain runs off along the kerb.
          put('drain', (ROAD_HALF - 0.4) * end, mid + end * 9, 0.55, 0.85);
          if (rng() < 0.55)
            put(
              'manhole',
              (rng() < 0.5 ? 1 : -1) * (1.6 + rng() * 2.6),
              mid + end * (4 + rng() * 14),
              0.95,
              0.95,
              rng() * 6,
            );
          if (rng() < 0.7)
            put('stain', lane * (0.8 + rng() * 0.4), mid + end * (stop - 1 - rng() * 3), 2.4, 2.8, rng() * 6);
          if (rng() < 0.45) put('skid', lane, mid + end * (stop - 6 - rng() * 3), 9, 2, Math.PI / 2);
          if (rng() < 0.6) put('crack', (rng() - 0.5) * 10, mid + end * rng() * 22, 5 + rng() * 4, 3, rng() * 6);
          if (rng() < 0.4) put('cracks', (rng() - 0.5) * 9, mid + end * rng() * 22, 3.4, 3.4, rng() * 6);
          if (rng() < 0.3)
            put('patch', (rng() < 0.5 ? 1 : -1) * 3.6, mid + end * (3 + rng() * 14), 2.6, 1.8 + rng() * 3);
          if (rng() < 0.5)
            put('leaves', (ROAD_HALF - 0.9) * -end, mid + end * rng() * 20, 1.7, 3, rng() < 0.5 ? 0 : Math.PI);
        }
      }
    for (let j = 0; j <= BLOCKS; j++) {
      const z = roadAt(j);
      if (rng() < 0.7) decals.add('manhole', at + (rng() - 0.5) * 5, PAINT_Y, z + (rng() - 0.5) * 5, 1, 1, rng() * 6);
      if (rng() < 0.8) decals.add('crack', at + (rng() - 0.5) * 8, PAINT_Y, z + (rng() - 0.5) * 8, 8, 4, rng() * 6);
      if (rng() < 0.6) decals.add('skid', at + (rng() - 0.5) * 4, PAINT_Y, z + (rng() - 0.5) * 4, 10, 2, rng() * 6);
    }
  }
  return (
    [
      [road, 'asphalt'],
      [lines, 'markings'],
    ] as const
  ).map(([b, kind]) => {
    const m = b.mesh(surface(kind), false)!;
    m.position.y = -0.02;
    return m;
  });
}
