import { pick, type Rng } from '../../../core/math';
import type { Point } from '../grid';
import { freshWater } from '../nature';
import type { Building, BuildingKind, Prop, PropKind } from '../types';
import { land } from './land';
import type { Plant } from './plants';
import type { Road } from './roadNet';

export type Crop = 'wheat' | 'corn' | 'cabbage' | 'sunflower' | 'soil';
/** A field of a farmer. */
export interface Field extends Point {
  w: number;
  d: number;
  yaw: number;
  crop: Crop;
}
/** A paved square between houses. */
export interface Square extends Point {
  w: number;
  d: number;
  kind: 'paving' | 'grass';
  round?: boolean;
}
/** Four corners of a turned rectangle. */
export function corners(x: number, z: number, w: number, d: number, yaw: number): Point[] {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ].map(([a, b]) => ({ x: x + a * c + b * s, z: z - a * s + b * c }));
}
/** Whether two turned rectangles touch: if they do not, there is a line between them along one of their sides. */
export function overlap(a: Point[], b: Point[]): boolean {
  for (const shape of [a, b])
    for (let i = 0; i < 2; i++) {
      const dx = shape[i + 1].x - shape[i].x,
        dz = shape[i + 1].z - shape[i].z;
      const span = (ps: Point[]) => {
        const v = ps.map((p) => p.x * dx + p.z * dz);
        return [Math.min(...v), Math.max(...v)];
      };
      const [a0, a1] = span(a),
        [b0, b1] = span(b);
      if (a1 <= b0 || b1 <= a0) return false;
    }
  return true;
}

export interface Wish {
  kind: BuildingKind;
  w: number;
  d: number;
  h: number;
  color?: number;
  accent?: number;
  sign?: string;
  label?: string;
}
export const WALLS = [0xf3e3c3, 0xe9c9a0, 0xd9e2d0, 0xf0d0c0, 0xcfe0ea, 0xf4ecd8, 0xe8d59a],
  ROOFS = [0xb5533c, 0x9a4a3a, 0x7a4436, 0x5d6b78, 0xa8643e];

/** Puts houses, lamps and trees on the land, where there is room. */
export class Planner {
  readonly buildings: Building[] = [];
  readonly props: Prop[] = [];
  readonly trees: Plant[] = [];
  readonly fields: Field[] = [];
  readonly squares: Square[] = [];
  private readonly taken: Point[][] = [];
  constructor(readonly rng: Rng) {}

  road = (name: string): Road => land.roads.roads.find((r) => r.name === name)!;
  /** Room for a rectangle: no road, no water, nobody else. */
  free(x: number, z: number, w: number, d: number, yaw: number, fromRoad: number): boolean {
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      n = Math.ceil(w / 6),
      m = Math.ceil(d / 6);
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= m; j++) {
        const a = (i / n - 0.5) * w,
          b = (j / m - 0.5) * d,
          px = x + a * c + b * s,
          pz = z - a * s + b * c;
        if (land.roads.near(px, pz, fromRoad) || land.roads.overAt(px, pz, 4) || freshWater(px, pz) !== undefined)
          return false;
      }
    const mine = corners(x, z, w, d, yaw);
    return !this.taken.some((t) => Math.hypot(t[0].x - x, t[0].z - z) < 160 && overlap(t, mine));
  }
  /** Keeps a place free of houses. */
  reserve(x: number, z: number, w: number, d: number, yaw = 0) {
    this.taken.push(corners(x, z, w, d, yaw));
  }
  build(wish: Wish, x: number, z: number, yaw: number, stop: Point & { label: string }) {
    const { kind, w, d, h, sign } = wish;
    this.reserve(x, z, w + 0.3, d + 0.3, yaw);
    this.buildings.push({
      kind,
      x,
      z,
      y: land.drawn(x, z),
      yaw,
      w,
      d,
      h,
      facing: 0,
      color: wish.color ?? pick(WALLS, this.rng),
      accent: wish.accent ?? pick(ROOFS, this.rng),
      sign,
      stop: { ...stop, label: wish.label ?? stop.label },
    });
  }
  /**
   * Puts houses along a road from `from` to `to` metres, on its right side (1) or its left (-1). `next` wishes for one
   * house after the other; where there is no room for it the place stays empty. Returns a wish that found no room at all.
   */
  along(
    road: Road,
    from: number,
    to: number,
    side: 1 | -1,
    setback: number,
    gap: number,
    next: () => Wish | undefined,
  ): Wish | undefined {
    let s = from,
      wish = next();
    while (wish && s < to) {
      const at = this.beside(road, s + wish.w / 2, side, road.half + setback + wish.d / 2);
      if (s + wish.w <= to && this.free(at.x, at.z, wish.w, wish.d, at.yaw, Math.min(setback, 3) - 0.6)) {
        const lane = this.beside(road, s + wish.w / 2, side, road.half * 0.48),
          number = Math.round(s / 6) * 2 + (side > 0 ? 1 : 2);
        this.build(wish, at.x, at.z, at.yaw, { x: lane.x, z: lane.z, label: `${number} ${road.name}` });
        s += wish.w + gap;
        wish = next();
      } else s += 3;
    }
    return wish;
  }
  /** A place beside a road; `yaw` looks at the road. */
  beside(road: Road, s: number, side: 1 | -1, away: number) {
    const i = Math.max(
        1,
        road.points.findIndex((p) => p.s >= Math.min(s, road.length)),
      ),
      a = road.points[i - 1],
      b = road.points[i],
      l = b.s - a.s,
      t = (s - a.s) / l,
      rx = (-(b.z - a.z) / l) * side,
      rz = ((b.x - a.x) / l) * side;
    return {
      x: a.x + (b.x - a.x) * t + rx * away,
      z: a.z + (b.z - a.z) * t + rz * away,
      yaw: Math.atan2(-rx, -rz),
    };
  }
  prop(kind: PropKind, x: number, z: number, yaw = this.rng() * 6.28) {
    this.props.push({ kind, x, z, yaw, y: land.open(x, z) });
  }
  lamps(road: Road, from: number, to: number, every: number, both = false) {
    let side: 1 | -1 = 1;
    for (let s = from; s < to; s += every) {
      for (const k of both ? ([1, -1] as const) : [side]) {
        const at = this.beside(road, s, k, road.half + 1);
        if (!land.roads.near(at.x, at.z, 0.3)) this.prop('lamp', at.x, at.z, at.yaw);
      }
      side = side > 0 ? -1 : 1;
    }
  }
  tree(x: number, z: number, kind: Plant['kind'] = 'broad', size = 0.85 + this.rng() * 0.6, fromRoad = 2.2) {
    if (!this.free(x, z, 2.6, 2.6, 0, fromRoad)) return;
    this.trees.push({ kind, x, y: land.drawn(x, z), z, size, luck: this.rng() });
  }
  /** Trees and bushes in what is left of a town. */
  gardens(x: number, z: number, hw: number, hd: number, count: number, pines: number) {
    for (let i = 0; i < count; i++)
      this.tree(
        x + (this.rng() * 2 - 1) * hw,
        z + (this.rng() * 2 - 1) * hd,
        this.rng() < 0.35 ? 'bush' : this.rng() < pines ? 'pine' : 'broad',
      );
  }
}
