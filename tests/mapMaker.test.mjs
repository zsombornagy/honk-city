import { describe, expect, it } from 'vitest';
import { areaOf, isInside, lengthOf } from '../tools/map/geometry.mjs';
import { planRoads } from '../tools/map/roads.mjs';
import { cutShapes, joinRivers, mapId, outlinesOf } from '../tools/map/shapes.mjs';

const land = { west: -500, east: 500, north: -500, south: 500 },
  outer = { west: -700, east: 700, north: -700, south: 700 };
const box = (r, x = 0, z = 0) => [
  [x - r, z - r],
  [x + r, z - r],
  [x + r, z + r],
  [x - r, z + r],
  [x - r, z - r],
];
/** Ways as they come from OpenStreetMap. Each dot is a node of its own, unless it is the same place on the ground. */
const way = (tags, ...dots) => ({ tags: { highway: 'residential', ...tags }, dots, nodes: dots.map((d) => `${d}`) });

describe('outlines from OpenStreetMap', () => {
  it('are put together from pieces, whichever way they run', () => {
    const [a, b, c, d] = box(100);
    const [shape] = outlinesOf([
      { role: 'outer', dots: [a, b, c] },
      { role: 'outer', dots: [a, d, c] },
    ]);
    expect(areaOf(shape.dots)).toBeCloseTo(200 * 200);
  });
  it('keep the clearing with the village, also when the forest around it is larger than the map', () => {
    const shapes = outlinesOf([
      { role: 'outer', dots: box(3000) },
      { role: 'inner', dots: box(200, 50, 0) },
      { role: 'inner', dots: box(60, -300, -300) },
    ]);
    const [forest, ...more] = cutShapes(shapes, land, outer, 600, 4);
    expect(more).toEqual([]);
    const trees = (x, z) => isInside(forest, [x, z]);
    expect([trees(50, 0), trees(-300, -300), trees(200, 150)]).toEqual([false, false, false]);
    expect([trees(-200, 100), trees(400, 400), trees(-300, -100)]).toEqual([true, true, true]);
    // It ends 200 m outside of the map.
    expect([trees(690, 0), trees(710, 0)]).toEqual([true, false]);
  });
  it('leave out what is not on the map', () => {
    expect(cutShapes([{ dots: box(50, 900, 0) }], land, outer, 600, 4)).toEqual([]);
  });
});

describe('rivers from OpenStreetMap', () => {
  it('are one river, also when a piece of it is short', () => {
    const line = (...xs) => ({ wide: 10, line: xs.map((x) => [x, 0]) });
    const all = joinRivers([line(0, 45), line(45, 450), line(-450, -200, 0)], outer);
    expect(all).toHaveLength(1);
    expect(all[0].line.map(([x]) => x)).toEqual([-450, -200, 0, 45, 450]);
  });
  it('go on with the longest where two meet', () => {
    const all = joinRivers(
      [
        { wide: 20, line: [[-400, 0], [0, 0]] }, // biome-ignore format: a small map
        { wide: 5, line: [[0, -100], [0, 0]] }, // biome-ignore format: a small map
        { wide: 20, line: [[0, 0], [400, 0]] }, // biome-ignore format: a small map
      ],
      outer,
    );
    expect(all.map((r) => [r.wide, lengthOf(r.line)]).sort((a, b) => a[0] - b[0])).toEqual([
      [5, 100],
      [20, 800],
    ]);
  });
});

describe('roads from OpenStreetMap', () => {
  const kinds = (...ways) => planRoads(ways, [], land).roads.map((r) => [r.kind, !!r.oneWay]);
  it('have two directions unless the map says so', () => {
    const at = [
      [-300, 0],
      [300, 0],
    ];
    expect(kinds(way({ highway: 'trunk' }, ...at))).toEqual([['road', false]]);
    expect(kinds(way({ highway: 'trunk', oneway: 'yes' }, ...at))).toEqual([['motorway', true]]);
    expect(kinds(way({ highway: 'motorway' }, ...at))).toEqual([['motorway', true]]);
    expect(kinds(way({ highway: 'motorway', oneway: 'no' }, ...at))).toEqual([['road', false]]);
  });
  /** Two streets that cross without meeting, and one that joins them. */
  const crossing = (first, second) => {
    const { roads } = planRoads(
      [
        way({ name: 'First', ...first }, [-300, 0], [300, 0]),
        way({ name: 'Second', ...second }, [0, -300], [0, 300]),
        way({ name: 'Link' }, [300, 0], [0, 300]),
      ],
      [],
      land,
    );
    return roads.filter((r) => r.over).map((r) => r.name);
  };
  it('go over each other in the right order', () => {
    expect(crossing({}, { bridge: 'yes' })).toEqual(['Second']);
    expect(crossing({ bridge: 'yes' }, {})).toEqual(['First']);
    expect(crossing({ tunnel: 'yes', layer: '-1' }, {})).toEqual(['Second']);
    expect(crossing({ tunnel: 'yes' }, {})).toEqual(['Second']);
    expect(crossing({}, { layer: '-1' })).toEqual(['First']);
    expect(crossing({ layer: '1' }, { layer: '2' })).toEqual(['Second']);
  });
});

describe('the id of a map', () => {
  it('is there in every alphabet, and different for places with the same name', () => {
    expect(mapId('Οία', 'relation', 12)).toBe('place-r12');
    expect(mapId('Święta Łąka', 'relation', 34)).toBe('swieta-laka-r34');
    expect(mapId('Neustadt', 'node', 1)).not.toBe(mapId('Neustadt', 'node', 2));
  });
});
