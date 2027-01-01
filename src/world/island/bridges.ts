import * as THREE from 'three';
import { Batch } from '../../graphics/batch';
import { surface } from '../../graphics/textures';
import type { Collider } from '../colliders';
import { metal } from '../materials';
import { land, type RoadPoint } from '../plan';
import { beam, type Station, stations, sweep } from './sweep';

/** What a bridge is built of. */
type Style = 'arch' | 'cables' | 'towers' | 'stone' | 'wood';
interface Bridge {
  style: Style;
  line: Station[];
  half: number;
}
/** The three ways out of the city are landmarks, so each looks different. */
const STYLES: Record<string, Style> = {
  'North Bridge': 'arch',
  'East Bridge': 'cables',
  'West Bridge': 'towers',
  'Canyon Bridge': 'wood',
};
const RAIL = 0.45;
/** Where the two gates of a bridge with towers stand, as parts of its length. */
const GATES = [0.24, 0.76];

export function findBridges(): Bridge[] {
  const all: Bridge[] = [];
  const { roads, rails } = land.roads;
  for (const road of rails ? [...roads, rails.track] : roads) {
    let part: RoadPoint[] = [];
    road.points.forEach((p, i) => {
      const before = road.points[i - 1]?.over === 'bridge';
      if (p.over === 'bridge' || before) part.push(p);
      if (part.length && p.over !== 'bridge') {
        const line = stations(part),
          long = line[line.length - 1].s - line[0].s;
        // A short piece of a road with a famous bridge crosses a river.
        all.push({ line, half: road.half, style: long > 90 ? (STYLES[road.name] ?? 'stone') : 'stone' });
        part = [];
      }
    });
  }
  return all;
}

const RED = 0xb8402e,
  BLUE = 0x3f77ad,
  CREAM = 0xe9e2d0,
  STONE = 0xb7a88f,
  WOOD = 0x8a6242;

/** A straight piece from one point to another. */
function rod(b: Batch, hex: number, from: THREE.Vector3, to: THREE.Vector3, w: number, h = w) {
  const d = to.clone().sub(from),
    g = new THREE.BoxGeometry(w, h, d.length()),
    m = new THREE.Matrix4().lookAt(to, from, new THREE.Vector3(0, 1, 0));
  g.applyMatrix4(m).translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
  b.add(g, hex);
}
const spot = (s: Station, r: number, up: number) => new THREE.Vector3(s.x + s.rx * r, s.y + up, s.z + s.rz * r);
/** A place between two stations, `s` metres along the road. */
function along(line: Station[], s: number): Station {
  const i = Math.max(
      1,
      line.findIndex((p) => p.s >= s),
    ),
    a = line[i - 1],
    b = line[i],
    t = (s - a.s) / (b.s - a.s),
    mix = (p: number, q: number) => p + (q - p) * t;
  return { x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z), s, rx: mix(a.rx, b.rx), rz: mix(a.rz, b.rz) };
}

/** How much further than the edge of the deck the legs of a wooden bridge stand at their feet, for each metre of height. */
const SPREAD = 0.12;
/** Between a leg and the edge of a road below, in metres. */
const CLEAR = 1.5;

/** Whether what stands here, `reach` metres to both sides, is in the way of a road below. */
function inTheWay(p: Station, reach: number) {
  for (let r = -reach; r <= reach; r += 1) {
    const road = land.roads.near(p.x + p.rx * r, p.z + p.rz * r, CLEAR);
    // The bridge's own road begins on the ground as well, but not below the deck.
    if (road && road.y < p.y - 3) return true;
  }
  return false;
}
/** Where a bridge stands on the ground: evenly, but a support moves aside from a road below, or is left out. */
export function supports({ style, line, half }: Bridge): Station[] {
  const from = line[0].s,
    long = line[line.length - 1].s - from,
    stone = style === 'stone',
    count = Math.max(1, Math.round(long / (style === 'wood' ? 13 : stone ? 16 : 28))),
    all: Station[] = [];
  for (let k = stone ? 0 : 1; k < count + (stone ? 1 : 0); k++) {
    const place = (move: number) => along(line, from + Math.min(0.9999 * long, Math.max(0, (long * k) / count + move))),
      free = (p: Station) => {
        const high = p.y - land.open(p.x, p.z);
        return !inTheWay(p, half + RAIL + (style === 'wood' ? high * SPREAD : 0));
      };
    for (let move = 0; move <= long / count; move++) {
      const p = [place(move), place(-move)].find(free);
      if (!p) continue;
      // Two that were moved to the same side of the road are one.
      if (!all.length || p.s - all[all.length - 1].s > 3) all.push(p);
      break;
    }
  }
  return all;
}

function build(bridge: Bridge, solid: Batch, steel: Batch) {
  const { style, line, half } = bridge;
  const edge = half + RAIL,
    from = line[0].s,
    long = line[line.length - 1].s - from,
    at = (t: number) => along(line, from + long * Math.min(0.9999, Math.max(0, t)));
  const color = { arch: RED, cables: BLUE, towers: CREAM, stone: STONE, wood: WOOD }[style];

  // The deck
  if (style === 'stone') {
    solid.shape(sweep(line, beam(0, -0.75, half * 2 + 1.6, 0.8), STONE, 3.2, true));
    for (const s of [-1, 1]) {
      solid.shape(sweep(line, beam(s * edge, -0.1, 0.5, 1), 0xc3b59c, 3.2, true));
      solid.shape(sweep(line, beam(s * edge, 0.9, 0.7, 0.16), 0xd2c6b0, 3.2, true));
    }
  } else {
    solid.shape(sweep(line, beam(0, -0.55, half * 2 + 1.7, 0.58), style === 'wood' ? 0x7a5638 : 0x9b978f, 6.4, true));
    for (const s of [-1, 1]) {
      steel.shape(sweep(line, beam(s * edge, -1.15, 0.35, 1.2), color, 6.4, true));
      steel.shape(sweep(line, beam(s * edge, 0.98, 0.2, 0.12), color, 6.4, true));
      steel.shape(sweep(line, beam(s * edge, 0.52, 0.09, 0.09), color, 6.4, true));
      for (let d = 1; d < long; d += 2.4) {
        const p = along(line, from + d);
        rod(steel, color, spot(p, s * edge, 0), spot(p, s * edge, 1), 0.12);
      }
    }
    for (let d = 3; d < long; d += 6) {
      const p = along(line, from + d);
      rod(steel, color, spot(p, -edge, -0.85), spot(p, edge, -0.85), 0.3, 0.5);
    }
  }

  // What it stands on
  for (const p of supports(bridge)) {
    const foot = land.open(p.x, p.z) - 2.5,
      yaw = Math.atan2(-p.rz, p.rx);
    const high = p.y - 0.6 - foot;
    if (style === 'wood') {
      for (const s of [-1, 1]) {
        rod(solid, WOOD, spot(p, s * edge * 0.9, -0.6), spot(p, s * (edge + high * SPREAD), -0.6 - high), 0.45);
        rod(solid, 0x755034, spot(p, s * edge * 0.9, -0.8), spot(p, -s * edge, -0.6 - high * 0.6), 0.25);
      }
      rod(solid, 0x755034, spot(p, -edge, -0.8 - high * 0.5), spot(p, edge, -0.8 - high * 0.5), 0.3);
    } else
      solid
        .origin(p.x, 0, p.z, yaw)
        .wall(style === 'stone' ? STONE : 0xa7a298, half * 2 + 0.6, high, 1.7, 0, foot, 0, 3.2);
    solid.origin(0, 0, 0);
  }

  if (style === 'arch') {
    // Two bows over the road, and the rods on which the deck hangs
    const rise = 15,
      bow = (t: number) => -1 + (rise + 1) * (1 - (2 * t - 1) ** 2),
      n = 26;
    for (const s of [-1, 1]) {
      for (let i = 0; i < n; i++)
        rod(
          steel,
          RED,
          spot(at(i / n), s * (edge + 0.5), bow(i / n)),
          spot(at((i + 1) / n), s * (edge + 0.5), bow((i + 1) / n)),
          0.75,
          0.95,
        );
      for (let i = 2; i < n - 1; i += 2)
        rod(steel, 0xd8cfc4, spot(at(i / n), s * (edge + 0.5), bow(i / n)), spot(at(i / n), s * (edge + 0.5), 0), 0.13);
    }
    for (let i = 7; i <= n - 7; i += 2)
      rod(steel, RED, spot(at(i / n), -edge - 0.5, bow(i / n)), spot(at(i / n), edge + 0.5, bow(i / n)), 0.35);
  } else if (style === 'cables') {
    // One mast on each side of the middle, with a fan of cables
    const p = at(0.5),
      top = 27;
    for (const s of [-1, 1]) {
      rod(solid, CREAM, spot(p, s * (edge + 0.8), -p.y - 6), spot(p, s * (edge + 0.2), 14), 1.5, 1.7);
      rod(solid, CREAM, spot(p, s * (edge + 0.2), 14), spot(p, s * 0.7, top), 1.2, 1.4);
      for (let i = 1; i <= 8; i++)
        for (const way of [-1, 1])
          rod(
            steel,
            0xf2f0ea,
            spot(p, s * (1 + (8 - i) * 0.35), top - 1 - (8 - i) * 1.2),
            spot(at(0.5 + (way * i) / 17), s * (edge + 0.1), 0.2),
            0.13,
          );
    }
    rod(solid, CREAM, spot(p, -edge - 0.3, 13.4), spot(p, edge + 0.3, 13.4), 1, 1);
  } else if (style === 'towers') {
    // Two gates, with ropes that swing from one to the other
    const gates = GATES,
      top = 17;
    for (const t of gates) {
      const p = at(t);
      for (const s of [-1, 1]) {
        rod(solid, CREAM, spot(p, s * (edge + 0.7), -p.y - 6), spot(p, s * (edge + 0.7), top), 1.5, 1.8);
        rod(solid, 0xd0563c, spot(p, s * (edge + 0.7), top), spot(p, s * (edge + 0.7), top + 0.7), 1.9, 2.2);
      }
      for (const h of [8.5, 14.5]) rod(solid, CREAM, spot(p, -edge - 0.7, h), spot(p, edge + 0.7, h), 1, 1.2);
    }
    const rope = (t: number) => {
      const u = t < gates[0] ? 1 - t / gates[0] : t > gates[1] ? (t - gates[1]) / (1 - gates[1]) : 0;
      if (u) return top - u * (top - 0.6) * (1.3 - 0.3 * u);
      const v = (2 * (t - gates[0])) / (gates[1] - gates[0]) - 1;
      return 2.6 + (top - 2.6) * v * v;
    };
    const n = 40;
    for (const s of [-1, 1])
      for (let i = 0; i < n; i++) {
        const a = i / n,
          b = (i + 1) / n;
        rod(steel, 0xd0563c, spot(at(a), s * (edge + 0.6), rope(a)), spot(at(b), s * (edge + 0.6), rope(b)), 0.32);
        if (i % 2 && rope(a) > 1.4)
          rod(steel, 0xe8e2d6, spot(at(a), s * (edge + 0.6), rope(a)), spot(at(a), s * (edge + 0.5), 0), 0.1);
      }
  }
}

export function makeBridges(): THREE.Object3D[] {
  const all: THREE.Object3D[] = [];
  for (const bridge of findBridges()) {
    const solid = new Batch(),
      steel = new Batch();
    build(bridge, solid, steel);
    all.push(solid.mesh(surface(bridge.style === 'wood' ? 'bark' : 'stucco'))!);
    const m = steel.mesh(metal);
    if (m) all.push(m);
  }
  return all;
}
/** The railings: they only stop somebody who is on the bridge, not who drives below it. */
export function bridgeWalls(): Collider[] {
  return findBridges().flatMap(({ line, half }) =>
    line.slice(1).flatMap((b, i) => {
      const a = line[i],
        low = Math.min(a.y, b.y) - 1.5;
      return [-1, 1].map((s) => {
        const r = s * (half + RAIL);
        return wallBetween(a.x + a.rx * r, a.z + a.rz * r, b.x + b.rx * r, b.z + b.rz * r, 0.25, low, low + 5);
      });
    }),
  );
}
/** What bridges stand on. It stops who drives below, on land or through shallow water, and is not felt on the deck. */
export function bridgePiers(): Collider[] {
  return findBridges().flatMap((bridge) => {
    const { style, half, line } = bridge,
      edge = half + RAIL,
      /** From one side to the other, both measured from the middle of the road. */
      leg = (p: Station, from: number, to: number, r: number): Collider[] => {
        const foot = land.open(p.x, p.z),
          top = p.y - 1.6;
        // Where nobody fits below the deck there is nothing to run into.
        if (top - foot < 0.8) return [];
        return [wallBetween(p.x + p.rx * from, p.z + p.rz * from, p.x + p.rx * to, p.z + p.rz * to, r, foot - 3, top)];
      },
      both = (p: Station, from: number, to: number, r: number) => [-1, 1].flatMap((s) => leg(p, s * from, s * to, r)),
      /** The legs of a wooden bridge lean outwards, so they are solid in pieces, each where it is drawn. */
      leaning = (p: Station): Collider[] => {
        const high = p.y - 0.6 - (land.open(p.x, p.z) - 2.5),
          pieces = Math.ceil(high / 3),
          out = (k: number) => edge * 0.9 + (edge * 0.1 + high * SPREAD) * (k / pieces);
        return Array.from({ length: pieces }, (_, k) => k).flatMap((k) =>
          [-1, 1].map((s) => {
            const [a, b] = [s * out(k), s * out(k + 1)],
              top = p.y - 0.6 - (high * k) / pieces;
            return wallBetween(
              p.x + p.rx * a,
              p.z + p.rz * a,
              p.x + p.rx * b,
              p.z + p.rz * b,
              0.25,
              top - high / pieces,
              Math.min(top, p.y - 1.6),
            );
          }),
        );
      },
      at = (t: number) => along(line, line[0].s + (line[line.length - 1].s - line[0].s) * t),
      masts = { cables: [0.5], towers: GATES, arch: [], stone: [], wood: [] }[style];
    return [
      ...supports(bridge).flatMap((p) => (style === 'wood' ? leaning(p) : leg(p, -half, half, 0.85))),
      ...masts.flatMap((t) => both(at(t), edge + 0.6, edge + 0.8, 0.8)),
    ];
  });
}
/** Something long and thin that stands between two points. */
export function wallBetween(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  r: number,
  low?: number,
  high?: number,
): Collider {
  return {
    x: (ax + bx) / 2,
    z: (az + bz) / 2,
    hw: Math.abs(bx - ax) / 2 + r,
    hd: Math.abs(bz - az) / 2 + r,
    r,
    to: [(bx - ax) / 2, (bz - az) / 2],
    low,
    high,
  };
}
