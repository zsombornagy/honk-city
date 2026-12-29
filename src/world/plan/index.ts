/** The plan of the city: everything that the rest of the game may know about it. */

export { BLOCK_KINDS } from './blocks';
export { cityRoute, inCity, nearestCrossing, onRoad } from './cityRoads';
export { BUSH_REACH, type Bush, doorOffset, type Gardens, LAWN_HALF, planGardens } from './gardens';
export * from './grid';
export { makeCityGround, makeGround, rampHeight, type WorldGround } from './ground';
export * from './island/drawing';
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
export { atHonkCity, GRID, type GroundKind, land, SNOW_LINE, TUNNEL_HEIGHT } from './island/land';
export { ISLAND_STARS, onWay, PLACES, type Place, type Stand, wayByName } from './island/places';
export { PLOT, type Plant, type PlantKind, Plants } from './island/plants';
export type { Road, RoadPoint } from './island/roadNet';
export {
  coast,
  freshWater,
  inBigTown,
  inRegion,
  riverPoints,
  SEA,
  seaside,
  townAt,
  WORLD,
  wildHeight,
} from './island/shape';
export { type Country, type Crop, type Field, planCountry, type Square, TOWN_WALL } from './island/towns';
export { makeLayout } from './layout';
export { blockAt } from './map';
export { type Edge, inTownTraffic, NETWORK, type Node, pathLength, route, type WayPoint } from './network';
export * from './types';
