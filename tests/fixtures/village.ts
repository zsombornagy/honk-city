import type { PlaceBuilding, PlaceMap, PlaceRoad, Spot2 } from '../../src/world/plan/place/format.ts';

/**
 * A village that does not exist, in the form of a map file: a main road over a river, side streets, a field track, and a
 * motorway with a bridge over it. Small, but with one of everything that real maps have.
 */
export function village(): PlaceMap {
  const land = { west: -800, east: 800, north: -600, south: 600 },
    cell = 40,
    columns = 41,
    rows = 31;
  // Two soft hills, in tenths of a metre
  const values = Array.from({ length: columns * rows }, (_, k) => {
    const x = land.west + (k % columns) * cell,
      z = land.north + Math.floor(k / columns) * cell;
    return Math.round(120 + 90 * Math.sin(x / 260) * Math.cos(z / 210) + 60 * Math.cos(x / 420));
  });
  const nodes: Spot2[] = [
    [-700, 40],
    [-250, 20],
    [60, 0],
    [330, 30],
    [700, -20],
    [60, -260],
    [-250, -240],
    [60, 280],
    [330, 300],
    [-600, 420],
    [560, -520],
    [560, 520],
    [600, 520],
    [600, -520],
  ];
  const road = (name: string, kind: PlaceRoad['kind'], from: number, to: number, via: Spot2[] = []): PlaceRoad => ({
    name,
    kind,
    from,
    to,
    via,
  });
  const roads: PlaceRoad[] = [
    road('Long Street', 'road', 0, 1, [[-480, 60]]),
    road('Long Street', 'road', 1, 2, [[-100, -10]]),
    road('Long Street', 'road', 2, 3, [[200, 25]]),
    {
      ...road('Long Street', 'road', 3, 4, [
        [440, 25],
        [580, 5],
      ]),
      over: [{ from: [470, 21], to: [690, -18], rise: 6.4 }],
    },
    road('Apple Lane', 'village', 2, 5, [[80, -130]]),
    road('Apple Lane', 'village', 5, 6, [[-90, -280]]),
    road('Pear Lane', 'village', 6, 1, [[-265, -110]]),
    road('Plum Lane', 'village', 2, 7, [[50, 140]]),
    road('Plum Lane', 'village', 7, 8, [[200, 310]]),
    road('Cherry Lane', 'village', 8, 3, [[345, 160]]),
    road('', 'dirt', 7, 9, [
      [-150, 340],
      [-400, 380],
    ]),
    { ...road('M1', 'motorway', 10, 11, [[560, 0]]), oneWay: true },
    { ...road('M1', 'motorway', 12, 13, [[600, 0]]), oneWay: true },
  ];
  const buildings: PlaceBuilding[] = [];
  /** Houses on both sides of a street, with their fronts to it. */
  const row = (street: string, from: Spot2, to: Spot2, out: number) => {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]),
      [dx, dz] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
    for (let s = 30, n = 1; s < long - 20; s += 32, n++)
      for (const side of [1, -1]) {
        const x = from[0] + dx * s - dz * out * side,
          z = from[1] + dz * s + dx * out * side;
        buildings.push({
          x,
          z,
          w: 11,
          d: 9,
          yaw: Math.atan2(dz * side, -dx * side),
          kind: 'house',
          address: `${street} ${n * 2 - (side > 0 ? 1 : 0)}`,
        });
      }
  };
  row('Long Street', [-250, 20], [-100, -10], 21);
  row('Long Street', [60, 0], [200, 25], 21);
  row('Apple Lane', [80, -130], [60, -260], 19);
  row('Pear Lane', [-250, -240], [-265, -110], 19);
  row('Plum Lane', [60, 0], [50, 140], 19);
  row('Cherry Lane', [330, 300], [345, 160], 19);
  const south = Math.PI;
  buildings.push(
    { x: -60, z: 40, w: 14, d: 26, yaw: south, kind: 'hall', use: 'church', name: 'Święty Józef' },
    { x: 260, z: -20, w: 40, d: 17, yaw: 0, kind: 'hall', use: 'school', name: 'Little School' },
    { x: -330, z: 65, w: 16, d: 11, yaw: south, kind: 'hall', use: 'shop', name: 'Żabka & Sons' },
    { x: 105, z: -292, w: 12, d: 9, yaw: 0, kind: 'house', use: 'food', name: 'Soup House' },
    { x: 300, z: 340, w: 9, d: 7, yaw: south, kind: 'shed' },
    { x: -700, z: 500, w: 12, d: 9, yaw: 0, kind: 'house' },
    // On the road: there is no room for it.
    { x: 130, z: 12, w: 12, d: 9, yaw: 0, kind: 'house' },
  );
  const box = (x0: number, z0: number, x1: number, z1: number): Spot2[] => [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
  return {
    format: 'honk-city-map',
    version: 1,
    id: 'nowhere',
    name: 'Nowhere',
    credits: 'Made up for the tests',
    land,
    heights: { cell, columns, values },
    nodes,
    roads,
    buildings,
    woods: [box(-560, -480, -330, -300)],
    fields: [box(-620, 120, -330, 330)],
    ponds: [
      [
        [150, 120],
        [215, 125],
        [220, 175],
        [160, 180],
      ],
    ],
    rivers: [
      {
        wide: 10,
        line: [
          [-420, -760],
          [-400, -200],
          [-390, 0],
          [-430, 380],
          [-440, 780],
        ],
      },
    ],
  };
}
