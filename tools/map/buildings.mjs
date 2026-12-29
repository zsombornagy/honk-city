import { areaOf, boxAround, distance, middleOf, nearestOnLine } from './geometry.mjs';

/** What a building is for, as far as the game wants to know. Everything else is a house, a shed or a hall. */
function useOf(tags) {
  const { amenity, shop, building, healthcare, craft } = tags;
  if (amenity === 'place_of_worship' || ['church', 'chapel'].includes(building)) return 'church';
  if (amenity === 'school' || building === 'school') return 'school';
  if (amenity === 'kindergarten' || building === 'kindergarten') return 'kindergarten';
  if (amenity === 'fire_station' || building === 'fire_station') return 'fire';
  if (amenity === 'police') return 'police';
  if (['hospital', 'clinic', 'doctors'].includes(amenity) || healthcare === 'doctor') return 'doctor';
  if (['restaurant', 'fast_food', 'cafe', 'pub', 'bar', 'ice_cream'].includes(amenity)) return 'food';
  if (amenity === 'fuel') return 'fuel';
  if (shop === 'car_repair' || craft === 'car_repair') return 'repair';
  if (shop) return 'shop';
  if (['library', 'community_centre', 'townhall', 'post_office', 'bank', 'pharmacy'].includes(amenity)) return 'public';
  return undefined;
}
/** Who counts when several things are in one building. */
const FIRST = [
  'church',
  'school',
  'fire',
  'police',
  'doctor',
  'repair',
  'fuel',
  'food',
  'kindergarten',
  'public',
  'shop',
];
const SHEDS = [
  'garage',
  'garages',
  'shed',
  'outbuilding',
  'roof',
  'barn',
  'farm_auxiliary',
  'greenhouse',
  'service',
  'stable',
];
/** Smaller things are left out, in square metres. */
const SMALL_HOUSE = 40,
  SMALL_SHED = 48;
/** A sign on a building hangs at most this far from its walls, in metres. */
const NEAR = 25;

const tenth = (v) => Math.round(v * 10) / 10;

/** Every building as a rectangle that looks at its street. `points` are shops and other things without walls. */
export function planBuildings(shapes, points, roads, land) {
  const streets = roads.filter((r) => ['road', 'village'].includes(r.kind));
  const all = shapes
    .filter(
      ({ tags }) =>
        tags.building && tags.building !== 'no' && tags.building !== 'construction' && tags.building !== 'ruins',
    )
    .flatMap(({ dots, tags }) => {
      const [x, z] = middleOf(dots),
        area = areaOf(dots),
        use = useOf(tags),
        shed = SHEDS.includes(tags.building);
      if (x < land.west || x > land.east || z < land.north || z > land.south) return [];
      if (!use && area < (shed ? SMALL_SHED : SMALL_HOUSE)) return [];
      return [{ box: boxAround(dots), area, shed, use, name: tags.name, tags }];
    });
  // A school ground, or a point in the middle of a shop: the building there gets its name.
  for (const { at, tags, reach = NEAR } of points) {
    const use = useOf(tags);
    if (!use) continue;
    const near = all
      .map((b) => ({ b, d: Math.max(0, distance([b.box.x, b.box.z], at) - Math.min(b.box.a, b.box.b) / 2) }))
      .filter(({ b, d }) => d < reach && (!b.shed || use === 'church') && b.area > SMALL_HOUSE)
      .sort((p, q) => p.d - q.d || q.b.area - p.b.area)[0]?.b;
    if (!near) continue;
    if (near.use === use || !near.use || FIRST.indexOf(use) < FIRST.indexOf(near.use)) {
      near.name = near.use === use ? (near.name ?? tags.name) : (tags.name ?? near.name);
      near.use = use;
    }
  }
  return all.map(({ box, area, shed, use, name, tags }) => {
    // The front is the side that looks at the nearest street.
    const middle = [box.x, box.z],
      street = streets
        .map((r) => ({ r, ...nearestOnLine(r.line, middle) }))
        .reduce((best, s) => (s.d < best.d ? s : best), { d: Infinity }),
      to = street.at ? Math.atan2(street.at[0] - box.x, street.at[1] - box.z) : 0,
      // Directions as in the game: 0 is south, a quarter turn is east.
      sides = [0, 1, 2, 3].map((k) => Math.atan2(Math.cos(box.angle), Math.sin(box.angle)) + (k * Math.PI) / 2),
      off = (a) => Math.abs(Math.atan2(Math.sin(a - to), Math.cos(a - to))),
      k = [0, 1, 2, 3].reduce((best, i) => (off(sides[i]) < off(sides[best]) ? i : best), 0),
      yaw = Math.atan2(Math.sin(sides[k]), Math.cos(sides[k])),
      [w, d] = k % 2 ? [box.a, box.b] : [box.b, box.a],
      number = tags['addr:housenumber'],
      where = tags['addr:street'] ?? tags['addr:place'];
    return {
      x: tenth(box.x),
      z: tenth(box.z),
      w: tenth(w),
      d: tenth(d),
      yaw: Math.round(yaw * 1000) / 1000,
      levels: Number(tags['building:levels']) || undefined,
      kind: shed ? 'shed' : area > 420 && !use ? 'hall' : 'house',
      use,
      name,
      address: number ? `${where ? `${where} ` : ''}${number}` : undefined,
    };
  });
}
