/** The plan of the city: everything that the rest of the game may know about it. */

export { BLOCK_KINDS } from './blocks';
export { cityRoute, inCity, nearestCrossing, onRoad } from './cityRoads';
export { paintAt } from './crossings';
export { type DoorPath, doorPath, doorPaths, halfAt, trodden, waterWays } from './doorPaths';
export { BUSH_REACH, type Bush, doorOffset, type Gardens, LAWN_HALF, planGardens } from './gardens';
export * from './grid';
export { makeCityGround, makeGround, rampHeight, type WorldGround } from './ground';
export {
  AIRPORT_HOUSES,
  BOARDING,
  CAR_PARK,
  inAirport,
  onTarmac,
  PARKED_PLANE,
  PARKED_PLANES,
  RUNWAY,
  TAKE_OFF,
  TARMAC,
} from './island/airport';
export {
  AIRPORT,
  HALF_WIDTH,
  LAKE,
  NEW_COLUMNS,
  NEW_ROWS,
  RIVER,
  type RoadKind,
  STADIUM,
  type Town,
  type TownId,
} from './island/drawing';
export {
  type CatPlace,
  catPlaces,
  type Discovery,
  fromYard,
  HIDEOUTS,
  inHideout,
  inYard,
  YARD,
} from './island/hideouts';
export { GRID, type GroundKind, land, SHELL, SNOW_LINE, TUNNEL_HEIGHT } from './island/land';
export { onWay, type Place, type Stand, wayByName } from './island/places';
export type { Crop, Field, Square } from './island/planner';
export { PLOT, type Plant, type PlantKind, Plants } from './island/plants';
export {
  aheadOnTrack,
  besideTrack,
  type CarOnRails,
  CRANE_OUT,
  CRANE_SLAB,
  onCraneGround,
  onTrack,
  PLATFORM,
  PLATFORM_HALF,
  RAILWAY,
  railsBefore,
  type TrainStation,
  WAGGON_BEHIND,
} from './island/railway';
export type { Road, RoadPoint } from './island/roadNet';
export { riverPoints, SEA } from './island/shape';
export {
  derbyStart,
  FIELD,
  GATE,
  GOAL,
  inStadium,
  keepOnField,
  kickOff,
  OUTSIDE,
  onField,
  STADIUM_RING,
  WALL,
} from './island/stadium';
export { type Country, TOWN_WALL } from './island/towns';
export { alongTrack, type TrackCrossing } from './island/track';
export { atWaterside, BAR, BARREL, BEACH, BOATS, type Boat, FISHING, POLE } from './island/waterside';
export { blockAt } from './map';
export {
  atHonkCity,
  coast,
  ford,
  freshWater,
  fromCity,
  HONK_CITY,
  inBigTown,
  inRegion,
  placeWaters,
  seaside,
  townAt,
  WORLD,
  wildHeight,
} from './nature';
export { type Edge, inTownTraffic, NETWORK, type Node, pathLength, route, THIRD_LANE, type WayPoint } from './network';
export type { PlaceMap } from './place/format';
export { inVillage } from './place/village';
export {
  HOME,
  ISLAND_STARS,
  MAP_CREDITS,
  MAP_ID,
  MAP_NAME,
  makeLayout,
  PLACES,
  planCountry,
} from './sights';
export { type Arrow, Guide, MOST_ARROWS, toTheRight } from './trail';
export * from './types';
export { Wayfinder } from './wayfinder';
export { NODES, TOWNS, WAYS } from './ways';
