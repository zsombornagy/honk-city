import { makeRng, pick, type Rng } from '../../../core/math';
import type { Point } from '../grid';
import type { Building, BuildingKind, Prop, PropKind } from '../types';
import { HALF_WIDTH, NEW_COLUMNS, NEW_ROWS, TOWNS } from './drawing';
import { land } from './land';
import { chance } from './noise';
import type { Plant } from './plants';
import type { Road } from './roadNet';
import { coast, freshWater, inRegion, toLake, townAt } from './shape';

export type Crop = 'wheat' | 'corn' | 'cabbage' | 'sunflower' | 'soil';
/** A field of a farmer. */
export interface Field extends Point {
  w: number;
  d: number;
  yaw: number;
  crop: Crop;
}
/** The wall around the old town: a ring with gaps for the gates. */
export const TOWN_WALL = { x: 930, z: -760, radius: 132, thick: 0.9, height: 5.2 };
export interface Gate extends Point {
  /** The angle on the ring, and half of the gap there. */
  angle: number;
  half: number;
}
/** A paved square between houses. */
export interface Square extends Point {
  w: number;
  d: number;
  kind: 'paving' | 'grass';
  round?: boolean;
}
export interface Country {
  buildings: Building[];
  props: Prop[];
  trees: Plant[];
  fields: Field[];
  gates: Gate[];
  squares: Square[];
  /** Where the police of the new city and other things that jobs need are. */
  statue: Point;
}

/** Four corners of a turned rectangle. */
function corners(x: number, z: number, w: number, d: number, yaw: number): Point[] {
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

interface Wish {
  kind: BuildingKind;
  w: number;
  d: number;
  h: number;
  color?: number;
  accent?: number;
  sign?: string;
  label?: string;
}
const WALLS = [0xf3e3c3, 0xe9c9a0, 0xd9e2d0, 0xf0d0c0, 0xcfe0ea, 0xf4ecd8, 0xe8d59a],
  ROOFS = [0xb5533c, 0x9a4a3a, 0x7a4436, 0x5d6b78, 0xa8643e];
const OLD_WALLS = [0xf2e6cc, 0xe8cf9f, 0xe4b98a, 0xd9c7a8, 0xc9d3b8, 0xefd9b8, 0xd8a48a],
  OLD_ROOFS = [0xa84f36, 0x934431, 0xb8603f, 0x8a4a38];

class Planner {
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

const town = (id: string) => TOWNS.find((t) => t.id === id)!;
/** The parts of a road that lie in a town, in metres from its start. */
function within(road: Road, id: string): [number, number][] {
  const parts: [number, number][] = [];
  let open = false;
  for (const p of road.points) {
    const here = townAt(p.x, p.z)?.id === id;
    if (here && open) parts[parts.length - 1][1] = p.s;
    else if (here) parts.push([p.s, p.s]);
    open = here;
  }
  return parts;
}
const between = (rng: Rng, a: number, b: number) => a + rng() * (b - a);

const cottage = (rng: Rng): Wish => ({
  kind: 'house',
  w: between(rng, 8.4, 11),
  d: between(rng, 7.6, 9),
  h: rng() < 0.45 ? 6.2 : 3.3,
});

/** Houses along all roads that pass the village; `first` are the ones that must be there, so they choose first. */
function village(p: Planner, id: string, roads: string[], first: Wish[], more = cottage) {
  const rows = roads.flatMap((name, i) => {
    const road = p.road(name);
    return within(road, id).flatMap(([from, to]) =>
      ([1, -1] as const).map((side) => ({ road, from: from + 11 + i, to: to - 2, side })),
    );
  });
  for (const [i, wish] of first.entries())
    for (let k = 0; k < rows.length * 2; k++) {
      const { road, from, to, side } = rows[(i + k) % rows.length],
        // Somewhere in the row, and in the second round anywhere
        start = k < rows.length ? from + p.rng() * (to - from) * 0.5 : from,
        once = [wish];
      if (!p.along(road, start, to, side, between(p.rng, 4, 5.5), 0, () => once.shift())) break;
    }
  for (const { road, from, to, side } of rows) {
    if (side > 0) p.lamps(road, from - 3, to - 2, 27);
    p.along(road, from, to, side, between(p.rng, 4, 5.5), between(p.rng, 6, 9), () => more(p.rng));
  }
  const { at, half } = town(id);
  p.gardens(...at, half[0] - 4, half[1] - 4, Math.round((half[0] * half[1]) / 90), 0.15);
}

function oldTown(p: Planner): Gate[] {
  const { x, z, radius } = TOWN_WALL,
    { rng } = p,
    gates: Gate[] = [];
  for (const name of ['North Gate', 'South Gate', 'East Gate']) {
    const { points } = p.road(name),
      i = points.findIndex((q) => Math.hypot(q.x - x, q.z - z) < radius),
      q = points[i];
    gates.push({ x: q.x, z: q.z, angle: Math.atan2(q.x - x, q.z - z), half: 5.4 });
  }
  // The market square in the middle, with the church on one side of the lane and the town hall on the other
  p.squares.push({ x, z, w: 92, d: 92, kind: 'paving', round: true });
  const stop = { x: 930, z: -771, label: 'Market Square' };
  p.build(
    { kind: 'townHall', w: 17, d: 12, h: 9, color: 0xe9cfa0, accent: 0x9a4632, label: 'Town Hall' },
    x + 31,
    z - 4,
    -Math.PI / 2,
    // On the other end of the square, so that two rings do not lie on each other
    { ...stop, z: z + 8 },
  );
  p.build(
    { kind: 'church', w: 11, d: 22, h: 9.5, color: 0xe6ddc8, accent: 0x5d6b78, label: 'Bell Church' },
    x - 33,
    z - 4,
    Math.PI / 2,
    stop,
  );
  p.reserve(x, z, 34, 34);
  const old = (): Wish => {
    const shop = rng() < 0.22;
    return {
      kind: shop ? 'shop' : 'timber',
      w: shop ? 9 : between(rng, 6.2, 8.4),
      d: between(rng, 7.5, 9.5),
      h: shop ? 7.5 : pick([6, 8.8, 8.8, 11.4], rng),
      color: pick(OLD_WALLS, rng),
      accent: pick(OLD_ROOFS, rng),
      sign: shop ? OLD_SHOPS.shift() : undefined,
    };
  };
  for (const name of [
    'Clock Lane',
    'Baker Lane',
    'Cheese Lane',
    'Candle Lane',
    'Button Lane',
    'Crooked Lane',
    'North Gate',
    'South Gate',
    'East Gate',
  ]) {
    const road = p.road(name),
      gate = name.endsWith('Gate'),
      ringed = !gate && name !== 'Clock Lane' && name !== 'Baker Lane';
    // Only what is inside of the wall
    const from = gate ? road.points.find((q) => Math.hypot(q.x - x, q.z - z) < radius - 9)!.s : 5;
    for (const side of [1, -1] as const) p.along(road, from, road.length - 3, side, 1.5, 0.25, () => fix(old()));
    // A second row behind the first, between gardens
    if (ringed)
      for (const side of [1, -1] as const) p.along(road, 8, road.length - 6, side, 14.5, 3.4, () => fix(old()));
    if (ringed) p.lamps(road, 12, road.length - 8, 30);
    else p.lamps(road, from + 4, road.length - 4, 26);
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * 6.28 + 0.3;
    if (i % 2) p.prop('bench', x + Math.sin(a) * 12, z + Math.cos(a) * 12, a);
    else p.prop('crate', x + Math.sin(a) * 15, z + Math.cos(a) * 15);
  }
  for (let i = 0; i < 190; i++) {
    const a = rng() * 6.28,
      r = between(rng, 47, radius - 6);
    p.tree(x + Math.sin(a) * r, z + Math.cos(a) * r, rng() < 0.4 ? 'bush' : 'broad', between(rng, 0.7, 1.1));
  }
  return gates;
}
const OLD_SHOPS = [
  'YE OLDE SOCKS',
  'CANDLES & CO',
  'THE GRUMPY BAKER',
  'CROOKED CLOCKS',
  'KNIGHT TIME',
  'PIE & SWORD',
  'WITCH HAZEL TEA',
  'DRAGON WASH',
  'HATS OFF',
  'CHEESE CASTLE',
  'THE LAZY ANVIL',
  'POTION OCEAN',
];
/** A shop without a name becomes a house. */
const fix = (w: Wish): Wish => (w.kind === 'shop' && !w.sign ? { ...w, kind: 'timber' } : w);

const NEW_SHOPS = [
  'MEGA NOODLE',
  'LASER HAIR',
  'HOVER SHOES',
  'PIXEL PIZZA',
  'CLOUD COFFEE',
  'ROBO PETS',
  'ZERO GRAVITY',
  'GIGA GUMMIES',
  'TELE-PORT-A-POTTY',
  'MOON RENTALS',
  'BUBBLE TEA LAB',
  'SPEEDY SPECS',
];
/**
 * The blocks of Tootopolis from north to south. S skyscrapers, T the tallest tower of the island, O offices,
 * P park, H shops and houses.
 */
const NEW_MAP = ['OSSH', 'STPS', 'HSOO'];
const GLASS = [0x9fc4d8, 0xbcd3dd, 0x8fb0c4, 0xcfd8dc, 0xa9c9bd, 0xd9c9a8];
function newCity(p: Planner): Point {
  const { rng } = p;
  let statue: Point = { x: 0, z: 0 };
  // One block: straight walls all around, and everything stands along them.
  for (const [row, line] of NEW_MAP.entries())
    for (const [column, kind] of [...line].entries()) {
      const x = (NEW_COLUMNS[column] + NEW_COLUMNS[column + 1]) / 2,
        z = (NEW_ROWS[row] + NEW_ROWS[row + 1]) / 2,
        half = (NEW_COLUMNS[1] - NEW_COLUMNS[0]) / 2 - HALF_WIDTH.street;
      p.squares.push({ x, z, w: half * 2, d: half * 2, kind: 'paving' });
      if (kind === 'P' || kind === 'H') p.squares.push({ x, z, w: half * 2 - 9, d: half * 2 - 9, kind: 'grass' });
      const wall = half - 5.5;
      /** A building at one side of the block: 0 south, 1 east, 2 north, 3 west. */
      const at = (side: number, along: number, wish: Wish) => {
        const yaw = (side * Math.PI) / 2,
          out = wall - wish.d / 2,
          px = x + Math.sin(yaw) * out + Math.cos(yaw) * along,
          pz = z + Math.cos(yaw) * out - Math.sin(yaw) * along,
          lane = half + HALF_WIDTH.street - 3.4,
          sx = x + Math.sin(yaw) * lane + Math.cos(yaw) * along,
          sz = z + Math.cos(yaw) * lane - Math.sin(yaw) * along;
        const road = land.roads.near(sx, sz)?.road;
        if (p.free(px, pz, wish.w, wish.d, yaw, 3))
          p.build(wish, px, pz, yaw, { x: sx, z: sz, label: `${Math.round(Math.abs(along) + 60)} ${road?.name}` });
      };
      const glass = (w: number, d: number, h: number): Wish => ({
        kind: 'skyscraper',
        w,
        d,
        h,
        color: pick(GLASS, rng),
        accent: pick([0x39434d, 0x6a4c3c, 0x2d4c5c, 0xe8e4da], rng),
      });
      const shop = (): Wish => ({
        kind: 'shop',
        w: 14,
        d: 12,
        h: pick([4, 7.5, 10.5], rng),
        color: pick(WALLS, rng),
        sign: NEW_SHOPS.shift() ?? 'TOOT!',
      });
      if (kind === 'T') {
        at(0, 0, { kind: 'skyscraper', w: 40, d: 40, h: 168, color: 0x8fc0d8, accent: 0xe0b050, label: 'Toot Tower' });
        for (const [s, a] of [
          [1, -30],
          [1, 30],
          [3, -30],
          [3, 30],
        ])
          at(s, a, glass(24, 20, between(rng, 36, 58)));
      } else if (kind === 'S')
        for (const [s, a] of [
          [0, -28],
          [1, 26],
          [2, 28],
          [3, -26],
        ])
          at(s, a, glass(between(rng, 24, 31), between(rng, 24, 30), between(rng, 48, 118)));
      else if (kind === 'O') {
        for (const s of [0, 1, 2, 3]) {
          at(s, -27, { kind: 'tower', w: 24, d: 20, h: pick([19.2, 25.6, 32], rng), color: pick(WALLS, rng) });
          if (s % 2) at(s, 0, shop());
        }
      } else if (kind === 'H') {
        for (const s of [0, 1, 2, 3])
          for (let i = -2; i <= 2; i++)
            at(s, i * 17.5, s % 2 && i % 2 ? shop() : { kind: 'house', w: 11, d: 9, h: pick([6.2, 6.2, 3.3], rng) });
        p.gardens(x, z, 26, 26, 24, 0.2);
      } else {
        statue = { x, z };
        p.build({ kind: 'statue', w: 12, d: 12, h: 15, label: 'The Golden Duck' }, x, z, 0, {
          x,
          z: z + half + 3.6,
          label: 'Duck Park',
        });
        for (let i = 0; i < 46; i++)
          p.tree(x + (rng() * 2 - 1) * 44, z + (rng() * 2 - 1) * 44, rng() < 0.3 ? 'bush' : 'broad');
        for (let i = 0; i < 8; i++)
          p.prop('bench', x + Math.sin(i * 0.785) * 13, z + Math.cos(i * 0.785) * 13, i * 0.785);
      }
      // Trees along the pavement
      for (const s of [0, 1, 2, 3])
        for (let a = -42; a <= 42; a += 14) {
          const yaw = (s * Math.PI) / 2,
            out = half - 3.4;
          if (rng() < 0.6)
            p.tree(
              x + Math.sin(yaw) * out + Math.cos(yaw) * a,
              z + Math.cos(yaw) * out - Math.sin(yaw) * a,
              'broad',
              0.72,
              1.2,
            );
          else if (rng() < 0.3)
            p.prop(
              pick(['bin', 'bench', 'mailbox', 'hydrant'] as const, rng),
              x + Math.sin(yaw) * (out - 0.6) + Math.cos(yaw) * a,
              z + Math.cos(yaw) * (out - 0.6) - Math.sin(yaw) * a,
              yaw,
            );
        }
    }
  for (const road of land.roads.roads) if (road.kind === 'street') p.lamps(road, 24, road.length - 14, 36, true);
  return statue;
}

/** Fields where the land around a village is flat and nobody has built anything. */
function farms(p: Planner) {
  const crops: Crop[] = ['wheat', 'corn', 'cabbage', 'sunflower', 'soil', 'wheat'];
  for (const [id, turn, reach] of [
    ['cabbage', 0.12, 300],
    ['pondside', -0.2, 260],
    ['windmill', 0.3, 260],
    ['oldTown', 0.05, 330],
  ] as const) {
    const { at } = town(id),
      c = Math.cos(turn),
      s = Math.sin(turn),
      w = 62,
      d = 46;
    for (let i = -6; i <= 6; i++)
      for (let j = -7; j <= 7; j++) {
        const a = i * (w + 5),
          b = j * (d + 5);
        if (Math.hypot(a, b) > reach || chance(i + at[0], j + at[1], 77) > 0.72) continue;
        const x = at[0] + a * c + b * s,
          z = at[1] - a * s + b * c;
        const spots = corners(x, z, w, d, turn);
        if (
          [...spots, { x, z }].some(
            (q) =>
              townAt(q.x, q.z) || coast(q.x, q.z) < 45 || toLake(q.x, q.z) < 14 || inRegion('plain', q.x, q.z) < 0.9,
          )
        )
          continue;
        const heights = spots.map((q) => land.drawn(q.x, q.z));
        if (Math.max(...heights) - Math.min(...heights) > 7 || !p.free(x, z, w, d, turn, 5)) continue;
        p.reserve(x, z, w, d, turn);
        p.fields.push({ x, z, w, d, yaw: turn, crop: crops[Math.floor(chance(i, j, 78 + at[0]) * crops.length)] });
      }
  }
}

const inside = (q: Point[], x: number, z: number) => {
  for (let i = 0; i < 4; i++) {
    const a = q[i],
      b = q[(i + 1) % 4];
    if ((b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x) < 0) return false;
  }
  return true;
};

function makeCountry(): Country & { taken: (x: number, z: number) => boolean } {
  const p = new Planner(makeRng(77));
  const statue = newCity(p),
    gates = oldTown(p);
  const barn: Wish = { kind: 'barn', w: 13, d: 17, h: 5.5, color: 0xa8402f, accent: 0x5a5550 };
  village(
    p,
    'cabbage',
    ['Cabbage Road', 'Sheep Road', 'Mushroom Road'],
    [
      { kind: 'church', w: 8.5, d: 16, h: 6.5, color: 0xf0eadc, accent: 0x8a4a38, label: 'Cabbage Chapel' },
      { kind: 'shop', w: 11, d: 10, h: 7.5, sign: 'CABBAGES!', label: 'The Cabbage Shop' },
      barn,
      { kind: 'shop', w: 10, d: 9, h: 4, sign: 'EGGS & LEGS' },
      { ...barn, color: 0x8a5a3c },
    ],
  );
  village(
    p,
    'pondside',
    ['Duck Road', 'Lake Road', 'River Road'],
    [
      { kind: 'shop', w: 12, d: 10, h: 7.5, sign: 'THE WET DUCK', label: 'The Wet Duck' },
      { kind: 'shop', w: 10, d: 9, h: 4, sign: 'BAIT & CAKE' },
      { ...barn, color: 0x4f7a8a },
    ],
  );
  const { at: mill } = town('windmill');
  for (const [x, z] of [
    [mill[0] + 52, mill[1] - 34],
    [mill[0] - 48, mill[1] - 46],
    [mill[0] + 56, mill[1] + 40],
  ])
    if (p.free(x, z, 9, 9, 0, 6))
      p.build(
        { kind: 'windmill', w: 8, d: 8, h: 13, color: 0xf4efe2, accent: 0x7a4436, label: 'The Big Windmill' },
        x,
        z,
        Math.PI + 0.5,
        {
          x: mill[0],
          z: mill[1],
          label: 'Windmill End',
        },
      );
  village(
    p,
    'windmill',
    ['Mill Road', 'Coast Road', 'Cactus Road'],
    [barn, { kind: 'shop', w: 11, d: 9, h: 4, sign: 'FLOUR POWER' }],
  );
  village(
    p,
    'dusty',
    ['Hot Tyre Speedway', 'Canyon Bridge'],
    [
      {
        kind: 'diner',
        w: 18,
        d: 10,
        h: 4.4,
        color: 0xd8dde0,
        accent: 0xd9413a,
        sign: 'DUSTY SPOON',
        label: 'The Dusty Spoon',
      },
      {
        kind: 'fuel',
        w: 16,
        d: 12,
        h: 5.2,
        color: 0xf2efe6,
        accent: 0xe0803a,
        sign: 'GLUG GLUG',
        label: 'Glug Glug Fuel',
      },
    ],
    () => ({
      kind: 'house',
      w: 11,
      d: 8,
      h: 3.3,
      color: pick([0xe6c08a, 0xd9a878, 0xf0dcb4], p.rng),
      accent: 0x9a5a3a,
    }),
  );
  village(
    p,
    'alp',
    ['Yodel Climb', 'Muffin Pass', 'Summit Track'],
    [
      {
        kind: 'chalet',
        w: 15,
        d: 11,
        h: 6,
        color: 0x9a6a42,
        accent: 0x5a4a42,
        sign: 'YODEL HUT',
        label: 'The Yodel Hut',
      },
    ],
    () => ({
      kind: 'chalet',
      w: between(p.rng, 8.5, 10),
      d: 8.5,
      h: 5.4,
      color: pick([0x9a6a42, 0x86583a, 0xa97a50], p.rng),
      accent: 0x5a4a42,
    }),
  );
  farms(p);
  const crops = p.fields.map((f) => corners(f.x, f.z, f.w + 3, f.d + 3, f.yaw));
  return {
    buildings: p.buildings,
    props: p.props,
    trees: p.trees,
    fields: p.fields,
    squares: p.squares,
    gates,
    statue,
    taken: (x, z) => crops.some((q) => Math.abs(q[0].x - x) < 90 && Math.abs(q[0].z - z) < 90 && inside(q, x, z)),
  };
}
let country: ReturnType<typeof makeCountry> | undefined;
/** All that people have built on the big island. Always the same. */
export const planCountry = () => (country ??= makeCountry());
