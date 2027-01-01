import type { Dot } from './curve';

/**
 * The map of the island, drawn by hand: numbers in metres, x east, z south, Honk City around 0, 0.
 * Change something here and the land, the roads, the towns and the forest follow.
 */

/** The coast of the big land. Honk City lies in the bay, on an island of its own. */
export const COAST: Dot[] = [
  // The mainland around the bay of Honk City. It stays where it is at the three bridges.
  [-392, 395],
  [-362, 270],
  [-380, 135],
  [-388, 20],
  [-414, -110],
  [-376, -230],
  [-352, -335],
  [-240, -372],
  [-120, -368],
  [-10, -402],
  [80, -372],
  [190, -366],
  [300, -352],
  [352, -262],
  [374, -140],
  [360, -40],
  [392, 70],
  [372, 190],
  [396, 350],
  [500, 455],
  [860, 440],
  [1190, 400],
  [1370, 200],
  [1405, -260],
  [1370, -820],
  [1410, -1350],
  [1290, -1790],
  [960, -1985],
  [480, -1950],
  [30, -2020],
  [-480, -1985],
  [-900, -1900],
  [-1160, -1610],
  [-1225, -1100],
  [-1185, -520],
  [-1220, -20],
  [-1130, 330],
  [-820, 455],
  [-520, 460],
];

/** Mountains: height above the land around, and how far the foot reaches. */
export interface Peak {
  name: string;
  at: Dot;
  height: number;
  reach: number;
}
export const PEAKS: Peak[] = [
  { name: 'Big Bonk', at: [-735, -1600], height: 225, reach: 340 },
  { name: 'Little Bonk', at: [-960, -1370], height: 130, reach: 270 },
  { name: 'Mount Muffin', at: [-310, -1660], height: 120, reach: 300 },
  { name: 'The Nose', at: [-40, -1330], height: 105, reach: 300 },
  { name: 'Yodel Shoulder', at: [-575, -1420], height: 95, reach: 400 },
  { name: 'Pancake Hill', at: [-960, -330], height: 42, reach: 260 },
  { name: 'Mossy Hill', at: [-560, -250], height: 30, reach: 200 },
  { name: 'Sheep Hill', at: [-60, -640], height: 20, reach: 170 },
  { name: 'Windy Hill', at: [1230, -480], height: 34, reach: 190 },
];
/** Table mountains of the desert: steep all around and flat on top. */
export interface Mesa {
  at: Dot;
  height: number;
  /** Metres from the middle to the edge, along and across, and the direction in radians. */
  size: Dot;
  turn: number;
}
export const MESAS: Mesa[] = [
  { at: [620, -1780], height: 46, size: [120, 60], turn: 0.3 },
  { at: [1010, -1740], height: 38, size: [70, 52], turn: 1.0 },
  { at: [1230, -1560], height: 54, size: [84, 46], turn: 1.4 },
  { at: [560, -1290], height: 30, size: [62, 40], turn: -0.4 },
  { at: [950, -1262], height: 40, size: [58, 74], turn: 0.2 },
  { at: [1255, -1180], height: 26, size: [40, 56], turn: 0.1 },
];
/** A dry valley with steep walls. */
export const CANYON = {
  line: [
    [430, -1700],
    [560, -1590],
    [690, -1500],
    [860, -1520],
    [1010, -1460],
    [1130, -1480],
  ] as Dot[],
  width: 26,
  depth: 20,
};

export const LAKE = { at: [120, -905] as Dot, size: [250, 135] as Dot, turn: 0.08, level: 16, name: 'Lake Splosh' };
/** From the lake to the sea, always downhill. */
export const RIVER = {
  line: [
    [330, -880],
    [430, -800],
    [505, -680],
    [540, -540],
    [505, -380],
    [470, -230],
    [492, -60],
    [470, 120],
    [500, 290],
    [478, 480],
  ] as Dot[],
  width: 13,
};

export type TownId = 'newCity' | 'oldTown' | 'cabbage' | 'pondside' | 'windmill' | 'dusty' | 'alp';
export interface Town {
  id: TownId;
  name: string;
  at: Dot;
  /** Flat ground: this far from the middle, along x and z. */
  half: Dot;
  /** Height of the ground. */
  y: number;
}
export const TOWNS: Town[] = [
  { id: 'newCity', name: 'Tootopolis', at: [930, -30], half: [290, 250], y: 9 },
  { id: 'oldTown', name: 'Old Crumbleton', at: [930, -760], half: [165, 165], y: 27 },
  { id: 'cabbage', name: 'Cabbage Corner', at: [-240, -540], half: [105, 70], y: 15 },
  { id: 'pondside', name: 'Pondside', at: [235, -610], half: [95, 60], y: 18 },
  { id: 'windmill', name: 'Windmill End', at: [1225, -900], half: [80, 70], y: 24 },
  { id: 'dusty', name: 'Dusty Spoon', at: [790, -1590], half: [70, 45], y: 27 },
  { id: 'alp', name: 'Yodel Hut', at: [-560, -1395], half: [46, 34], y: 150 },
];

/** Flat ground by the sea, long enough for a runway. */
export const AIRPORT = { name: 'Bumpy Landing', at: [850, 333] as Dot, half: [285, 62] as Dot, y: 8 };
/** Flat ground for games with cars, between the towers and the railway. What stands on it is in `stadium.ts`. */
export const STADIUM = { name: 'The Rumble Bowl', at: [810, -305] as Dot, half: [98, 64] as Dot, y: 8.5 };

/**
 * `street` has kerbs and pavements, `lane` is narrow and cobbled, `dirt` is a track in the fields. Only on maps of real
 * places: `village` is a small street, `motorway` one side of a motorway, `slip` the way on or off it. `highway` is the ring around the island: four lanes, and all
 * of them in the same direction.
 */
export type RoadKind = 'road' | 'street' | 'lane' | 'dirt' | 'track' | 'village' | 'motorway' | 'slip' | 'highway';
/** Half the width of the part that one drives on. */
export const HALF_WIDTH: Record<RoadKind, number> = {
  road: 5,
  street: 7,
  lane: 3.7,
  dirt: 4.2,
  track: 8,
  village: 3.9,
  motorway: 5.6,
  highway: 9,
  slip: 3.8,
};

/** Places where roads meet. Height is only given where it matters. */
export const NODES: Record<string, { at: Dot; y?: number }> = {
  // The three ways out of Honk City: crossings of its grid
  cityN: { at: [144, -216], y: 0 },
  cityE: { at: [216, -144], y: 0 },
  cityW: { at: [-216, 144], y: 0 },
  fork: { at: [150, -455], y: 9 },
  cabbage: { at: [-240, -540], y: 15 },
  pondside: { at: [235, -610], y: 18 },
  foot: { at: [-300, -960], y: 20 },
  forest: { at: [-660, 20] },
  clearing: { at: [-700, -620] },
  alp: { at: [-560, -1395], y: 150 },
  summit: { at: [-694, -1572] },
  desertGate: { at: [330, -1440], y: 26 },
  canyonSouth: { at: [735, -1420] },
  dusty: { at: [790, -1590], y: 27 },
  desertEast: { at: [1165, -1330] },
  windmill: { at: [1225, -900], y: 24 },
  oldN: { at: [930, -925], y: 27 },
  oldS: { at: [930, -595], y: 27 },
  oldE: { at: [1095, -760], y: 27 },
  ringN: { at: [922, -850], y: 27 },
  ringE: { at: [1022, -766], y: 27 },
  ringS: { at: [936, -668], y: 27 },
  ringW: { at: [836, -752], y: 27 },
  square: { at: [930, -760], y: 27 },
};
/** Tootopolis is new, so its streets are straight: columns from west to east, rows from north to south. */
export const NEW_COLUMNS = [690, 810, 930, 1050, 1170];
export const NEW_ROWS = [-210, -90, 30, 150];
const newNode = (i: number, j: number) => `new${i}${j}`;
for (const [i, x] of NEW_COLUMNS.entries())
  for (const [j, z] of NEW_ROWS.entries()) NODES[newNode(i, j)] = { at: [x, z], y: 9 };

/** Five dots around a hairpin from one row to the next; `out` is the side to which it bulges. */
const hairpin = (x: number, from: number, to: number, out: 1 | -1): Dot[] => {
  const r = Math.abs(to - from) / 2,
    middle = (from + to) / 2,
    way = Math.sign(to - from);
  return [-80, -40, 0, 40, 80].map((a): Dot => {
    const t = (a * Math.PI) / 180;
    return [x + out * r * Math.cos(t), middle + way * r * Math.sin(t)];
  });
};

export interface Way {
  name: string;
  kind: RoadKind;
  from: string;
  to: string;
  /** What it passes on the way. */
  via: Dot[];
  /** Climbs evenly from end to end, and the land is cut to fit. Otherwise the road follows the land. */
  even?: boolean;
  /** The steepest part of a road that follows the land: 0.1 is 10 metres up in 100. */
  steepest?: number;
  /** Parts that leave the ground, from a dot to another. */
  /** `ramp` is how many metres the way up is long; without it a bridge is one arch. */
  over?: { kind: 'bridge' | 'tunnel'; from: Dot; to: Dot; rise?: number; ramp?: number }[];
  /** Everybody drives from `from` to `to`. */
  oneWay?: boolean;
}
export const WAYS: Way[] = [
  {
    name: 'North Bridge',
    kind: 'road',
    from: 'cityN',
    to: 'fork',
    via: [
      [144, -262],
      [144, -315],
      [144, -372],
    ],
    over: [{ kind: 'bridge', from: [144, -262], to: [144, -376], rise: 3.2 }],
  },
  {
    name: 'East Bridge',
    kind: 'road',
    from: 'cityE',
    to: 'new01',
    via: [
      [262, -144],
      [320, -144],
      [378, -144],
      [440, -150],
      [520, -150],
      [600, -110],
    ],
    over: [
      { kind: 'bridge', from: [262, -144], to: [380, -144], rise: 3.2 },
      { kind: 'bridge', from: [450, -150], to: [508, -150], rise: 1.5 },
    ],
  },
  {
    name: 'West Bridge',
    kind: 'road',
    from: 'cityW',
    to: 'forest',
    via: [
      [-262, 144],
      [-320, 144],
      [-385, 144],
      [-460, 138],
      [-560, 70],
    ],
    over: [{ kind: 'bridge', from: [-262, 144], to: [-388, 144], rise: 3.2 }],
  },
  {
    name: 'Cabbage Road',
    kind: 'road',
    from: 'fork',
    to: 'cabbage',
    via: [
      [40, -475],
      [-100, -525],
    ],
  },
  {
    name: 'Sheep Road',
    kind: 'road',
    from: 'cabbage',
    to: 'foot',
    via: [
      [-250, -640],
      [-330, -740],
      [-345, -860],
    ],
  },
  { name: 'Duck Road', kind: 'road', from: 'fork', to: 'pondside', via: [[205, -525]] },
  {
    name: 'Lake Road',
    kind: 'road',
    from: 'pondside',
    to: 'foot',
    via: [
      [215, -690],
      [110, -738],
      [-50, -752],
      [-175, -835],
    ],
  },
  {
    name: 'River Road',
    kind: 'road',
    from: 'pondside',
    to: 'oldS',
    via: [
      [360, -606],
      [470, -580],
      [600, -540],
      [740, -555],
      [860, -545],
    ],
    over: [{ kind: 'bridge', from: [500, -571], to: [566, -550], rise: 1.8 }],
  },
  {
    name: 'Tower Road',
    kind: 'road',
    from: 'oldS',
    to: 'new20',
    via: [
      [900, -500],
      [955, -400],
      [930, -300],
    ],
  },
  {
    name: 'Coast Road',
    kind: 'road',
    from: 'new40',
    to: 'windmill',
    via: [
      [1185, -320],
      [1115, -440],
      [1150, -620],
      [1232, -760],
    ],
  },
  { name: 'Mill Road', kind: 'road', from: 'oldE', to: 'windmill', via: [[1150, -840]] },
  {
    name: 'Cactus Road',
    kind: 'road',
    from: 'windmill',
    to: 'desertEast',
    via: [
      [1262, -1010],
      [1185, -1120],
      [1150, -1240],
    ],
  },
  {
    name: 'Sandy Road',
    kind: 'road',
    from: 'oldN',
    to: 'canyonSouth',
    via: [
      [895, -1030],
      [835, -1130],
      [755, -1250],
      [705, -1350],
    ],
  },
  {
    name: 'Canyon Bridge',
    kind: 'road',
    from: 'canyonSouth',
    to: 'dusty',
    via: [[770, -1505]],
    over: [{ kind: 'bridge', from: [747, -1452], to: [782, -1560], rise: 1 }],
  },
  {
    name: 'Mesa Road',
    kind: 'road',
    from: 'canyonSouth',
    to: 'desertEast',
    via: [
      [860, -1394],
      [1000, -1392],
      [1090, -1360],
    ],
  },
  {
    name: 'Lizard Road',
    kind: 'road',
    from: 'desertGate',
    to: 'canyonSouth',
    via: [
      [450, -1410],
      [600, -1392],
    ],
  },
  {
    name: 'Canyon Run',
    kind: 'dirt',
    from: 'desertEast',
    to: 'desertGate',
    via: [
      [1188, -1420],
      [1130, -1480],
      [1010, -1460],
      [860, -1520],
      [690, -1500],
      [560, -1590],
      [440, -1692],
      [400, -1622],
      [386, -1520],
    ],
  },
  {
    name: 'Hot Tyre Speedway',
    kind: 'track',
    from: 'dusty',
    to: 'dusty',
    via: [
      [745, -1660],
      [790, -1790],
      [830, -1868],
      [930, -1890],
      [1090, -1880],
      [1160, -1820],
      [1150, -1710],
      [1080, -1640],
      [900, -1612],
    ],
  },
  {
    name: 'Yodel Climb',
    kind: 'road',
    from: 'foot',
    to: 'alp',
    even: true,
    via: [
      [-390, -1000],
      [-520, -1020],
      ...hairpin(-690, -1020, -1084, -1),
      [-580, -1084],
      ...hairpin(-470, -1084, -1148, 1),
      [-580, -1148],
      ...hairpin(-690, -1148, -1212, -1),
      [-580, -1212],
      ...hairpin(-470, -1212, -1276, 1),
      [-560, -1278],
      ...hairpin(-650, -1280, -1346, -1),
      [-600, -1372],
    ],
  },
  {
    name: 'Muffin Pass',
    kind: 'road',
    from: 'alp',
    to: 'desertGate',
    steepest: 0.11,
    via: [
      [-440, -1420],
      [-330, -1478],
      [-200, -1484],
      ...hairpin(-90, -1486, -1560, 1),
      [-150, -1562],
      ...hairpin(-210, -1564, -1650, -1),
      [-120, -1668],
      [0, -1690],
      [110, -1664],
      [222, -1620],
      [302, -1548],
    ],
  },
  {
    name: 'Summit Track',
    kind: 'dirt',
    from: 'alp',
    to: 'summit',
    steepest: 0.15,
    via: [
      [-600, -1462],
      [-740, -1470],
      [-856, -1530],
      [-852, -1640],
      [-745, -1696],
      [-625, -1665],
      [-606, -1592],
      [-650, -1560],
    ],
  },
  {
    name: 'Mole Tunnel',
    kind: 'road',
    from: 'foot',
    to: 'desertGate',
    even: true,
    via: [
      [-262, -1016],
      [-205, -1080],
      [-30, -1205],
      [130, -1318],
      [232, -1392],
    ],
    over: [{ kind: 'tunnel', from: [-190, -1091], to: [228, -1389] }],
  },
  {
    name: 'Pine Road',
    kind: 'road',
    from: 'forest',
    to: 'clearing',
    via: [
      [-722, -120],
      [-690, -300],
      [-745, -460],
    ],
  },
  {
    name: 'Mushroom Road',
    kind: 'road',
    from: 'clearing',
    to: 'cabbage',
    via: [
      [-585, -652],
      [-470, -600],
      [-350, -545],
    ],
  },
  {
    name: 'Woodpecker Road',
    kind: 'road',
    from: 'clearing',
    to: 'foot',
    via: [
      [-762, -760],
      [-690, -870],
      [-530, -905],
      [-390, -912],
    ],
  },
  {
    name: 'Squirrel Rally',
    kind: 'dirt',
    from: 'forest',
    to: 'clearing',
    via: [
      [-760, 118],
      [-900, 190],
      [-1040, 110],
      [-1085, -60],
      [-1000, -190],
      [-1095, -330],
      [-1060, -500],
      [-930, -572],
      [-820, -560],
    ],
  },
  // Old Crumbleton: crooked lanes around a square
  { name: 'North Gate', kind: 'lane', from: 'oldN', to: 'ringN', via: [[940, -886]] },
  { name: 'South Gate', kind: 'lane', from: 'oldS', to: 'ringS', via: [[922, -632]] },
  { name: 'East Gate', kind: 'lane', from: 'oldE', to: 'ringE', via: [[1060, -772]] },
  { name: 'Cheese Lane', kind: 'lane', from: 'ringN', to: 'ringE', via: [[985, -838]] },
  { name: 'Candle Lane', kind: 'lane', from: 'ringE', to: 'ringS', via: [[1002, -694]] },
  { name: 'Button Lane', kind: 'lane', from: 'ringS', to: 'ringW', via: [[868, -682]] },
  { name: 'Crooked Lane', kind: 'lane', from: 'ringW', to: 'ringN', via: [[856, -824]] },
  { name: 'Clock Lane', kind: 'lane', from: 'ringN', to: 'square', via: [[938, -806]] },
  { name: 'Baker Lane', kind: 'lane', from: 'ringS', to: 'square', via: [[924, -712]] },
];
const AVENUES = ['Rocket Avenue', 'Pixel Avenue', 'Tower Avenue', 'Robot Avenue', 'Laser Avenue'],
  STREETS = ['Cloud Street', 'Glass Street', 'Lift Street', 'Bubblegum Street'];
for (const i of NEW_COLUMNS.keys())
  for (const j of NEW_ROWS.keys()) {
    if (i) WAYS.push({ name: STREETS[j], kind: 'street', from: newNode(i - 1, j), to: newNode(i, j), via: [] });
    if (j) WAYS.push({ name: AVENUES[i], kind: 'street', from: newNode(i, j - 1), to: newNode(i, j), via: [] });
  }
// New roads come last, because the order is a number for each of them.
NODES.airport = { at: [930, 292], y: AIRPORT.y };
WAYS.push({ name: 'Airport Road', kind: 'road', from: newNode(2, 3), to: 'airport', via: [[930, 222]] });

/**
 * The Whoosh Ring: a highway around the whole island, out in the sea. A square with very round corners, because at 300 km/h a car needs a bend of 450 metres.
 * Everybody drives clockwise, so the island and all exits are on the right.
 */
export const RING = { west: -1420, east: 1610, north: -2200, south: 650, corner: 650, y: 7 };
/** So many metres of the ring to the next dot. */
const RING_STEP = 90;
/** A piece of the ring, clockwise from one place on it to another. Places are `side` and metres along x or z. */
type OnRing = { side: 'north' | 'east' | 'south' | 'west'; at: number };
export const ringDot = ({ side, at }: OnRing): Dot =>
  side === 'north' || side === 'south' ? [at, RING[side]] : [RING[side], at];
function ringPiece(from: OnRing, to: OnRing): Dot[] {
  const { west, east, north, south, corner: r } = RING,
    bend = (x: number, z: number, start: number): Dot[] => {
      const n = Math.round((r * Math.PI) / 2 / RING_STEP);
      // 0 is north, and it goes to the east
      return Array.from({ length: n + 1 }, (_, i) => {
        const a = start + ((i / n) * Math.PI) / 2;
        return [x + Math.sin(a) * r, z - Math.cos(a) * r] as const;
      });
    },
    corners = {
      north: bend(east - r, north + r, 0),
      east: bend(east - r, south - r, Math.PI / 2),
      south: bend(west + r, south - r, Math.PI),
      west: bend(west + r, north + r, Math.PI * 1.5),
    },
    next = { north: 'east', east: 'south', south: 'west', west: 'north' } as const,
    all: Dot[] = [ringDot(from)];
  for (let { side } = from; side !== to.side; side = next[side]) all.push(...corners[side]);
  all.push(ringDot(to));
  // Long straight pieces get dots as well, or the line would swing out between two far ones.
  return all.flatMap((b, i): Dot[] => {
    if (!i) return [b];
    const a = all[i - 1],
      long = Math.hypot(b[0] - a[0], b[1] - a[1]),
      n = Math.max(1, Math.round(long / RING_STEP));
    return Array.from({ length: n }, (_, k) => [
      a[0] + ((b[0] - a[0]) * (k + 1)) / n,
      a[1] + ((b[1] - a[1]) * (k + 1)) / n,
    ]);
  });
}
/** Where roads come from the land, clockwise. */
const EXITS: Record<string, OnRing> = {
  ringEast: { side: 'east', at: -90 },
  ringCity: { side: 'south', at: 7 },
  ringWest: { side: 'west', at: -100 },
  ringDesert: { side: 'east', at: -1330 },
};
for (const [id, place] of Object.entries(EXITS)) NODES[id] = { at: ringDot(place), y: RING.y };
NODES.cityS = { at: [0, 216], y: 0 };

/** Parts of the ring that are bridges. They rise slowly, or a fast car would fly off at the top. */
const spans = (...pieces: [OnRing, OnRing][]): Way['over'] =>
  pieces.map(([from, to]) => ({ kind: 'bridge', from: ringDot(from), to: ringDot(to), rise: 6, ramp: 220 }));
const ringWay = (name: string, from: string, to: string, over: Way['over']): Way => ({
  name,
  kind: 'highway',
  from,
  to,
  via: ringPiece(EXITS[from], EXITS[to]).slice(1, -1),
  even: true,
  oneWay: true,
  over,
});
WAYS.push(
  ringWay(
    'Whoosh Ring East',
    'ringDesert',
    'ringEast',
    spans([
      { side: 'east', at: -880 },
      { side: 'east', at: -340 },
    ]),
  ),
  ringWay(
    'Whoosh Ring South',
    'ringEast',
    'ringCity',
    spans([
      { side: 'south', at: 840 },
      { side: 'south', at: 300 },
    ]),
  ),
  ringWay(
    'Whoosh Ring Bay',
    'ringCity',
    'ringWest',
    spans([
      { side: 'south', at: -230 },
      { side: 'south', at: -740 },
    ]),
  ),
  ringWay(
    'Whoosh Ring North',
    'ringWest',
    'ringDesert',
    spans(
      [
        { side: 'west', at: -420 },
        { side: 'west', at: -1000 },
      ],
      [
        { side: 'north', at: -560 },
        { side: 'north', at: 40 },
      ],
      [
        { side: 'north', at: 420 },
        { side: 'north', at: 900 },
      ],
    ),
  ),
  {
    // Seven metres beside the middle, because the jump on the beach needs its run-up
    name: 'South Bridge',
    kind: 'road',
    from: 'cityS',
    to: 'ringCity',
    via: [
      [4, 236],
      [7, 262],
      [7, 340],
      [7, 450],
      [7, 560],
      [7, 618],
    ],
    over: [{ kind: 'bridge', from: [7, 270], to: [7, 612], rise: 3, ramp: 120 }],
  },
  {
    name: 'Seagull Road',
    kind: 'road',
    from: newNode(4, 1),
    to: 'ringEast',
    via: [
      [1260, -90],
      [1350, -90],
      [1440, -90],
      [1520, -90],
      [1578, -90],
    ],
    over: [{ kind: 'bridge', from: [1392, -90], to: [1572, -90], rise: 2, ramp: 70 }],
  },
  {
    name: 'Scorpion Road',
    kind: 'road',
    from: 'desertEast',
    to: 'ringDesert',
    via: [
      [1260, -1326],
      [1350, -1330],
      [1460, -1330],
      [1530, -1330],
      [1578, -1330],
    ],
    over: [{ kind: 'bridge', from: [1400, -1330], to: [1572, -1330], rise: 2, ramp: 70 }],
  },
  {
    name: 'Otter Road',
    kind: 'road',
    from: 'forest',
    to: 'ringWest',
    via: [
      [-760, 30],
      [-900, 10],
      [-1040, -70],
      [-1150, -100],
      [-1240, -100],
      [-1320, -100],
      [-1388, -100],
    ],
    over: [{ kind: 'bridge', from: [-1200, -100], to: [-1382, -100], rise: 2, ramp: 65 }],
  },
);

// The way to the stadium, last of all: the number of a road is its place in this list.
NODES.stadium = { at: [STADIUM.at[0], STADIUM.at[1] + 52], y: STADIUM.y };
WAYS.push({ name: 'Bowl Road', kind: 'road', from: newNode(1, 0), to: 'stadium', via: [[STADIUM.at[0], -236]] });
