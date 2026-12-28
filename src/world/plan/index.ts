/** The plan of the city: everything that the rest of the game may know about it. */

export { BLOCK_KINDS } from './blocks';
export { BUSH_REACH, type Bush, doorOffset, type Gardens, LAWN_HALF, planGardens } from './gardens';
export * from './grid';
export { makeGround, rampHeight } from './ground';
export { makeLayout } from './layout';
export { blockAt } from './map';
export { inCity, nearestCrossing, onRoad, pathLength, route } from './roads';
export * from './types';
