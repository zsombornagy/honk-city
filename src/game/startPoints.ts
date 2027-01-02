import { Marker } from '../effects';
import { JOBS, type JobDefinition } from '../rules/jobs';
import { AIRPORT, BOARDING, HONK_CITY, type Point, RAILWAY, STADIUM, STADIUM_RING } from '../world/plan';
import type { GameContext } from './context';

/** Where the arrow may lead: a ring, or a place to find. */
export interface Destination extends Point {
  icon: string;
  name: string;
  marker?: Marker;
  /** Height of the road, for a pin: another road may cross above or below. */
  y?: number;
  /** Put on the map by the player. It goes away when the car is there. */
  pin?: boolean;
}
/** A ring in the street where something begins: a job, or the garage when there is no job. */
export interface StartPoint extends Destination {
  job?: JobDefinition;
  /** Leads into a plane or a train. */
  board?: () => void;
  about: string;
  marker: Marker;
  /** Stays at the edge of the map when it is far away. */
  alwaysOnMap: boolean;
  /** There are several of this kind, and the list of things to do only has the nearest. */
  oneOf?: 'station';
  /** False after a visit, until the car has left the ring. */
  armed: boolean;
}

/** What happens in the rings that do not begin a job. */
interface Doors {
  onPlane(): void;
  onTrain(station: number): void;
  onStadium(): void;
}

/** Height of the road at a place, unless the place knows it. */
export const roadAt = ({ ground }: GameContext, { x, y, z }: Point & { y?: number }): number =>
  y ?? (ground.hilly(x, z) ? ground.height(x, z) : 0);

/** Every ring of this map. */
export function makeStartPoints(game: GameContext, into: Doors): StartPoint[] {
  const { layout } = game,
    garage = layout.garage.stop;
  return [
    ...JOBS.map((job): StartPoint => {
      const { x, z } = job.startsAt(layout),
        { icon, name, about, color, alwaysOnMap = false } = job;
      return {
        job,
        icon,
        name,
        about,
        x,
        z,
        alwaysOnMap,
        armed: true,
        marker: new Marker(icon, color).set(x, z, roadAt(game, job.startsAt(layout)), game.ground),
      };
    }),
    {
      icon: '🔧',
      name: 'Greasy Garage',
      about: 'New cars, paint and horns.',
      x: garage.x,
      z: garage.z,
      alwaysOnMap: true,
      armed: true,
      marker: new Marker('🔧', 0x4aa8ff).set(garage.x, garage.z, roadAt(game, garage), game.ground),
    },
    ...(HONK_CITY
      ? [
          {
            icon: '✈️',
            name: AIRPORT.name,
            about: 'Leave the car here and fly around the island.',
            x: BOARDING.x,
            z: BOARDING.z,
            alwaysOnMap: false,
            armed: true,
            board: () => into.onPlane(),
            marker: new Marker('✈️', 0x5ad0ff).set(BOARDING.x, BOARDING.z, BOARDING.y, game.ground),
          },
          {
            icon: '⚽',
            name: STADIUM.name,
            about: 'Two teams, two goals, one big ball. Against the computer, or with others.',
            x: STADIUM_RING.x,
            z: STADIUM_RING.z,
            alwaysOnMap: false,
            armed: true,
            board: () => into.onStadium(),
            marker: new Marker('⚽', 0x7ed957).set(STADIUM_RING.x, STADIUM_RING.z, STADIUM_RING.y, game.ground),
          },
          ...RAILWAY!.stations.map(
            ({ name, ring }, number): StartPoint => ({
              icon: '🚉',
              name: `${name} Station`,
              about: 'Leave the car here and drive the train around the island.',
              x: ring.x,
              z: ring.z,
              alwaysOnMap: false,
              armed: true,
              oneOf: 'station',
              board: () => into.onTrain(number),
              marker: new Marker('🚂', 0xffa24a).set(ring.x, ring.z, ring.y, game.ground),
            }),
          ),
        ]
      : []),
  ];
}
