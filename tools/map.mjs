/**
 * Makes a map of a real place for the game, from OpenStreetMap: `npm run map -- "Name of the place"`.
 * The file goes to `maps/`, which git ignores: a map of where somebody lives is nobody else's business.
 * docs/maps.md says how it works and what may be done with the data.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { planBuildings } from './map/buildings.mjs';
import { areaOf, clip, clipShape, lengthOf, middleOf, simplify } from './map/geometry.mjs';
import { landHeights, soften } from './map/heights.mjs';
import { planRoads } from './map/roads.mjs';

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
  middle = { lat: (south0 + north0) / 2, lon: (west0 + east0) / 2 },
  // Metres for each degree. Over a few kilometres the earth is flat enough for this.
  perLat = 111_195,
  perLon = perLat * Math.cos((middle.lat * Math.PI) / 180);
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
  way["landuse"](${box});way["natural"~"^(wood|water)$"](${box});
  relation["landuse"="forest"](${box});relation["natural"~"^(wood|water)$"](${box});
  nwr["amenity"](${box});nwr["shop"](${box});nwr["healthcare"](${box});
);out body geom;`;
const { elements } = JSON.parse(
  await get('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: query }) }),
);

/** Ways as lines of dots, and the outer rings of relations, which are made of several ways. */
const ways = elements
  .filter((e) => e.type === 'way' && e.geometry)
  .map((e) => ({ tags: e.tags ?? {}, nodes: e.nodes, dots: e.geometry.map(toMap) }));
function rings({ members }) {
  const open = members
      .filter((m) => m.geometry && m.role !== 'inner')
      .map((m) => m.geometry.filter(Boolean).map(toMap)),
    closed = [],
    same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05;
  while (open.length) {
    let ring = open.pop();
    for (let again = true; again && !same(ring[0], ring.at(-1)); ) {
      const k = open.findIndex((o) => [o[0], o.at(-1)].some((end) => same(end, ring.at(-1))));
      again = k >= 0;
      if (!again) break;
      const [next] = open.splice(k, 1);
      ring = [...ring, ...(same(next[0], ring.at(-1)) ? next : next.reverse()).slice(1)];
    }
    if (ring.length > 3) closed.push(ring);
  }
  return closed;
}
const shapes = [
  ...ways.filter((w) => w.nodes[0] === w.nodes.at(-1)),
  ...elements
    .filter((e) => e.type === 'relation')
    .flatMap((e) => rings(e).map((dots) => ({ tags: e.tags ?? {}, dots }))),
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
    shapes
      .filter((s) => test(s.tags) && s.dots.some(onLand) && areaOf(s.dots) > least)
      .map((s) => outline(clipShape(s.dots, outer), error))
      .filter((s) => s.length > 2);

const rivers = ways
  .filter((w) => w.tags.waterway === 'river' && w.dots.some(onLand))
  .flatMap((w) =>
    clip(w.dots, outer)
      .filter((line) => lengthOf(line) > 60)
      .map((line) => ({ wide: Math.min(40, Number.parseFloat(w.tags.width) || 14), line: outline(line, 2) })),
  );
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

console.log('Fetching the hills …');
const heightAt = await landHeights({ west, east, north, south }, get),
  columns = (wide * 2) / CELL + 1,
  rows = (high * 2) / CELL + 1,
  raw = Array.from({ length: columns * rows }, (_, k) =>
    heightAt(...toEarth(land.west + (k % columns) * CELL, land.north + Math.floor(k / columns) * CELL)),
  ),
  values = soften(raw, columns, 6),
  lowest = Math.min(...values);

const title = rest.join(' ') || found.name || name,
  id = title
    .normalize('NFD')
    .replace(/ł/gi, 'l')
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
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
  ponds: area((t) => t.natural === 'water' && t.water !== 'river', 250, 1.5),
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
