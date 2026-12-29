import type { Edges } from '../chart';
import { nearestOn } from '../island/curve';
import type { Spot2 } from './format';

/** The rectangle around a shape. */
export function edgesOf(shape: readonly Spot2[]): Edges {
  const xs = shape.map((p) => p[0]),
    zs = shape.map((p) => p[1]);
  return { west: Math.min(...xs), east: Math.max(...xs), north: Math.min(...zs), south: Math.max(...zs) };
}
export function isInside(shape: readonly Spot2[], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [ax, az] = shape[j],
      [bx, bz] = shape[i];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  return inside;
}
/** Metres to the edge of a shape: negative inside. */
export function toEdge(shape: readonly Spot2[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++)
    best = Math.min(best, nearestOn(shape[j][0], shape[j][1], shape[i][0], shape[i][1], x, z).d);
  return isInside(shape, x, z) ? -best : best;
}
/** Asks many shapes at once whether a point is in one of them: only those whose rectangle is there are looked at. */
export function inAnyOf(shapes: readonly (readonly Spot2[])[], cell = 128): (x: number, z: number) => boolean {
  const cells = new Map<number, (readonly Spot2[])[]>(),
    key = (i: number, j: number) => (i + 1000) * 4000 + j + 1000;
  for (const s of shapes) {
    const { west, east, north, south } = edgesOf(s);
    for (let i = Math.floor(west / cell); i <= Math.floor(east / cell); i++)
      for (let j = Math.floor(north / cell); j <= Math.floor(south / cell); j++) {
        const list = cells.get(key(i, j));
        if (list) list.push(s);
        else cells.set(key(i, j), [s]);
      }
  }
  return (x, z) =>
    (cells.get(key(Math.floor(x / cell), Math.floor(z / cell))) ?? []).some((shape) => isInside(shape, x, z));
}
