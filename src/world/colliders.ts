import { directionOf, type Layout } from './plan';

export interface Collider {
  x: number;
  z: number;
  hw: number;
  hd: number;
  /** Round with this radius when set. */
  r?: number;
  /** A round thing that is long: from the middle to both ends, there and back. */
  to?: readonly [x: number, z: number];
  /** A box that stands at an angle: half its real width and depth, and how it is turned. */
  turned?: { hw: number; hd: number; sin: number; cos: number };
  /**
   * Only solid between these heights: the railing of a bridge does not stop who drives below. Everything needs a `high`, or a plane
   * runs into it in the middle of the sky.
   */
  low?: number;
  high?: number;
  /** The tree, stone or rail that stands here. It does not stop a car but flies away, see `LooseThings`. */
  loose?: object;
}
/** The way out of something solid, and where its top is if it has one. */
export interface Hit {
  nx: number;
  nz: number;
  depth: number;
  top?: number;
  /** Set when it moves: how fast. */
  vx?: number;
  vz?: number;
}
const CELL = 24;
/** Half as thick, in metres, is no house but a wall, and one wall has many pieces. */
const THIN = 0.5;
/** Over its walls a house has a roof of about so many metres. Above that a plane has room. */
export const ROOF = 3;

/** Everything solid, in a coarse grid so a car only looks at its neighbourhood. */
export class Colliders {
  /** Loose things that flew away. They are not in the way until they are back. */
  readonly gone = new Set<object>();
  /** Things that move and stop everybody, such as a train: each one answers like `hit`. */
  readonly moving: ((x: number, z: number, r: number, y?: number) => Hit | undefined)[] = [];
  private cells = new Map<number, Collider[]>();
  private key = (cx: number, cz: number) => (cx + 1000) * 4000 + cz + 1000;

  add(c: Collider) {
    for (let cx = Math.floor((c.x - c.hw) / CELL); cx <= Math.floor((c.x + c.hw) / CELL); cx++)
      for (let cz = Math.floor((c.z - c.hd) / CELL); cz <= Math.floor((c.z + c.hd) / CELL); cz++) {
        const k = this.key(cx, cz);
        if (!this.cells.has(k)) this.cells.set(k, []);
        this.cells.get(k)!.push(c);
      }
  }

  /**
   * Pushes a circle out of whatever it is in; returns the push, or undefined when it is free. Who passes `knock` is not
   * stopped by loose things, and hears of each one it touches.
   */
  hit(x: number, z: number, r: number, y?: number, knock?: (thing: object) => void): Hit | undefined {
    let best: Hit | undefined;
    for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++)
      for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++)
        for (const c of this.cells.get(this.key(cx, cz)) ?? []) {
          if (c.loose && this.gone.has(c.loose)) continue;
          if (y !== undefined && ((c.low !== undefined && y < c.low) || (c.high !== undefined && y > c.high))) continue;
          let dx = x - c.x,
            dz = z - c.z,
            depth: number;
          if (c.to) {
            const [tx, tz] = c.to,
              t = Math.max(-1, Math.min(1, (dx * tx + dz * tz) / (tx * tx + tz * tz)));
            dx -= tx * t;
            dz -= tz * t;
          }
          let { hw, hd } = c;
          const { turned } = c;
          if (turned) {
            // Look at it from its own side
            [dx, dz] = [dx * turned.cos - dz * turned.sin, dx * turned.sin + dz * turned.cos];
            ({ hw, hd } = turned);
          }
          if (c.r !== undefined) {
            const d = Math.hypot(dx, dz) || 1e-6;
            depth = r + c.r - d;
            dx /= d;
            dz /= d;
          } else {
            const px = Math.max(-hw, Math.min(hw, dx)),
              pz = Math.max(-hd, Math.min(hd, dz));
            const ox = dx - px,
              oz = dz - pz,
              d = Math.hypot(ox, oz);
            if (d > 1e-6) {
              depth = r - d;
              dx = ox / d;
              dz = oz / d;
            } else {
              // Out of a thin wall to its side, also where its next piece begins. There the nearer way out would lead into that one.
              const ex = hw - Math.abs(dx) + (hd < THIN && hw > hd ? hw : 0),
                ez = hd - Math.abs(dz) + (hw < THIN && hd > hw ? hd : 0);
              depth = r + Math.min(ex, ez);
              if (ex < ez) {
                dx = Math.sign(dx) || 1;
                dz = 0;
              } else {
                dz = Math.sign(dz) || 1;
                dx = 0;
              }
            }
          }
          if (turned) [dx, dz] = [dx * turned.cos + dz * turned.sin, dz * turned.cos - dx * turned.sin];
          if (depth > 0 && knock && c.loose) {
            knock(c.loose);
            continue;
          }
          if (depth > 0 && (!best || depth > best.depth)) best = { nx: dx, nz: dz, depth, top: c.high };
        }
    for (const ask of this.moving) {
      const hit = ask(x, z, r, y);
      if (hit && (!best || hit.depth > best.depth)) best = hit;
    }
    return best;
  }
}

/** A house at any angle. */
export function turnedBox(x: number, z: number, w: number, d: number, yaw: number): Collider {
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw),
    hw = w / 2,
    hd = d / 2;
  return {
    x,
    z,
    hw: Math.abs(hw * cos) + Math.abs(hd * sin),
    hd: Math.abs(hw * sin) + Math.abs(hd * cos),
    turned: { hw, hd, sin, cos },
  };
}

export function makeColliders(layout: Layout): Colliders {
  const all = new Colliders();
  for (const b of layout.buildings) {
    const turned = directionOf(b.facing)[0] !== 0;
    all.add({ x: b.x, z: b.z, hw: (turned ? b.d : b.w) / 2, hd: (turned ? b.w : b.d) / 2, high: b.h + ROOF });
  }
  for (const t of layout.trees) all.add({ x: t.x, z: t.z, hw: 0.45, hd: 0.45, r: 0.4 * t.size, high: 3, loose: t });
  const square = layout.blocks.find((b) => b.kind === 'fountainSquare');
  if (square) all.add({ x: square.x, z: square.z, hw: 6, hd: 6, r: 6, high: 6 });
  return all;
}
