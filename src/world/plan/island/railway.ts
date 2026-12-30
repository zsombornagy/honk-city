import { land } from './land';
import type { Stand } from './places';
import type { Road } from './roadNet';
import { onTrack, PLATFORM_HALF, STOPS, YARD_OUT } from './track';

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
  /** Here a driver gets into the train, and finds the car again later. */
  ring: Stand;
  car: Stand;
}
/** A place beside the rails: at `s` metres, and `out` metres to the right of the middle. */
export function besideTrack(track: Road, s: number, out: number): Stand {
  const { x, y, z, dx, dz } = onTrack(track, s);
  return { x: x - dz * out, y, z: z + dx * out, yaw: Math.atan2(dx, dz) };
}
/** Metres from `from` to `to` in the direction of the line, always between nothing and once around. */
export const aheadOnTrack = ({ length }: Road, from: number, to: number) => (((to - from) % length) + length) % length;

/** The railway with its stations, or nothing on a map without one. */
function plan() {
  const { rails } = land.roads;
  if (!rails) return undefined;
  const { track, crossings, stops, yards } = rails;
  return {
    track,
    crossings,
    stations: STOPS.map(({ name, icon, side, way }, i): TrainStation => {
      const s = stops[i],
        toRoad = way < 0 ? 1 : -1,
        beside = (along: number) => besideTrack(track, s + toRoad * along, side * (YARD_OUT + 2)),
        car = beside(14);
      return {
        name,
        icon,
        s,
        side,
        toRoad,
        stop: (s + ENGINE_AHEAD) % track.length,
        yard: yards[i * 2],
        drive: yards[i * 2 + 1],
        ring: beside(3),
        // It looks to the road.
        car: { ...car, yaw: car.yaw + (toRoad > 0 ? 0 : Math.PI) },
      };
    }),
  };
}
export const RAILWAY = plan();
export { onTrack, PLATFORM_HALF };
