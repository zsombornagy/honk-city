import { lerp } from '../../../core/math';
import { ford, freshWater, HONK_CITY, inRegion, wildHeight } from '../nature';
import { onTarmac } from './airport';
import type { RoadKind } from './drawing';
import { smoothstep } from './noise';
import { RoadNet } from './roadNet';
import { SEA } from './shape';
import { onField } from './stadium';

/** The ground is drawn as triangles with corners so many metres apart. The wheels feel the same triangles. */
export const GRID = 4;
/** The drawn land lies this much lower under a road, so that it never shows through the asphalt. */
const DIP = 0.2;
/** Height of a tunnel, and how far below a bridge somebody still counts as on it. */
export const TUNNEL_HEIGHT = 6.4;
/** The outside of a tunnel, where the mountain does not cover it: a round roof on walls. Half its width, the walls, and how much the roof rises over them. */
export const SHELL = { half: 7.4, walls: 3.4, up: 5.1 };
/**
 * How high the roof of a tunnel is over its road, so many metres from the middle. At the sides a little higher than it looks: whoever
 * stands on the roof must never count as being inside.
 */
const roof = (d: number) =>
  Math.max(TUNNEL_HEIGHT + 0.6, SHELL.walls + SHELL.up * Math.sqrt(Math.max(0, 1 - (d / SHELL.half) ** 2)));

export type GroundKind = 'road' | 'dirt' | 'grass' | 'sand' | 'snow' | 'water' | 'ford';
/** Wheels find firm gravel so many metres below the water of a river. What one sees of its bed is deeper and in the dark. */
export const GRAVEL = 0.55;
/** Metres beside a bridge where the water is still as deep as below it. */
const UNDER_BRIDGE = 6,
  /** So much room between the water and a bridge is enough for the highest car. */
  HEADROOM = 4.6;
export const SNOW_LINE = 165;

/** The big land around Honk City: heights and what the ground is made of. */
export class Land {
  readonly roads = new RoadNet();
  private corners = new Map<number, number>();
  /** Corners from before; those nobody asks for again are forgotten. */
  private older = new Map<number, number>();

  /** Height of a corner of the drawn ground, by its number east and south. */
  corner(i: number, j: number): number {
    const key = (i + 5000) * 20000 + j + 5000;
    let known = this.corners.get(key);
    if (known !== undefined) return known;
    if (this.corners.size > 100_000) {
      // Never everything at once: the ground around the car would have to be worked out again in one frame.
      this.older = this.corners;
      this.corners = new Map();
    }
    known = this.older.get(key);
    if (known !== undefined) {
      this.corners.set(key, known);
      return known;
    }
    const x = i * GRID,
      z = j * GRID,
      { y, edge } = this.roads.shape(x, z, () => wildHeight(x, z)),
      h = y - DIP * smoothstep(3.4, 1, edge);
    this.corners.set(key, h);
    return h;
  }
  /** The land with the roads cut into it, and how far the next road is. For the view from far away. */
  rough(x: number, z: number) {
    return this.roads.shape(x, z, () => wildHeight(x, z));
  }
  /** The ground as it is drawn, without roads on top. */
  drawn(x: number, z: number): number {
    const u = x / GRID,
      v = z / GRID,
      i = Math.floor(u),
      j = Math.floor(v),
      a = u - i,
      b = v - j,
      nw = this.corner(i, j),
      se = this.corner(i + 1, j + 1);
    // Two triangles per square, divided from the north-west to the south-east
    if (a > b) {
      const ne = this.corner(i + 1, j);
      return nw + (ne - nw) * a + (se - ne) * b;
    }
    const sw = this.corner(i, j + 1);
    return nw + (sw - nw) * b + (se - sw) * a;
  }
  /**
   * Height of the water that wheels can cross here. Below a low bridge it stays deep: over the river there are two metres between the gravel and the deck, and a car
   * that waded there would touch the road above, its railings and its piers.
   */
  private shallow(x: number, z: number): number | undefined {
    const level = ford(x, z);
    if (level === undefined) return undefined;
    return this.lowBridge(x, z, level) ? undefined : level;
  }
  /** Whether a bridge is so close and so low over this water that a car would touch it. */
  lowBridge(x: number, z: number, level: number): boolean {
    const over = this.roads.overAt(x, z, UNDER_BRIDGE);
    return over?.over === 'bridge' && over.y - level < HEADROOM;
  }
  /** The ground without roads, as wheels feel it: in a river they do not sink to its bed. */
  private firm(x: number, z: number): number {
    const h = this.drawn(x, z),
      river = this.shallow(x, z);
    return river === undefined ? h : Math.max(h, river - GRAVEL);
  }
  /** Ground and roads, but neither bridges nor tunnels. */
  open(x: number, z: number): number {
    const place = this.roads.near(x, z, 3);
    if (!place) return this.firm(x, z);
    const edge = place.d - place.road.half;
    return edge <= 0.6 ? place.y : lerp(place.y, this.firm(x, z), smoothstep(0.6, 3, edge));
  }
  /** Where a wheel stands that is at the height `y` at the moment: on the bridge or under it, in the tunnel or above. */
  height(x: number, z: number, y = 1e4): number {
    const over = this.roads.overAt(x, z, 0.6);
    if (!over) return this.open(x, z);
    // At both ends the mountain is lower than the tunnel. Up there one drives over the roof, and does not fall through the ground.
    if (over.over === 'tunnel')
      return y < over.y + TUNNEL_HEIGHT ? over.y : Math.max(this.open(x, z), over.y + roof(over.d));
    return y > over.y - 2.2 ? over.y : this.open(x, z);
  }
  surface(x: number, z: number, y = 1e4): GroundKind {
    const paved = (kind: RoadKind) => (kind === 'dirt' ? 'dirt' : 'road');
    const over = this.roads.overAt(x, z, 0.6);
    if (over && Math.abs(y - over.y) < 3) return paved(over.road.kind);
    const road = this.roads.near(x, z, 0.8);
    if (road) return paved(road.road.kind);
    if (HONK_CITY && (onTarmac(x, z) || onField(x, z))) return 'road';
    const h = this.drawn(x, z);
    // First of all: near its mouth the bed of the river is lower than the sea.
    const river = this.shallow(x, z);
    if (river !== undefined && h < river - 0.3) return 'ford';
    if (h < SEA - 0.4) return 'water';
    if (h < (freshWater(x, z) ?? -99) - 0.4) return 'water';
    if (h > SNOW_LINE) return 'snow';
    return h < 0.6 || inRegion('desert', x, z) > 0.5 ? 'sand' : 'grass';
  }
}
export const land = new Land();
