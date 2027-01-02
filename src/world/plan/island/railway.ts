import type { Point } from '../grid';
import { land } from './land';
import type { Stand } from './places';
import type { Road } from './roadNet';
import { alongTrack, onTrack, PLATFORM_HALF, STOPS, YARD_OUT } from './track';

/** From the middle of a station to where the middle of the engine stops, so that the coaches stand at the platform. */
const ENGINE_AHEAD = 24;

export interface TrainStation {
  name: string;
  icon: string;
  /** Metres along the rails: the middle of the platform, and where the engine stops. */
  s: number;
  stop: number;
  /** 1 when the platform is on the right of the rails, -1 on the left. */
  side: 1 | -1;
  /** 1 when the road is further on along the rails, -1 when the train has crossed it already. */
  toRoad: 1 | -1;
  /** What is paved for cars: the place in front of the station, and the way to the road. */
  yard: Road;
  drive: Road;
  /** The house, between the platform and the yard. `yaw` is where its front looks: at the yard. */
  house: Stand;
  /** Lamps on the platform: the bulbs. */
  lamps: Stand[];
  /** On the other side of the rails: a crane, the goods of this place, and room for what the train brings. Their `yaw` is that of the rails. */
  crane: Stand;
  stack: Stand;
  drop: Stand;
  /** Here a driver gets into the train, and finds the car again later. */
  ring: Stand;
  car: Stand;
}
/** The house of a station: from the rails to its middle, and from the middle of the platform along to it. */
const HOUSE_OUT = 9.2,
  HOUSE_ALONG = 14;
/** From the middle of the engine back to the middle of the goods waggon. */
export const WAGGON_BEHIND = 43.2;
/** From the middle of the rails to the mast of a crane, and to where goods stand beside it; along the rails from the mast to them. */
export const CRANE_OUT = 4.6;
const GOODS_OUT = 6.3,
  GOODS_ALONG = 5;
/** The platform lies between these, in metres from the middle of the rails, and so high over them. */
export const PLATFORM = { from: 1.95, to: 5.6, high: 0.55 };
/** Bulbs over the platform. */
const LAMP_HIGH = 4.3;
/** A place beside the rails: at `s` metres, and `out` metres to the right of the middle. */
export function besideTrack(track: Road, s: number, out: number): Stand {
  const { x, y, z, dx, dz } = onTrack(track, s);
  return { x: x - dz * out, y, z: z + dx * out, yaw: Math.atan2(dx, dz) };
}
/** Metres from `from` to `to` in the direction of the line, always between nothing and once around. */
export const aheadOnTrack = ({ length }: Road, from: number, to: number) => (((to - from) % length) + length) % length;

/** The slab on which a crane stands: half of its length along the rails, and from where to where it goes away from them. */
export const CRANE_SLAB = { long: 7.6, from: 2.9, to: 8.6 };
/** On the slab beside the rails. */
const lifted = (at: Stand): Stand => ({ ...at, y: at.y + 0.08 });
/** The railway with its stations, or nothing on a map without one. */
function plan() {
  const { rails } = land.roads;
  if (!rails) return undefined;
  const { track, crossings, stops, yards } = rails;
  return {
    track,
    crossings,
    /** A place on the rails, so many metres along the line. */
    at: (s: number) => onTrack(track, s),
    stations: STOPS.map(({ name, icon, side, way }, i): TrainStation => {
      const s = stops[i],
        toRoad = way < 0 ? 1 : -1,
        atCrane = (along: number, out: number) =>
          besideTrack(track, s + ENGINE_AHEAD - WAGGON_BEHIND + along, -side * out),
        beside = (along: number) => besideTrack(track, s + toRoad * along, side * (YARD_OUT + 2)),
        car = beside(14),
        house = besideTrack(track, s - toRoad * HOUSE_ALONG, side * HOUSE_OUT);
      return {
        name,
        icon,
        s,
        side,
        toRoad,
        stop: (s + ENGINE_AHEAD) % track.length,
        yard: yards[i * 2],
        drive: yards[i * 2 + 1],
        house: { ...house, yaw: house.yaw - (side * Math.PI) / 2 },
        lamps: [-23.6, -3.5, 10, 23].map((along) => {
          const at = besideTrack(track, s + toRoad * along, side * 4.9);
          return { ...at, y: at.y + LAMP_HIGH };
        }),
        crane: atCrane(0, CRANE_OUT),
        stack: lifted(atCrane(GOODS_ALONG, GOODS_OUT)),
        drop: lifted(atCrane(-GOODS_ALONG, GOODS_OUT)),
        ring: beside(3),
        // It looks to the road.
        car: { ...car, yaw: car.yaw + (toRoad > 0 ? 0 : Math.PI) },
      };
    }),
  };
}
export const RAILWAY = plan();
/** Here a crane works: nothing grows on its slab, or so close beside it that it would lean over the goods. */
export function onCraneGround(x: number, z: number): boolean {
  const { long, from, to } = CRANE_SLAB,
    AROUND = 2;
  return !!RAILWAY?.stations.some(({ crane, side }) => {
    const dx = x - crane.x,
      dz = z - crane.z,
      along = dx * Math.sin(crane.yaw) + dz * Math.cos(crane.yaw),
      out = (dx * Math.cos(crane.yaw) - dz * Math.sin(crane.yaw)) * side + CRANE_OUT;
    return Math.abs(along) < long + AROUND && out > from && out < to + AROUND;
  });
}

/** A car that may stand on the rails, with its real size. */
export interface CarOnRails extends Point {
  y: number;
  yaw: number;
  length: number;
  width: number;
}
/** Half of the width of the train, and the air that a driver wants beside it. */
const TRAIN_HALF = 1.42,
  AIR = 0.25;
/** Metres of empty rails in front of a car, from `s` on in the direction of the line. Infinity when it is not in the way, also not with its nose. */
export function railsBefore(s: number, car: CarOnRails): number {
  const { track, at } = RAILWAY!,
    r = car.width / 2,
    reach = Math.max(0, car.length / 2 - r);
  let free = Infinity;
  for (const end of [-1, 0, 1]) {
    const place = alongTrack(track, car.x + Math.sin(car.yaw) * reach * end, car.z + Math.cos(car.yaw) * reach * end),
      ahead = aheadOnTrack(track, s, place.s);
    // Beside the rails, behind the engine, or on another floor
    if (place.d > TRAIN_HALF + r + AIR || ahead > track.length / 2 || Math.abs(car.y - at(place.s).y) > 3) continue;
    free = Math.min(free, ahead - r);
  }
  return free;
}
export { onTrack, PLATFORM_HALF };
