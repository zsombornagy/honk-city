import * as THREE from 'three';
import { clamp } from '../core/math';

/** Which material a piece of the surface gets. */
export const PAINT = 0,
  GLASS = 1,
  DARK = 2,
  /** Paint beside the windscreen. For whoever sits inside it is not there: it would hide a third of the picture. See `closed`. */
  PILLAR = 3;
type Curve = [number, number][];

/** Smooth curve through the points without overshooting them (monotone cubic). */
export function curve(points: Curve): (x: number) => number {
  const n = points.length,
    d: number[] = [],
    m: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]));
  for (let i = 0; i < n; i++) {
    const a = d[i - 1] ?? d[i],
      b = d[i] ?? d[i - 1];
    m.push(a * b <= 0 ? 0 : (2 * a * b) / (a + b));
  }
  return (x) => {
    if (x <= points[0][0]) return points[0][1];
    if (x >= points[n - 1][0]) return points[n - 1][1];
    let i = 0;
    while (x > points[i + 1][0]) i++;
    const w = points[i + 1][0] - points[i][0],
      t = (x - points[i][0]) / w,
      t2 = t * t,
      t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * points[i][1] +
      (t3 - 2 * t2 + t) * w * m[i] +
      (-2 * t3 + 3 * t2) * points[i + 1][1] +
      (t3 - t2) * w * m[i + 1]
    );
  };
}

/** Collects a grid of points and sorts its faces by material. */
class Skin {
  private pos: number[] = [];
  private faces: number[][] = [[], [], [], []];
  point(x: number, y: number, z: number) {
    this.pos.push(x, y, z);
    return this.pos.length / 3 - 1;
  }
  x(i: number) {
    return this.pos[i * 3];
  }
  y(i: number) {
    return this.pos[i * 3 + 1];
  }
  quad(mat: number, a: number, b: number, c: number, d: number) {
    this.faces[mat].push(a, b, c, a, c, d);
  }
  tri(mat: number, a: number, b: number, c: number) {
    this.faces[mat].push(a, b, c);
  }
  build(): THREE.BufferGeometry {
    // The volume is negative when the faces look inwards: turn them all around then.
    let volume = 0;
    const p = this.pos;
    for (const f of this.faces)
      for (let i = 0; i < f.length; i += 3) {
        const [a, b, c] = [f[i] * 3, f[i + 1] * 3, f[i + 2] * 3];
        volume +=
          p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) -
          p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) +
          p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
      }
    if (volume < 0)
      for (const f of this.faces) for (let i = 0; i < f.length; i += 3) [f[i + 1], f[i + 2]] = [f[i + 2], f[i + 1]];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    // Paint and pillars beside each other, so that `closed` can make one group of them.
    const order = [PAINT, PILLAR, GLASS, DARK];
    g.setIndex(order.flatMap((mat) => this.faces[mat]));
    let at = 0;
    for (const mat of order) {
      const { length } = this.faces[mat];
      if (length) g.addGroup(at, length, mat);
      at += length;
    }
    g.computeVertexNormals();
    return g;
  }
}

const whole = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
/**
 * The same shell with its pillars as a part of the paint: what everybody sees who does not sit inside. It shares all numbers with the
 * other one, so a dent is in both, and it is drawn in one go less.
 */
export function closed(g: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!g.groups.some((p) => p.materialIndex === PILLAR)) return g;
  let one = whole.get(g);
  if (!one) {
    one = new THREE.BufferGeometry();
    for (const [name, values] of Object.entries(g.attributes)) one.setAttribute(name, values);
    one.setIndex(g.index);
    for (const { start, count, materialIndex } of g.groups) {
      const mat = materialIndex === PILLAR ? PAINT : materialIndex,
        last = one.groups.at(-1);
      if (last && last.materialIndex === mat) last.count += count;
      else one.addGroup(start, count, mat);
    }
    whole.set(g, one);
  }
  return one;
}

export interface BodyShape {
  /** Height of the bonnet, belt line and boot along the car: [z, y]. */
  top: Curve;
  /** Half the width along the car: [z, x]. */
  width: Curve;
  sill: number;
  /** Rounding of the shoulder. */
  radius: number;
  wheels: number[];
  wheelY: number;
  arch: number;
  /** How far the wheel arches stand out. */
  flare: number;
  /** Panel gaps: doors, bonnet. */
  gaps: number[];
  /** Rounding of nose and tail seen from above. */
  nose: number;
  /** Plastic trim along sills and arches. */
  trim?: boolean;
  /** Part of the top that is not painted, for example a cargo cover. */
  cover?: (z: number, across: number) => number;
  /** Where the cabin sits there is no top, so that the driver can look down at the dashboard. */
  open?: (z: number, x: number) => boolean;
  /** Windows in the side, for a car without a separate cabin: [back, front, low, high]. */
  window?: [number, number, number, number];
}

const TOP = 7,
  CORNER = 5,
  SIDE = 11;
/** Half of the outline of the body at one place along the car: x, y and the number of the point, from the middle of the top to the sill. */
export function bodySection(s: BodyShape): (z: number) => [number, number, number][] {
  const top = curve(s.top),
    width = curve(s.width),
    z0 = s.top[0][0],
    z1 = s.top.at(-1)![0];
  return (z) => {
    const t = Math.max(0, Math.min(z - z0, z1 - z)),
      k = t >= s.nose ? 1 : Math.sqrt(1 - (1 - t / s.nose) ** 2);
    const w = width(z) - (1 - k) * s.nose * 0.75,
      y = top(z) - (1 - k) * 0.1,
      r = s.radius;
    let edge = s.sill + (1 - k) * 0.07,
      near = 0;
    for (const c of s.wheels) {
      const d = Math.abs(z - c);
      if (d <= s.arch + 0.001) edge = Math.max(edge, s.wheelY + Math.sqrt(Math.max(0, s.arch ** 2 - d * d)));
      near = Math.max(near, 1 - clamp((d - s.arch * 0.8) / 0.3, 0, 1));
    }
    const out: [number, number, number][] = [],
      crown = 0.045;
    for (let i = 0; i < TOP; i++) {
      const f = i / TOP;
      out.push([(w - r) * f, y + crown * (1 - f * f), i]);
    }
    for (let i = 0; i <= CORNER; i++) {
      const a = ((i / CORNER) * Math.PI) / 2;
      out.push([w - r + Math.sin(a) * r, y - r + Math.cos(a) * r, TOP + i]);
    }
    for (let i = 1; i <= SIDE; i++) {
      const f = i / SIDE,
        yy = y - r + (edge - y + r) * f;
      // A soft belly, a crease under the windows and a tuck towards the sill.
      const low = clamp((y - r - yy) / (y - r - s.sill), 0, 1);
      const shape = 0.018 * Math.sin(low * Math.PI) - 0.055 * low ** 3 + (low > 0.18 && low < 0.3 ? 0.008 : 0);
      out.push([w + shape + s.flare * near * f * f, yy, TOP + CORNER + i]);
    }
    const last = out.at(-1)!;
    out.push([last[0] - 0.09, last[1] + 0.005, 99]);
    return out;
  };
}

/** The lower body: sections across the car, joined from tail to nose. */
export function bodyGeometry(s: BodyShape): THREE.BufferGeometry {
  const skin = new Skin(),
    top = curve(s.top);
  const z0 = s.top[0][0],
    z1 = s.top.at(-1)![0];
  const stations = new Set<number>();
  for (let i = 0; i <= 44; i++) stations.add(z0 + ((z1 - z0) * i) / 44);
  for (let i = 1; i < 8; i++) {
    const t = s.nose * (1 - Math.cos(((i / 8) * Math.PI) / 2));
    stations.add(z0 + t);
    stations.add(z1 - t);
  }
  for (const w of s.wheels) {
    for (let a = 0; a <= 16; a++) stations.add(w + Math.cos((a / 16) * Math.PI) * s.arch);
    stations.add(w - s.arch - 0.004);
    stations.add(w + s.arch + 0.004);
  }
  for (const g of s.gaps) {
    stations.add(g - 0.011);
    stations.add(g + 0.011);
  }
  if (s.window) {
    stations.add(s.window[0]);
    stations.add(s.window[1]);
  }
  const zs = [...stations]
    .filter((z) => z >= z0 && z <= z1)
    .sort((a, b) => a - b)
    .filter((z, i, all) => i === 0 || z - all[i - 1] > 0.0015);

  const rows: number[][] = [];
  const half = bodySection(s);
  for (const z of zs) {
    const right = half(z);
    rows.push([
      ...right
        .slice(1)
        .reverse()
        .map(([x, y]) => skin.point(-x, y, z)),
      ...right.map(([x, y]) => skin.point(x, y, z)),
    ]);
  }
  const N = rows[0].length,
    mid = (N - 1) / 2;
  for (let i = 0; i < zs.length - 1; i++) {
    const z = (zs[i] + zs[i + 1]) / 2,
      gap = s.gaps.some((g) => Math.abs(g - z) < 0.01);
    const inArch = s.wheels.some((w) => Math.abs(w - z) < s.arch + 0.05);
    for (let j = 0; j < N - 1; j++) {
      const k = Math.abs(j + 0.5 - mid);
      const p = rows[i][j];
      if (k < TOP && s.open?.(z, skin.x(p))) continue;
      let mat = k < TOP + CORNER ? (s.cover?.(z, k / TOP) ?? PAINT) : PAINT;
      if (gap && k > TOP + 1 && !inArch) mat = DARK;
      if (k > TOP + CORNER + SIDE || (s.trim && k > TOP + CORNER + SIDE - 2)) mat = DARK;
      if (
        s.window &&
        k > TOP + CORNER &&
        z > s.window[0] &&
        z < s.window[1] &&
        skin.y(p) > s.window[2] &&
        skin.y(p) < s.window[3]
      )
        mat = GLASS;
      // From just before the side window to the windscreen, and beside that also the round corner. Down to where the inside of the door
      // hides the edge, because the rows of the side do not run level there.
      const below = s.window && s.window[2] - 0.2;
      if (
        below &&
        mat === PAINT &&
        z > s.window![1] + 0.04 &&
        (k > TOP + CORNER || (k > TOP && s.cover?.(z, 0) === GLASS)) &&
        skin.y(p) > below &&
        skin.y(rows[i + 1][j]) > below
      )
        mat = PILLAR;
      skin.quad(mat, p, rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
    }
  }
  // Nose and tail are closed with their own points, so that the edge stays crisp.
  for (const [i, flip] of [
    [0, false],
    [zs.length - 1, true],
  ] as const) {
    const ring = half(zs[i]).slice(0, -1),
      all = [
        ...ring
          .slice(1)
          .reverse()
          .map(([x, y]) => [-x, y]),
        ...ring.map(([x, y]) => [x, y]),
      ];
    const y = (top(zs[i]) + s.sill) / 2,
      c = skin.point(0, y, zs[i]),
      ids = all.map(([px, py]) => skin.point(px, py, zs[i]));
    for (let j = 0; j < ids.length; j++) {
      const a = ids[j],
        b = ids[(j + 1) % ids.length];
      if (flip) skin.tri(PAINT, c, a, b);
      else skin.tri(PAINT, c, b, a);
    }
  }
  return skin.build();
}

export interface CabinShape {
  /** Where it meets the body, back to front, half the width there. */
  low: { back: number; front: number; w: number; y: (z: number) => number };
  high: { back: number; front: number; w: number; y: number };
  /** Side windows as parts of the side, 0 at the front. */
  windows: [number, number][];
  crown: number;
}

/** Windscreen, side windows, pillars and roof as one smooth shell. */
export function cabinGeometry(s: CabinShape): THREE.BufferGeometry {
  const skin = new Skin(),
    E = 0.018;
  type P = { side: number; f: number };
  const ring: P[] = [];
  const line = (side: number, cuts: number[]) => {
    const all = new Set<number>();
    for (let i = 0; i <= 10; i++) all.add(i / 10);
    for (const c of cuts) all.add(c);
    [...all]
      .sort((a, b) => a - b)
      .filter((v, i, l) => i === 0 || v - l[i - 1] > 0.004)
      .forEach((f) => ring.push({ side, f }));
  };
  const cuts = s.windows.flatMap(([a, b]) => [a, a + E, b - E, b]);
  line(0, [0.02, 0.04, 0.96, 0.98]);
  line(1, cuts);
  line(2, [0.07, 0.1, 0.9, 0.93]);
  line(
    3,
    cuts.map((c) => 1 - c),
  );

  /** Rounded rectangle: every side stops short of the corner by r and bows out a little. */
  const outline = (p: P, o: { back: number; front: number; w: number }, r: number, bow: number): [number, number] => {
    const { side, f } = p,
      b = bow * Math.sin(f * Math.PI);
    if (side === 0) return [-(o.w - r) + 2 * (o.w - r) * f, o.front + b * 1.6];
    if (side === 1) return [o.w + b * 0.5, o.front - r - (o.front - o.back - 2 * r) * f];
    if (side === 2) return [o.w - r - 2 * (o.w - r) * f, o.back - b];
    return [-o.w - b * 0.5, o.back + r + (o.front - o.back - 2 * r) * f];
  };
  const H = [0, 0.05, 0.09, 0.3, 0.5, 0.7, 0.88, 0.92, 1],
    rows: number[][] = [];
  for (const h of H)
    rows.push(
      ring.map((p) => {
        const [x0, z0] = outline(p, s.low, 0.1, 0.06),
          [x1, z1] = outline(p, s.high, 0.13, 0.05);
        const bulge = Math.sin(h * Math.PI) * 0.03,
          y0 = s.low.y(z0);
        const x = x0 + (x1 - x0) * h,
          z = z0 + (z1 - z0) * h;
        return skin.point(
          x + Math.sign(x) * (p.side % 2 ? bulge : 0),
          y0 + (s.high.y - y0) * h,
          z + (p.side === 0 ? bulge : p.side === 2 ? -bulge : 0),
        );
      }),
    );
  // The roof closes in rings that rise towards the middle.
  const cz = (s.high.back + s.high.front) / 2;
  for (const [k, up] of [
    [0.95, 0.35],
    [0.85, 0.6],
    [0.6, 0.85],
    [0.3, 0.97],
  ])
    rows.push(
      ring.map((p) => {
        const [x, z] = outline(p, s.high, 0.13, 0.05);
        return skin.point(x * k, s.high.y + s.crown * up, cz + (z - cz) * k);
      }),
    );
  const M = ring.length;
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < M; j++) {
      const n = (j + 1) % M,
        a = ring[j],
        b = ring[n],
        h = i < H.length - 1 ? (H[i] + H[i + 1]) / 2 : 2;
      let mat = PAINT;
      if (a.side === b.side && h > 0.05 && h < 0.92) {
        const f = a.side === 3 ? 1 - (a.f + b.f) / 2 : (a.f + b.f) / 2;
        const spans: [number, number, number][] =
          a.side === 0
            ? [[0.02, 0.98, 0.02]]
            : a.side === 2
              ? [[0.07, 0.93, 0.03]]
              : s.windows.map(([p, q]) => [p, q, E]);
        for (const [p, q, e] of spans)
          if (f > p && f < q) mat = f < p + e || f > q - e || h < 0.09 || h > 0.88 ? DARK : GLASS;
      }
      // What is left between two thin posts: the frame of the windscreen and that of the first side window
      if (mat === PAINT && h > 0.05 && h < 0.92) {
        const front = (p: P) => (p.side === 1 ? p.f : p.side === 3 ? 1 - p.f : p.side ? 1 : 0),
          corner = a.side !== b.side && Math.max(front(a), front(b)) === 0;
        if (corner || (a.side % 2 && a.side === b.side && Math.max(front(a), front(b)) <= s.windows[0][0] + 0.001))
          mat = PILLAR;
      }
      skin.quad(mat, rows[i][j], rows[i][n], rows[i + 1][n], rows[i + 1][j]);
    }
  const c = skin.point(0, s.high.y + s.crown, cz),
    last = rows.at(-1)!;
  for (let j = 0; j < M; j++) skin.tri(PAINT, last[j], last[(j + 1) % M], c);
  return skin.build();
}

/** Tyre with rounded shoulders and tread, and a metal rim with spokes. */
export function tyreProfile(r: number, w: number, rim: number): THREE.Vector2[] {
  const h = w / 2;
  return [
    [rim, -h * 0.8],
    [rim + 0.02, -h * 0.95],
    [r * 0.86, -h],
    [r * 0.95, -h * 0.93],
    [r * 0.99, -h * 0.75],
    [r, -h * 0.42],
    // Two grooves around the tyre
    [r * 0.965, -h * 0.37],
    [r * 0.965, -h * 0.27],
    [r, -h * 0.22],
    [r, h * 0.22],
    [r * 0.965, h * 0.27],
    [r * 0.965, h * 0.37],
    [r, h * 0.42],
    [r * 0.99, h * 0.75],
    [r * 0.95, h * 0.93],
    [r * 0.86, h],
    [rim + 0.02, h * 0.95],
    [rim, h * 0.8],
  ].map(([x, y]) => new THREE.Vector2(x, y));
}

/** Rounded block, for lamps, bumpers and mirrors. */
export function pebble(w: number, h: number, d: number, sharp = 3): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 16, 12),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)],
      k = 1 / (Math.abs(x) ** sharp + Math.abs(y) ** sharp + Math.abs(z) ** sharp) ** (1 / sharp);
    p.setXYZ(i, (x * k * w) / 2, (y * k * h) / 2, (z * k * d) / 2);
  }
  g.computeVertexNormals();
  return g;
}
