/**
 * The file of a map: a real place, made by `npm run map` from OpenStreetMap. Points are [x, z] in metres, east and south
 * of the middle, as everywhere in the game. docs/maps.md describes it for people.
 */
export type Spot2 = readonly [x: number, z: number];
export type PlaceRoadKind = 'road' | 'village' | 'dirt' | 'motorway' | 'slip';
/** What a building is for. Without it nobody but its owner needs to know. */
export type Use =
  'church' | 'school' | 'kindergarten' | 'fire' | 'police' | 'doctor' | 'food' | 'fuel' | 'repair' | 'shop' | 'public';

export interface PlaceRoad {
  name: string;
  kind: PlaceRoadKind;
  oneWay?: boolean;
  /** Numbers of two nodes. */
  from: number;
  to: number;
  via: Spot2[];
  /** Where it is a bridge. `rise` is how much higher the middle is than the ends. */
  over?: { from: Spot2; to: Spot2; rise: number }[];
}
export interface PlaceBuilding {
  x: number;
  z: number;
  /** Width along the front and depth behind it. The front looks to `yaw`: 0 is south, a quarter turn is east. */
  w: number;
  d: number;
  yaw: number;
  levels?: number;
  kind: 'house' | 'shed' | 'hall';
  use?: Use;
  name?: string;
  address?: string;
}
export interface PlaceMap {
  format: 'honk-city-map';
  version: 1;
  /** Progress is saved under this name, so the map of a place keeps it. */
  id: string;
  name: string;
  /** Who made the data. It has to be shown. */
  credits: string;
  land: { west: number; east: number; north: number; south: number };
  /** Tenths of a metre, row by row from the north-west corner. */
  heights: { cell: number; columns: number; values: number[] };
  nodes: Spot2[];
  roads: PlaceRoad[];
  buildings: PlaceBuilding[];
  woods: Spot2[][];
  fields: Spot2[][];
  ponds: Spot2[][];
  /** Land in ponds. */
  islands?: Spot2[][];
  /** From the spring to the mouth. */
  rivers: { wide: number; line: Spot2[] }[];
}

/** Larger than this and the numbers of the ground would run out, or the computer. */
const FARTHEST = 4000;
const ROADS: Record<PlaceRoadKind, true> = { road: true, village: true, dirt: true, motorway: true, slip: true };
const USES: Record<Use, true> = {
  church: true,
  school: true,
  kindergarten: true,
  fire: true,
  police: true,
  doctor: true,
  food: true,
  fuel: true,
  repair: true,
  shop: true,
  public: true,
};

/** Says in words what is wrong, because a player reads it. */
function need(good: boolean, what: string): asserts good {
  if (!good) throw new Error(what);
}
const isNumber = (v: unknown, most = FARTHEST * 1.5): v is number =>
  typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= most;
const isSpot = (v: unknown): v is Spot2 => Array.isArray(v) && v.length === 2 && v.every((n) => isNumber(n));
const isLine = (v: unknown, least: number): v is Spot2[] => Array.isArray(v) && v.length >= least && v.every(isSpot);
const isText = (v: unknown) => v === undefined || (typeof v === 'string' && v.length < 200);

/** Checks a file before anything is built from it: it may come from anywhere. */
export function readPlace(data: unknown): PlaceMap {
  const map = data as PlaceMap;
  need(typeof map === 'object' && map !== null && map.format === 'honk-city-map', 'This is not a map for this game.');
  need(map.version === 1, 'This map is for a newer game. Reload the page and try again.');
  // The type as well: a number would look right here, and the browser would store it under another name.
  need(typeof map.id === 'string' && /^[a-z0-9-]{1,60}$/.test(map.id), 'The map has no proper id.');
  need(typeof map.name === 'string' && map.name.length > 0 && map.name.length < 80, 'The map has no name.');
  need(typeof map.credits === 'string' && map.credits.length < 300, 'The map does not say who made it.');
  const { land, heights, nodes, roads, buildings, woods, fields, ponds, islands = [], rivers } = map;
  need(
    !!land && [land.west, land.east, land.north, land.south].every((v) => isNumber(v, FARTHEST)),
    'The map has no edges, or it is too big.',
  );
  need(land.east - land.west >= 400 && land.south - land.north >= 400, 'The map is too small.');
  need(
    !!heights &&
      isNumber(heights.cell) &&
      heights.cell >= 10 &&
      heights.columns === Math.round((land.east - land.west) / heights.cell) + 1 &&
      Array.isArray(heights.values) &&
      heights.values.length === heights.columns * (Math.round((land.south - land.north) / heights.cell) + 1) &&
      heights.values.every((v) => isNumber(v, 30_000)),
    'The hills of the map are damaged.',
  );
  need(isLine(nodes, 2), 'The crossings of the map are damaged.');
  need(Array.isArray(roads) && roads.length > 0 && roads.length < 5000, 'The map has no roads.');
  const isNode = (n: number) => Number.isInteger(n) && n >= 0 && n < nodes.length;
  for (const r of roads)
    need(
      typeof r.name === 'string' &&
        r.name.length < 200 &&
        Object.hasOwn(ROADS, r.kind) &&
        isNode(r.from) &&
        isNode(r.to) &&
        isLine(r.via, r.from === r.to ? 2 : 0) &&
        (r.oneWay === undefined || typeof r.oneWay === 'boolean') &&
        (r.over === undefined ||
          (Array.isArray(r.over) && r.over.every((o) => isSpot(o.from) && isSpot(o.to) && isNumber(o.rise, 20)))),
      'A road of the map is damaged.',
    );
  need(
    roads.some((r) => r.kind === 'road' || r.kind === 'village'),
    'The map has no streets.',
  );
  need(Array.isArray(buildings) && buildings.length > 0 && buildings.length < 20_000, 'The map has no houses.');
  for (const b of buildings)
    need(
      [b.x, b.z, b.yaw].every((v) => isNumber(v)) &&
        [b.w, b.d].every((v) => isNumber(v, 1000) && v > 0) &&
        ['house', 'shed', 'hall'].includes(b.kind) &&
        (b.use === undefined || Object.hasOwn(USES, b.use)) &&
        (b.levels === undefined || isNumber(b.levels, 200)) &&
        isText(b.name) &&
        isText(b.address),
      'A house of the map is damaged.',
    );
  for (const shapes of [woods, fields, ponds, islands])
    need(Array.isArray(shapes) && shapes.every((s) => isLine(s, 3)), 'The land of the map is damaged.');
  need(
    Array.isArray(rivers) && rivers.every((r) => isNumber(r.wide, 200) && r.wide > 0 && isLine(r.line, 2)),
    'A river of the map is damaged.',
  );
  return map;
}
