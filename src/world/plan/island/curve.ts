import type { Point } from '../grid';

export type Dot = readonly [x: number, z: number];

/** A smooth line through all dots, as points about `step` metres apart. */
export function through(dots: readonly Dot[], step: number, closed = false): Point[] {
  const n = dots.length,
    out: Point[] = [];
  const at = (i: number): Dot => {
    if (closed) return dots[(i + n) % n];
    // Beyond the ends the line goes straight on.
    if (i < 0) return [2 * dots[0][0] - dots[1][0], 2 * dots[0][1] - dots[1][1]];
    if (i >= n) return [2 * dots[n - 1][0] - dots[n - 2][0], 2 * dots[n - 1][1] - dots[n - 2][1]];
    return dots[i];
  };
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    // Centripetal: no loops where dots are close together.
    const t = [0];
    for (let k = 1; k < 4; k++)
      t.push(t[k - 1] + Math.max(1e-3, Math.sqrt(Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]))));
    const count = Math.max(1, Math.round(Math.hypot(p[2][0] - p[1][0], p[2][1] - p[1][1]) / step));
    for (let j = 0; j < count; j++) {
      const s = t[1] + ((t[2] - t[1]) * j) / count;
      const along = (axis: 0 | 1) => {
        const mix = (a: number, b: number, from: number, to: number) => (a * (to - s) + b * (s - from)) / (to - from);
        const a1 = mix(p[0][axis], p[1][axis], t[0], t[1]),
          a2 = mix(p[1][axis], p[2][axis], t[1], t[2]),
          a3 = mix(p[2][axis], p[3][axis], t[2], t[3]);
        return mix(mix(a1, a2, t[0], t[2]), mix(a2, a3, t[1], t[3]), t[1], t[2]);
      };
      out.push({ x: along(0), z: along(1) });
    }
  }
  if (!closed) out.push({ x: dots[n - 1][0], z: dots[n - 1][1] });
  return out;
}
/** The nearest place on a piece of a line: how far, and how much of the piece lies before it (0..1). */
export function nearestOn(ax: number, az: number, bx: number, bz: number, x: number, z: number) {
  const dx = bx - ax,
    dz = bz - az,
    long = dx * dx + dz * dz,
    t = long ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / long)) : 0;
  // Asked a million times while the land is planned. `Math.hypot` is many times slower than this.
  const ox = ax + dx * t - x,
    oz = az + dz * t - z;
  return { d: Math.sqrt(ox * ox + oz * oz), t };
}
