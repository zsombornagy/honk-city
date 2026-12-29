import { lerp } from '../../../core/math';

/** A number from 0 to 1 that belongs to a place on a grid: always the same one. */
export function chance(x: number, z: number, seed = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
/** Soft hills without a pattern, from -1 to 1; one hill is about as wide as 1. */
export function hills(x: number, z: number, seed = 0): number {
  const ix = Math.floor(x),
    iz = Math.floor(z),
    fx = x - ix,
    fz = z - iz,
    u = fx * fx * fx * (fx * (fx * 6 - 15) + 10),
    v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  return (
    lerp(
      lerp(chance(ix, iz, seed), chance(ix + 1, iz, seed), u),
      lerp(chance(ix, iz + 1, seed), chance(ix + 1, iz + 1, seed), u),
      v,
    ) *
      2 -
    1
  );
}
/** Hills with smaller hills on top, `octaves` times. */
export function rough(x: number, z: number, octaves: number, seed = 0): number {
  let sum = 0,
    size = 1,
    all = 0;
  for (let i = 0; i < octaves; i++) {
    sum += hills(x, z, seed + i) * size;
    all += size;
    size *= 0.5;
    // Turned a little each time, so that the grid does not show.
    [x, z] = [x * 1.62 + z * 1.18, z * 1.62 - x * 1.18];
  }
  return sum / all;
}
/** Sharp crests with soft valleys, 0 to 1. */
export function ridges(x: number, z: number, octaves: number, seed = 0): number {
  let sum = 0,
    size = 1,
    all = 0;
  for (let i = 0; i < octaves; i++) {
    const v = 1 - Math.abs(hills(x, z, seed + i));
    sum += v * v * size;
    all += size;
    size *= 0.5;
    [x, z] = [x * 1.62 + z * 1.18, z * 1.62 - x * 1.18];
  }
  return sum / all;
}
export const smoothstep = (from: number, to: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
