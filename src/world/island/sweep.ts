import * as THREE from 'three';

/** A point on a line through the world, with the direction there. `rx`, `rz` point to the right of it. */
export interface Station {
  x: number;
  y: number;
  z: number;
  s: number;
  rx: number;
  rz: number;
}
/** Adds the direction to the points of a road. */
export function stations(points: readonly { x: number; y: number; z: number; s: number }[]): Station[] {
  return points.map((p, i) => {
    const a = points[Math.max(0, i - 1)],
      b = points[Math.min(points.length - 1, i + 1)],
      l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    // Forward is (dx, dz); with x to the east and z to the south the right side is (-dz, dx).
    return { x: p.x, y: p.y, z: p.z, s: p.s, rx: -(b.z - a.z) / l, rz: (b.x - a.x) / l };
  });
}

const color = new THREE.Color();
/**
 * Pulls an outline along a line, like dough through a form. The outline is a list of [to the right, up]; seen in the
 * direction of the line it runs clockwise around what is solid. `cell` is how many metres one picture covers.
 */
export function sweep(
  line: readonly Station[],
  outline: readonly [number, number][],
  hex: number,
  cell = 6.4,
  ends = false,
) {
  const pos: number[] = [],
    nor: number[] = [],
    uv: number[] = [],
    col: number[] = [];
  color.set(hex);
  const put = (p: number[], n: number[], u: number, v: number) => {
    pos.push(...p);
    nor.push(...n);
    uv.push(u / cell, v / cell);
    col.push(color.r, color.g, color.b);
  };
  const at = (s: Station, [r, up]: readonly [number, number]) => [s.x + s.rx * r, s.y + up, s.z + s.rz * r];
  let along = 0;
  for (let k = 1; k < outline.length; k++) {
    const a = outline[k - 1],
      b = outline[k],
      long = Math.hypot(b[0] - a[0], b[1] - a[1]),
      out: [number, number] = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long];
    for (let i = 1; i < line.length; i++) {
      const p = line[i - 1],
        q = line[i],
        np = [p.rx * out[0], out[1], p.rz * out[0]],
        nq = [q.rx * out[0], out[1], q.rz * out[0]];
      const pa = at(p, a),
        pb = at(p, b),
        qa = at(q, a),
        qb = at(q, b);
      put(pa, np, along, p.s);
      put(pb, np, along + long, p.s);
      put(qb, nq, along + long, q.s);
      put(pa, np, along, p.s);
      put(qb, nq, along + long, q.s);
      put(qa, nq, along, q.s);
    }
    along += long;
  }
  if (ends)
    for (const [s, way] of [
      [line[0], -1],
      [line[line.length - 1], 1],
    ] as const) {
      const n = [s.rz * way, 0, -s.rx * way];
      for (let k = 2; k < outline.length; k++) {
        const tri = way < 0 ? [outline[0], outline[k], outline[k - 1]] : [outline[0], outline[k - 1], outline[k]];
        for (const p of tri) put(at(s, p), n, p[0], p[1]);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
/** The outline of a beam: middle, width and height, its lower edge at `y`. */
export const beam = (r: number, y: number, w: number, h: number): [number, number][] => [
  [r - w / 2, y],
  [r - w / 2, y + h],
  [r + w / 2, y + h],
  [r + w / 2, y],
  [r - w / 2, y],
];
