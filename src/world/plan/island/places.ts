import { type Edge, NETWORK } from '../network';
import type { Star } from '../types';
import { BOARDING } from './airport';
import { AIRPORT, STADIUM, TOWNS, type TownId } from './drawing';
import { land } from './land';
import { RAILWAY } from './railway';
import { planIsland } from './towns';

/** A place on a road, and the direction to look along it. */
export interface Stand {
  x: number;
  y: number;
  z: number;
  yaw: number;
}
export function wayByName(name: string): Edge {
  const edge = NETWORK.edges.find((e) => e.road?.name === name);
  if (!edge) throw new Error(`There is no road "${name}"`);
  return edge;
}
/** `part` of the way along a road, 0 to 1, in the right lane or so many metres to the right of the middle. */
export function onWay(name: string, part: number, { back = false, aside }: { back?: boolean; aside?: number } = {}) {
  const edge = wayByName(name),
    at = NETWORK.along(edge, edge.length * part),
    way = back ? -1 : 1,
    dx = at.dx * way,
    dz = at.dz * way,
    out = aside ?? edge.lane;
  return { x: at.x - dz * out, y: at.y, z: at.z + dx * out, yaw: Math.atan2(dx, dz) } satisfies Stand;
}

/** Something to find on the island. Once it is found one can jump there from the map. */
export interface Place {
  id: string;
  icon: string;
  name: string;
  /** What the map says before it is found. */
  hint: string;
  x: number;
  z: number;
  /** Only where something else lies above or below it. */
  y?: number;
  /** It counts as found this close to it, in metres. */
  reach: number;
  /** Where the car stands after a jump. */
  arrive: Stand;
}

const town = (id: TownId, icon: string, hint: string, arrive: Stand): Place => {
  const { name, at, half } = TOWNS.find((t) => t.id === id)!;
  return { id, icon, name, hint, x: at[0], z: at[1], reach: Math.min(...half), arrive };
};
const sight = (
  id: string,
  icon: string,
  name: string,
  hint: string,
  reach: number,
  arrive: Stand,
  at: { x: number; z: number } = arrive,
  y?: number,
): Place => ({
  id,
  icon,
  name,
  hint,
  x: at.x,
  z: at.z,
  y,
  reach,
  arrive,
});
/** In the order of the list next to the map. The order can change, but never an `id`: it is in the saves. */
export const islandPlaces = (inTunnel = onWay('Mole Tunnel', 0.5)): Place[] => [
  town('cabbage', '🥬', 'A village that smells of soup.', onWay('Cabbage Road', 0.86)),
  town('pondside', '🦆', 'Where the river leaves the lake.', onWay('Duck Road', 0.72)),
  town('newCity', '🏙️', 'Glass towers that touch the clouds.', onWay('East Bridge', 0.97)),
  town('oldTown', '🏰', 'A town with a wall around it.', onWay('South Gate', 0.3)),
  town('windmill', '🌾', 'The wind makes the flour there.', onWay('Mill Road', 0.86)),
  town('dusty', '🥄', 'Pancakes in the middle of the desert.', onWay('Canyon Bridge', 0.9)),
  town('alp', '🧀', 'Up all the bends. Bring a jumper.', onWay('Yodel Climb', 0.985)),
  sight('lake', '🌊', 'Lake Splosh', 'Big, blue and very wet.', 45, onWay('Lake Road', 0.5)),
  sight('clearing', '🍄', 'Mushroom Clearing', 'Deep in the forest.', 55, onWay('Pine Road', 0.97)),
  sight(
    'duck',
    '🐤',
    'The Golden Duck',
    'The biggest duck in the world.',
    62,
    onWay('East Bridge', 0.985),
    planIsland().statue,
  ),
  sight(
    'tunnel',
    '🕳️',
    'Mole Tunnel',
    'Dark, long, and good for honking.',
    60,
    onWay('Mole Tunnel', 0.08),
    inTunnel,
    inTunnel.y,
  ),
  sight(
    'canyon',
    '🌉',
    'Canyon Bridge',
    'Do not look down.',
    40,
    onWay('Canyon Bridge', 0.12),
    onWay('Canyon Bridge', 0.5),
  ),
  sight('speedway', '🏎️', 'Hot Tyre Speedway', 'Round and round and round.', 60, onWay('Hot Tyre Speedway', 0.2)),
  sight(
    'ring',
    '🛣️',
    'Whoosh Ring',
    'Four lanes, no bends to speak of, and the sea.',
    60,
    onWay('South Bridge', 0.84),
    onWay('Whoosh Ring Bay', 0.003),
  ),
  sight('summit', '🏔️', 'Muffin Top', 'Higher than everything else.', 40, onWay('Summit Track', 0.97)),
  sight(
    'airport',
    '✈️',
    AIRPORT.name,
    'Where the road ends and the sky begins.',
    60,
    onWay('Airport Road', 0.6),
    BOARDING,
  ),
  sight(
    'railway',
    '🚂',
    `${RAILWAY!.stations[0].name} Station`,
    'Listen for the whistle behind the North Bridge.',
    45,
    RAILWAY!.stations[0].car,
    RAILWAY!.stations[0].house,
  ),
  sight('stadium', '🏟️', STADIUM.name, 'A ball, two goals, and cars that can jump.', 70, onWay('Bowl Road', 0.5), {
    x: STADIUM.at[0],
    z: STADIUM.at[1],
  }),
];

/** On the ground, `x` and `z` given. */
const starAt = (x: number, z: number): Star => ({ x, y: land.height(x, z) + 1.3, z });
const starOn = (name: string, part: number, aside = 0): Star => {
  const { x, y, z } = onWay(name, part, { aside }),
    over = land.roads.overAt(x, z);
  return { x, y: (over ? y : land.height(x, z)) + 1.3, z };
};
/** In the saves they are numbers after those of the city, so new ones may only be added at the end. */
export const islandStars = (): Star[] => [
  starOn('North Bridge', 0.38),
  starOn('East Bridge', 0.3),
  starOn('West Bridge', 0.36),
  starOn('Mole Tunnel', 0.5),
  starOn('Summit Track', 0.99),
  starOn('Yodel Climb', 0.47, 24),
  starOn('Muffin Pass', 0.5, -9),
  starOn('Canyon Run', 0.5),
  starOn('Hot Tyre Speedway', 0.55, 60),
  starOn('Lake Road', 0.45, -14),
  starAt(planIsland().statue.x + 13, planIsland().statue.z + 13),
  starAt(906, -738),
  starAt(1040, -930),
  starOn('Mill Road', 0.5, 26),
  starOn('Cabbage Road', 0.5, 40),
  starOn('Pine Road', 0.4, 30),
  starOn('Mushroom Road', 0.35, -26),
  starOn('Coast Road', 0.5, 34),
  starOn('Sandy Road', 0.62, 45),
  starOn('Lizard Road', 0.5, -60),
];
