/**
 * Makes a map of a real place for the game, from OpenStreetMap: `npm run map -- "Name of the place"`.
 * The file goes to `maps/`, which git ignores: a map of where somebody lives is nobody else's business.
 * docs/maps.md says how it works and what may be done with the data.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { planBuildings } from './map/buildings.mjs';
import { areaOf, middleOf, simplify } from './map/geometry.mjs';
import { landHeights, soften } from './map/heights.mjs';
import { planRoads } from './map/roads.mjs';
import { cutShapes, joinRivers, mapId, outlinesOf } from './map/shapes.mjs';

/** Metres of land around the border of the place, and the longest side of a map that a computer can still draw. */
const AROUND = 160,
  LONGEST = 5200;
/** Metres between two heights. */
const CELL = 40;
const WOODS = ['forest', 'wood'],
  FIELDS = ['farmland', 'orchard'];

const [name, ...rest] = process.argv.slice(2);
if (!name) {
  console.log('Which place? For example: npm run map -- "Hallstatt, Austria"');
  process.exit(1);
}
/** Only the name of the place and its corners are sent, and nothing about who asks. */
const HEADERS = { 'User-Agent': 'map-file-maker/1.0' };
async function get(url, options = {}) {
  for (let turn = 1; ; turn++) {
    const answer = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(120_000), ...options });
    if (answer.ok) return Buffer.from(await answer.arrayBuffer());
    if (turn === 3 || ![429, 502, 503, 504].includes(answer.status)) throw new Error(`${url} says ${answer.status}`);
    await new Promise((done) => setTimeout(done, turn * 8000));
  }
}

console.log(`Looking for ${name} …`);
const found = JSON.parse(
  await get(
    `https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q: name, format: 'jsonv2', limit: '1' })}`,
  ),
)[0];
if (!found) {
  console.log('OpenStreetMap does not know this place. Try it with the country or the region.');
  process.exit(1);
}
console.log(`Found: ${found.display_name}`);
const [south0, north0, west0, east0] = found.boundingbox.map(Number),
  // In the middle of its border. Of a place that is too big only a part fits, and that has to be the one where people live.
  inMiddle = { lat: (south0 + north0) / 2, lon: (west0 + east0) / 2 },
  most = (LONGEST - AROUND * 2) / 111_195,
  tooHigh = north0 - south0 > most,
  tooWide = (east0 - west0) * Math.cos((inMiddle.lat * Math.PI) / 180) > most,
  middle = {
    lat: tooHigh ? Number(found.lat) : inMiddle.lat,
    lon: tooWide ? Number(found.lon) : inMiddle.lon,
  },
  // Metres for each degree. Over a few kilometres the earth is flat enough for this.
  perLat = 111_195,
  perLon = perLat * Math.cos((middle.lat * Math.PI) / 180);
if (tooHigh || tooWide)
  console.log(`It is too big for one map. Only ${LONGEST / 1000} km around its middle will be on it.`);
const side = (metres) => Math.min(LONGEST, metres + AROUND * 2) / 2,
  wide = Math.ceil(side((east0 - west0) * perLon) / CELL) * CELL,
  high = Math.ceil(side((north0 - south0) * perLat) / CELL) * CELL,
  land = { west: -wide, east: wide, north: -high, south: high };
/** East and south are positive, as in the game. */
const toMap = ({ lat, lon }) => [(lon - middle.lon) * perLon, (middle.lat - lat) * perLat],
  toEarth = (x, z) => [middle.lon + x / perLon, middle.lat - z / perLat];
const [west, north] = toEarth(land.west, land.north),
  [east, south] = toEarth(land.east, land.south),
  box = [south, west, north, east].map((v) => v.toFixed(5)).join();

console.log(`Fetching ${((wide * high * 4) / 1e6).toFixed(1)} square kilometres …`);
const query = `[out:json][timeout:90];(
  way["highway"](${box});way["building"](${box});way["waterway"="river"](${box});
  way["landuse"](${box});way["natural"~"^(wood|water|coastline)$"](${box});
  relation["landuse"="forest"](${box});relation["natural"~"^(wood|water)$"](${box});
  nwr["amenity"](${box});nwr["shop"](${box});nwr["healthcare"](${box});
);out body geom;`;
/** A server that is too busy may say so in the middle of an answer that looks fine. */
async function ask(turn = 1) {
  const { elements, remark } = JSON.parse(
    await get('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      body: new URLSearchParams({ data: query }),
    }),
  );
  if (!/error/i.test(remark ?? '')) return elements;
  if (turn === 3) throw new Error(`OpenStreetMap could not answer: ${remark}`);
  await new Promise((done) => setTimeout(done, turn * 15_000));
  return ask(turn + 1);
}
const elements = await ask();

/** Ways as lines of dots, and relations, which are made of several ways. */
const ways = elements
  .filter((e) => e.type === 'way' && e.geometry)
  .map((e) => ({ tags: e.tags ?? {}, nodes: e.nodes, dots: e.geometry.map(toMap) }));
const shapes = [
  ...ways.filter((w) => w.nodes[0] === w.nodes.at(-1)),
  ...elements
    .filter((e) => e.type === 'relation')
    .flatMap((e) =>
      outlinesOf(
        e.members.filter((m) => m.geometry).map((m) => ({ role: m.role, dots: m.geometry.filter(Boolean).map(toMap) })),
      ).map((s) => ({ tags: e.tags ?? {}, ...s })),
    ),
];
/** Whatever goes on outside of the map ends in the sea. */
const SEA_AROUND = 200,
  outer = {
    west: land.west - SEA_AROUND,
    east: land.east + SEA_AROUND,
    north: land.north - SEA_AROUND,
    south: land.south + SEA_AROUND,
  };
const onLand = ([x, z]) => x > land.west && x < land.east && z > land.north && z < land.south,
  tenth = (v) => Math.round(v * 10) / 10,
  outline = (dots, error) => simplify(dots, error).map((d) => d.map(tenth)),
  area = (test, least, error) =>
    cutShapes(
      shapes.filter((s) => test(s.tags)),
      land,
      outer,
      least,
      error,
    ).map((s) => s.map((d) => d.map(tenth)));

const rivers = joinRivers(
  ways
    .filter((w) => w.tags.waterway === 'river')
    .map((w) => ({ wide: Math.min(40, Number.parseFloat(w.tags.width) || 14), line: w.dots })),
  outer,
)
  .filter((r) => r.line.some(onLand))
  .map((r) => ({ ...r, line: outline(r.line, 2) }));
// The mouth of the coast begins a little inside of the land, so streets end before it.
const inner = { west: land.west + 45, east: land.east - 45, north: land.north + 45, south: land.south - 45 };
const { nodes, roads } = planRoads(ways, rivers, inner);
const lines = roads.map((r) => ({ kind: r.kind, line: [nodes[r.from], ...r.via, nodes[r.to]] }));
const points = elements
  .filter((e) => e.tags && (e.type === 'node' || (e.geometry && !e.tags.building)))
  .map((e) =>
    e.type === 'node'
      ? { at: toMap(e), tags: e.tags }
      : { at: middleOf(e.geometry.map(toMap)), tags: e.tags, reach: Math.sqrt(areaOf(e.geometry.map(toMap))) / 2 },
  );
const buildings = planBuildings(shapes, points, lines, inner);
if (!roads.length || !buildings.length) {
  console.log('There are no streets or no houses here, so there is nothing to drive to. No file was written.');
  process.exit(1);
}
const atSea = ways.some((w) => w.tags.natural === 'coastline' && w.dots.some(onLand));
if (atSea) console.log('This place lies at the sea. The map cannot show that: the sea becomes a flat meadow.');

console.log('Fetching the hills …');
const heightAt = await landHeights({ west, east, north, south }, get),
  columns = (wide * 2) / CELL + 1,
  rows = (high * 2) / CELL + 1,
  raw = Array.from(
    { length: columns * rows },
    (_, k) => heightAt(...toEarth(land.west + (k % columns) * CELL, land.north + Math.floor(k / columns) * CELL)),
    // The bottom of the sea is measured as well.
  ).map((v) => (atSea ? Math.max(0, v) : v)),
  values = soften(raw, columns, 6),
  lowest = Math.min(...values);

const title = rest.join(' ') || found.name || name,
  // Not from the title: the same place keeps the progress of its players, whatever it is called.
  id = mapId(found.name || name, found.osm_type, found.osm_id);
const isPond = (t) => t.natural === 'water' && t.water !== 'river';
const map = {
  format: 'honk-city-map',
  version: 1,
  id,
  name: title,
  credits: '© OpenStreetMap contributors (openstreetmap.org/copyright) · Heights: Terrain Tiles, Mapzen',
  land,
  // In tenths of a metre above the lowest place, row by row from the north-west
  heights: { cell: CELL, columns, values: values.map((v) => Math.round((v - lowest) * 10)) },
  nodes,
  roads,
  buildings,
  woods: area((t) => WOODS.includes(t.landuse) || t.natural === 'wood', 600, 4),
  fields: area((t) => FIELDS.includes(t.landuse), 3000, 4),
  ponds: area(isPond, 250, 1.5),
  islands: cutShapes(
    shapes.filter((s) => isPond(s.tags)).flatMap((s) => (s.holes ?? []).map((dots) => ({ dots }))),
    land,
    outer,
    60,
    1.5,
  ).map((s) => s.map((d) => d.map(tenth))),
  rivers,
};
mkdirSync('maps', { recursive: true });
const file = `maps/${id}.json`;
writeFileSync(file, JSON.stringify(map));
const metres = lines.reduce(
  (sum, { line }) =>
    sum + line.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0), 0),
  0,
);
console.log(
  `${file}: ${(JSON.stringify(map).length / 1024).toFixed(0)} kB, ${roads.length} roads (${(metres / 1000).toFixed(0)} km), ${buildings.length} buildings, hills up to ${Math.round(Math.max(...values) - lowest)} m.`,
);
console.log('In the game: Maps → Open a map file.');
