import type { Point } from '../grid';
import { AIRPORT } from './drawing';
import type { Stand } from './places';

/** A rectangle on the ground, along x and z. */
export interface Tarmac extends Point {
  w: number;
  d: number;
}
const { at, half, y } = AIRPORT,
  [ax, az] = at;
/** Where planes start and land. It runs from west to east. */
export const RUNWAY: Tarmac = { x: ax - 10, z: az + 30, w: 460, d: 24 };
/** All asphalt of the airport: the runway, the way to it, and the place in front of the houses. */
export const TARMAC: Tarmac[] = [
  RUNWAY,
  { x: ax + 50, z: az + 11, w: 16, d: 16 },
  { x: ax + 60, z: az - 21, w: 130, d: 48 },
];
const on = ({ x, z, w, d }: Tarmac, px: number, pz: number, margin: number) =>
  Math.abs(px - x) < w / 2 + margin && Math.abs(pz - z) < d / 2 + margin;
export const onTarmac = (x: number, z: number, margin = 0) => TARMAC.some((t) => on(t, x, z, margin));
/** On the flat ground of the airport, where nothing grows but grass. */
export const inAirport = (x: number, z: number) => Math.abs(x - ax) <= half[0] && Math.abs(z - az) <= half[1];

const stand = (x: number, z: number, yaw: number): Stand => ({ x, y, z, yaw });
/** The houses beside the asphalt: width, depth and height. The hangar is open to the asphalt. */
export const AIRPORT_HOUSES = {
  terminal: { x: ax + 112, z: az - 54, w: 36, d: 14, h: 7 },
  tower: { x: ax + 134, z: az - 16, w: 7, d: 7, h: 19 },
  hangar: { x: ax - 24, z: az - 20, w: 22, d: 32, h: 10 },
};
/** Here a driver becomes a pilot. */
export const BOARDING = stand(ax + 80, az - 32, 0);
/** The car stands here when its driver got out in the air: beside the ring, and not in it. */
export const CAR_PARK = stand(ax + 62, az - 32, 0);
/** The planes wait for their pilot here, side by side, in the order of `PLANES`. */
export const PARKED_PLANES = [36, 20, 3].map((at) => stand(ax + at, az - 18, Math.PI / 2));
/** The first of them, for whatever only needs to know where planes are. */
export const [PARKED_PLANE] = PARKED_PLANES;
/** Ready to go: at the west end, looking along the runway. */
export const TAKE_OFF = stand(RUNWAY.x - RUNWAY.w / 2 + 30, RUNWAY.z, Math.PI / 2);
