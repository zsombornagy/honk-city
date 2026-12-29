/** Small helpers for lines and shapes on a map. A point is [x, z] in metres. */

export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const lengthOf = (line) => line.reduce((sum, p, i) => (i ? sum + distance(p, line[i - 1]) : 0), 0);

/** The nearest place on a line: how far away, and how many metres from its start. */
export function nearestOnLine(line, p) {
  let best = { d: Infinity, s: 0, at: line[0] },
    s = 0;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]],
      dx = b[0] - a[0],
      dz = b[1] - a[1],
      long = Math.hypot(dx, dz) || 1e-9,
      t = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / long ** 2)),
      at = [a[0] + dx * t, a[1] + dz * t],
      d = distance(at, p);
    if (d < best.d) best = { d, s: s + long * t, at };
    s += long;
  }
  return best;
}
/** The place so many metres along a line. */
export function along(line, s) {
  for (let i = 1; i < line.length; i++) {
    const long = distance(line[i - 1], line[i]);
    if (s <= long) {
      const t = long ? s / long : 0;
      return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t];
    }
    s -= long;
  }
  return line.at(-1);
}
/** Where two pieces cross, or undefined. */
export function crossing(a, b, c, d) {
  const rx = b[0] - a[0],
    rz = b[1] - a[1],
    sx = d[0] - c[0],
    sz = d[1] - c[1],
    cross = rx * sz - rz * sx;
  if (!cross) return undefined;
  const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / cross,
    u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / cross;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + rx * t, a[1] + rz * t] : undefined;
}
/** All places where two lines cross. */
export function crossings(a, b) {
  const found = [];
  for (let i = 1; i < a.length; i++)
    for (let j = 1; j < b.length; j++) {
      const at = crossing(a[i - 1], a[i], b[j - 1], b[j]);
      if (at) found.push(at);
    }
  return found;
}
/** Leaves out dots that hardly change the line (Douglas and Peucker). */
export function simplify(line, error) {
  if (line.length < 3) return line;
  let worst = 0,
    k = 0;
  for (let i = 1; i < line.length - 1; i++) {
    const { d } = nearestOnLine([line[0], line.at(-1)], line[i]);
    if (d > worst) [worst, k] = [d, i];
  }
  // A loop has no straight line from its start to its end.
  if (worst <= error && distance(line[0], line.at(-1)) > error) return [line[0], line.at(-1)];
  if (worst <= error) return line;
  return [...simplify(line.slice(0, k + 1), error).slice(0, -1), ...simplify(line.slice(k), error)];
}
/** The parts of a line that lie inside of a rectangle. They end exactly at its edge. */
export function clip(line, { west, east, north, south }) {
  const inside = ([x, z]) => x >= west && x <= east && z >= north && z <= south,
    edge = [
      [west, north],
      [east, north],
      [east, south],
      [west, south],
      [west, north],
    ],
    parts = [];
  let part = inside(line[0]) ? [line[0]] : undefined;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i],
      cuts = crossings([a, b], edge).sort((p, q) => distance(a, p) - distance(a, q));
    for (const at of cuts) {
      if (part) {
        part.push(at);
        parts.push(part);
        part = undefined;
      } else part = [at];
    }
    if (inside(b)) part = [...(part ?? []), b];
    else if (part) part = undefined;
  }
  if (part) parts.push(part);
  return parts.filter((p) => p.length > 1 && lengthOf(p) > 1);
}
/** The part of a shape that lies inside of a rectangle, side by side (Sutherland and Hodgman). */
export function clipShape(shape, { west, east, north, south }) {
  for (const [axis, limit, sign] of [
    [0, west, 1],
    [0, east, -1],
    [1, north, 1],
    [1, south, -1],
  ]) {
    const inside = (p) => (p[axis] - limit) * sign >= 0;
    shape = shape.flatMap((b, i) => {
      const a = shape.at(i - 1);
      if (inside(a) && inside(b)) return [b];
      if (!inside(a) && !inside(b)) return [];
      const t = (limit - a[axis]) / (b[axis] - a[axis]),
        cut = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      return inside(b) ? [cut, b] : [cut];
    });
  }
  return shape;
}
export const areaOf = (shape) =>
  Math.abs(
    shape.reduce((sum, [x, z], i) => {
      const [u, v] = shape[(i + 1) % shape.length];
      return sum + x * v - u * z;
    }, 0),
  ) / 2;
export const middleOf = (shape) => {
  const xs = shape.map((p) => p[0]),
    zs = shape.map((p) => p[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
};
/** The smallest rectangle around a shape. `angle` is the direction of the side `a`. */
export function boxAround(shape) {
  let best;
  for (let i = 1; i < shape.length; i++) {
    const angle = Math.atan2(shape[i][1] - shape[i - 1][1], shape[i][0] - shape[i - 1][0]),
      c = Math.cos(angle),
      s = Math.sin(angle),
      us = shape.map(([x, z]) => x * c + z * s),
      vs = shape.map(([x, z]) => z * c - x * s),
      [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)],
      a = u1 - u0,
      b = v1 - v0;
    if (best && best.a * best.b <= a * b) continue;
    const u = (u0 + u1) / 2,
      v = (v0 + v1) / 2;
    best = { a, b, angle, x: u * c - v * s, z: u * s + v * c };
  }
  return best;
}
export function isInside(shape, [x, z]) {
  let inside = false;
  shape.forEach(([bx, bz], i) => {
    const [ax, az] = shape.at(i - 1);
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  });
  return inside;
}
