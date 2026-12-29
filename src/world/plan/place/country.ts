import { makeRng, pick, type Rng } from '../../../core/math';
import { LANE, type Point, ROAD_HALF, type Spot } from '../grid';
import { nearestOn } from '../island/curve';
import { land } from '../island/land';
import { chance } from '../island/noise';
import { type Crop, corners, Planner, type Wish } from '../island/planner';
import type { Road } from '../island/roadNet';
import type { Country } from '../island/towns';
import { coast, freshWater, inRegion } from '../nature';
import type { Building } from '../types';
import { chosenPlace } from './chosen';
import type { PlaceBuilding, PlaceMap, Use } from './format';
import { edgesOf, isInside } from './shapes';
import { inVillage } from './village';

/** The buildings that jobs need. In a small village some of them are somewhere else in real life. */
export type Role = 'pizzeria' | 'garage' | 'hospital' | 'school' | 'fireStation' | 'policeStation';
/** Something with a name on this map, and the building that stands for it. */
export interface Named {
  use: Use;
  name?: string;
  building: Building;
}
export interface PlaceCountry extends Country {
  roles: Record<Role, Building>;
  named: Named[];
  /** Houses that can be reached: where pizza, people and fires are. */
  homes: Building[];
}

/** Who may take a role, best first, and how it looks. These buildings have a fixed size: their doors are drawn for it. */
const ROLES: Record<Role, { from: Use[]; look: Omit<Wish, 'label'> }> = {
  school: {
    from: ['school', 'kindergarten'],
    look: { kind: 'school', w: 38, d: 17, h: 7.5, color: 0xf0a860, accent: 0x7c3f34, sign: 'SCHOOL' },
  },
  fireStation: {
    from: ['fire'],
    look: { kind: 'fireStation', w: 28, d: 16, h: 7, color: 0xc8402e, accent: 0xffffff, sign: 'FIRE BRIGADE' },
  },
  pizzeria: {
    from: ['food'],
    look: { kind: 'pizzeria', w: 24, d: 13, h: 6, color: 0xffe2b8, accent: 0xd8402f, sign: 'PIZZA BOING' },
  },
  garage: {
    from: ['repair', 'fuel'],
    look: { kind: 'garage', w: 28, d: 14, h: 7, color: 0x5a8fc8, accent: 0xffc93c, sign: 'GREASY GARAGE' },
  },
  hospital: {
    from: ['doctor'],
    look: { kind: 'hospital', w: 34, d: 16, h: 9.8, color: 0xf4f7fa, accent: 0xe04848, sign: 'HOSPITAL' },
  },
  policeStation: {
    from: ['police', 'public'],
    look: { kind: 'policeStation', w: 28, d: 14, h: 7, color: 0xeef2f6, accent: 0x2f5fa8, sign: 'POLICE' },
  },
};
/** From a street to the middle of a house that still belongs to it. */
const REACH = 95;
/** A job drives to up to six houses, and never twice to the same one. */
const FEWEST = 12;
/** Nobody builds a house where the ground falls more than this from one side of it to the other. */
const STEEPEST = 4;
/** Metres from the middle of the village. */
const NEAR_ENOUGH = 900;
/** Metres between the rings of two jobs. */
const APART = 28;
/** Two entries for the same thing: the fire station and its yard. */
const SAME = 90;
const between = (rng: Rng, a: number, b: number) => a + rng() * (b - a);
const clampTo = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

interface Street {
  road: Road;
  s: number;
  d: number;
  at: Point & { y: number };
  /** Direction of the road there. */
  dx: number;
  dz: number;
}
const isStreet = ({ kind }: Road) => kind === 'road' || kind === 'village';

/** The nearest street, looked up in squares because every house asks. */
class Streets {
  private readonly cells = new Map<string, { road: Road; i: number }[]>();
  constructor() {
    for (const road of land.roads.roads) {
      if (!isStreet(road)) continue;
      for (let i = 1; i < road.points.length; i++) {
        // Nobody stops on a bridge.
        if (road.points[i - 1].over) continue;
        const { x, z } = road.points[i],
          key = `${Math.floor(x / REACH)},${Math.floor(z / REACH)}`;
        this.cells.set(key, [...(this.cells.get(key) ?? []), { road, i }]);
      }
    }
  }
  near(x: number, z: number): Street | undefined {
    let best: Street | undefined;
    const u = Math.floor(x / REACH),
      v = Math.floor(z / REACH);
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (const { road, i } of this.cells.get(`${u + a},${v + b}`) ?? []) {
          const p = road.points[i - 1],
            q = road.points[i],
            { d, t } = nearestOn(p.x, p.z, q.x, q.z, x, z);
          if (d >= (best?.d ?? REACH)) continue;
          const long = q.s - p.s || 1;
          best = {
            road,
            d,
            s: p.s + (q.s - p.s) * t,
            at: { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t },
            dx: (q.x - p.x) / long,
            dz: (q.z - p.z) / long,
          };
        }
    return best;
  }
}
let streets: Streets | undefined;
export const streetNear = (x: number, z: number) => {
  streets ??= new Streets();
  return streets.near(x, z);
};
/** Where a car stops for something: in the lane on its side of the street. */
export function stopBeside(x: number, z: number, label?: string): Spot | undefined {
  const street = streetNear(x, z);
  if (!street) return undefined;
  const { road, at, dx, dz } = street,
    side = (x - at.x) * -dz + (z - at.z) * dx > 0 ? 1 : -1,
    way = road.oneWay ? 1 : side,
    lane = road.half * (LANE / ROAD_HALF);
  return {
    x: at.x - dz * side * lane,
    z: at.z + dx * side * lane,
    label: label ?? road.name,
    yaw: Math.atan2(dx * way, dz * way),
  };
}

/** How a building of the map looks in the game. Real sizes, as far as doors and windows allow it. */
function dress(b: PlaceBuilding, rng: Rng): Wish {
  const name = b.name?.toLocaleUpperCase(),
    label = b.name ?? b.address,
    grey = pick([0xb9b4a8, 0xc7bda6, 0xa9aeb0, 0xb59a7a], rng),
    shop = { w: clampTo(b.w, 9, 26), d: clampTo(b.d, 7.5, 20), h: b.w * b.d > 180 ? 7.5 : 4, label };
  switch (b.use) {
    case 'church': {
      // Its front is a narrow side, wherever the street is.
      const w = clampTo(Math.min(b.w, b.d), 8, 14);
      return {
        kind: 'church',
        w,
        d: clampTo(Math.max(b.w, b.d), 15, 32),
        h: clampTo(w * 0.85, 7, 10.5),
        color: 0xefe6d2,
        accent: 0x7a4436,
        label: label ?? 'Chapel',
      };
    }
    case 'school':
    case 'kindergarten':
      return {
        kind: 'school',
        w: clampTo(b.w, 20, 40),
        d: clampTo(b.d, 12, 18),
        h: 7,
        color: 0xf0a860,
        accent: 0x3f6f8a,
        sign: name ?? 'SCHOOL',
        label,
      };
    case 'fuel':
      return { kind: 'fuel', w: 16, d: 12, h: 5.2, color: 0xf2efe6, accent: 0xe0803a, sign: name ?? 'FUEL', label };
    case undefined:
      break;
    default:
      return { kind: 'shop', ...shop, sign: name ?? 'OPEN' };
  }
  if (b.kind === 'shed')
    return {
      kind: 'shed',
      w: clampTo(b.w, 4, 16),
      d: clampTo(b.d, 4, 18),
      h: between(rng, 2.6, 3.3),
      color: grey,
      accent: pick([0x7a4436, 0x5d6b78, 0x6b5a48], rng),
      label,
    };
  if (b.kind === 'hall')
    return {
      kind: 'shed',
      w: clampTo(b.w, 10, 60),
      d: clampTo(b.d, 10, 60),
      h: 6.5,
      color: grey,
      accent: 0x5d6b78,
      label,
    };
  const tall = b.levels ? b.levels >= 2 : b.w * b.d > 95;
  return { kind: 'house', w: clampTo(b.w, 7.4, 15), d: clampTo(b.d, 7, 12), h: tall ? 6.2 : 3.3, label };
}

/** The buildings of the map. The important ones choose first, and whatever would stand on a road moves back or stays away. */
function build(p: Planner, map: PlaceMap): Pick<PlaceCountry, 'roles' | 'named' | 'homes'> {
  const named: Named[] = [],
    homes: Building[] = [],
    done = new Set<PlaceBuilding>();
  const place = (b: PlaceBuilding, wish: Wish, most = 7): Building | undefined => {
    const x = b.x,
      z = b.z,
      turned = b.use === 'church' && b.w > b.d,
      yaw = b.yaw + (turned ? Math.PI / 2 : 0),
      stop = stopBeside(x, z, wish.label);
    if (coast(x, z) < 25) return undefined;
    for (let back = 0; back <= most; back += 1.5) {
      const px = x - Math.sin(b.yaw) * back,
        pz = z - Math.cos(b.yaw) * back;
      if (!p.free(px, pz, wish.w, wish.d, yaw, 1.4)) continue;
      const ground = corners(px, pz, wish.w, wish.d, yaw).map((q) => land.drawn(q.x, q.z)),
        low = Math.min(...ground),
        high = Math.max(...ground);
      if (high - low > STEEPEST) continue;
      const spot = stop ?? { x: px, z: pz, label: wish.label ?? 'a house' };
      p.build(wish, px, pz, yaw, { ...spot, label: spot.label });
      const made = p.buildings.at(-1)!;
      // The upper side stands on the ground, and the lower one on a wall.
      made.y = high - 0.1;
      made.foot = high - low + 0.3;
      done.add(b);
      if (b.use) named.push({ use: b.use, name: b.name, building: made });
      if (stop && (wish.kind === 'house' || wish.kind === 'shop')) homes.push(made);
      return made;
    }
    return undefined;
  };

  // The heart of the village: where most things with a name are.
  const known = map.buildings.filter((b) => b.use && b.use !== 'fuel' && streetNear(b.x, b.z)),
    crowd = (b: PlaceBuilding) => known.filter((o) => Math.hypot(o.x - b.x, o.z - b.z) < 400).length,
    lived = map.buildings.filter((b) => b.kind === 'house' && streetNear(b.x, b.z)),
    heart =
      known.reduce<PlaceBuilding | undefined>((best, b) => (best && crowd(best) >= crowd(b) ? best : b), undefined) ??
      lived.reduce<PlaceBuilding | undefined>(
        (best, b) => (best && Math.hypot(best.x, best.z) <= Math.hypot(b.x, b.z) ? best : b),
        undefined,
      ) ??
      map.buildings[0],
    fromHeart = (b: PlaceBuilding) => Math.hypot(b.x - heart.x, b.z - heart.z);

  const roles = {} as Record<Role, Building>;
  const apart = (b: PlaceBuilding) => {
    const stop = stopBeside(b.x, b.z);
    return !!stop && Object.values(roles).every((r) => Math.hypot(r.stop.x - stop.x, r.stop.z - stop.z) > APART);
  };
  for (const [role, { from, look }] of Object.entries(ROLES) as [Role, (typeof ROLES)[Role]][]) {
    // One with a name is the one that people mean. What is only similar has to be near.
    const rank = (b: PlaceBuilding) => from.indexOf(b.use!) * 1500 + fromHeart(b) + (b.name ? 0 : 500),
      real = known
        .filter((b) => from.includes(b.use!) && !done.has(b) && (b.use === from[0] || fromHeart(b) < NEAR_ENOUGH))
        .sort((a, b) => rank(a) - rank(b)),
      // Nobody has a police station in a small village. Then a big house near the middle becomes one.
      others = lived
        .filter((b) => !b.use && !done.has(b))
        .sort((a, b) => fromHeart(a) - a.w * a.d - (fromHeart(b) - b.w * b.d));
    for (const b of [...real, ...others, ...map.buildings]) {
      const sign = b.use === from[0] && b.name && role !== 'garage' ? b.name.toLocaleUpperCase() : look.sign,
        made =
          done.has(b) || !apart(b)
            ? undefined
            : place(b, { ...look, sign, label: b.use === from[0] ? b.name : undefined }, 26);
      if (!made) continue;
      roles[role] = made;
      break;
    }
    if (!roles[role]) throw new Error(`There is no room on this map for a ${role}.`);
  }
  const { rng } = p;
  for (const b of map.buildings.filter((b) => b.use && !done.has(b)))
    if (!named.some((n) => n.use === b.use && Math.hypot(n.building.x - b.x, n.building.z - b.z) < SAME && !b.name))
      place(b, dress(b, rng));
  const rest = map.buildings.filter((b) => !b.use && !done.has(b)).sort((a, b) => b.w * b.d - a.w * a.d);
  for (const kind of ['house', 'hall', 'shed'] as const)
    for (const b of rest) if (b.kind === kind) place(b, dress(b, rng));
  // The biggest church is the one that everybody knows.
  const size = ({ building: { w, d } }: Named) => w * d,
    isRole = ({ building }: Named) => Number(Object.values(roles).includes(building));
  named.sort((a, b) => isRole(b) - isRole(a) || size(b) - size(a));
  return { roles, named, homes };
}

/** Fields as rows of rectangles, laid along the longest side of each real field. */
function plantFields(p: Planner, map: PlaceMap) {
  const crops: Crop[] = ['wheat', 'corn', 'cabbage', 'sunflower', 'soil', 'wheat', 'wheat', 'corn'],
    w = 88,
    d = 58;
  for (const [k, shape] of map.fields.entries()) {
    let long = 0,
      turn = 0;
    for (let i = 1; i < shape.length; i++) {
      const dx = shape[i][0] - shape[i - 1][0],
        dz = shape[i][1] - shape[i - 1][1],
        l = Math.hypot(dx, dz);
      if (l > long) {
        long = l;
        turn = Math.atan2(-dz, dx);
      }
    }
    const { west, east, north, south } = edgesOf(shape),
      mx = (west + east) / 2,
      mz = (north + south) / 2,
      reach = Math.hypot(east - west, south - north) / 2,
      c = Math.cos(turn),
      s = Math.sin(turn),
      crop = crops[Math.floor(chance(k, 5, 91) * crops.length)];
    for (let i = -Math.ceil(reach / w); i <= reach / w; i++)
      for (let j = -Math.ceil(reach / d); j <= reach / d; j++) {
        const a = i * (w + 2),
          b = j * (d + 2),
          x = mx + a * c + b * s,
          z = mz - a * s + b * c,
          spots = [...corners(x, z, w, d, turn), { x, z }];
        if (
          !spots.every((q) => isInside(shape, q.x, q.z) && coast(q.x, q.z) > 60 && inRegion('forest', q.x, q.z) < 0.2)
        )
          continue;
        const high = spots.map((q) => land.drawn(q.x, q.z));
        if (Math.max(...high) - Math.min(...high) > 9 || !p.free(x, z, w, d, turn, 3)) continue;
        p.reserve(x, z, w, d, turn);
        p.fields.push({ x, z, w, d, yaw: turn, crop });
      }
  }
}

/** Lamps, trees, bins: what makes a street a place where somebody lives. */
function furnish(p: Planner, named: readonly Named[]) {
  const { rng } = p;
  let side: 1 | -1 = 1;
  for (const road of land.roads.roads) {
    if (!isStreet(road)) continue;
    for (let s = 14; s < road.length - 10; s += 34) {
      const at = p.beside(road, s, side, road.half + 1);
      side = side > 0 ? -1 : 1;
      if (!inVillage(at.x, at.z) || land.roads.near(at.x, at.z, 0.4) || land.roads.overAt(at.x, at.z, 3)) continue;
      p.prop('lamp', at.x, at.z, at.yaw);
      const luck = rng();
      if (luck > 0.3) continue;
      const other = p.beside(road, s + 9, side, road.half + 1.2);
      if (!p.free(other.x, other.z, 1.2, 1.2, 0, 0.4)) continue;
      p.prop(
        luck < 0.13 ? 'bin' : luck < 0.2 ? 'hydrant' : luck < 0.26 ? 'mailbox' : 'bench',
        other.x,
        other.z,
        other.yaw,
      );
    }
  }
  for (const b of [...p.buildings]) {
    if (b.kind !== 'house') continue;
    for (let i = 0; i < 3; i++) {
      const a = rng() * 6.283,
        r = Math.max(b.w, b.d) / 2 + between(rng, 3, 9);
      p.tree(
        b.x + Math.sin(a) * r,
        b.z + Math.cos(a) * r,
        rng() < 0.45 ? 'bush' : rng() < 0.2 ? 'pine' : 'broad',
        between(rng, 0.6, 1.05),
        1.6,
      );
    }
  }
  for (const { building: b, use } of named)
    if (use !== 'fuel')
      for (const along of [-1, 1]) {
        const yaw = b.yaw ?? 0,
          x = b.x + Math.sin(yaw) * (b.d / 2 + 1.6) + Math.cos(yaw) * along * b.w * 0.36,
          z = b.z + Math.cos(yaw) * (b.d / 2 + 1.6) - Math.sin(yaw) * along * b.w * 0.36;
        if (p.free(x, z, 1, 1, 0, 0.6)) p.prop(along > 0 ? 'bench' : 'bin', x, z, yaw);
      }
}

let country: PlaceCountry | undefined;
/** All that people have built on the map of a real place. Always the same for the same file. */
export function planPlace(): PlaceCountry {
  if (country) return country;
  const map = chosenPlace()!,
    p = new Planner(makeRng(77)),
    { roles, named, homes } = build(p, map);
  if (homes.length < FEWEST) throw new Error('There are too few houses on this map for the jobs.');
  plantFields(p, map);
  furnish(p, named);
  const crops = p.fields.map((f) => ({
      x: f.x,
      z: f.z,
      r: Math.hypot(f.w, f.d) / 2 + 2,
      q: corners(f.x, f.z, f.w + 3, f.d + 3, f.yaw),
    })),
    walls = p.buildings.map((b) => ({ x: b.x, z: b.z, r: Math.hypot(b.w, b.d) / 2 + 1.5 })),
    // Asked for every plant of the map, so only what is in the same square is looked at.
    CELL = 64,
    cells = new Map<string, { round: typeof walls; fields: typeof crops }>();
  const file = <T extends { x: number; z: number; r: number }>(all: T[], into: 'round' | 'fields') => {
    for (const o of all)
      for (let i = Math.floor((o.x - o.r) / CELL); i <= Math.floor((o.x + o.r) / CELL); i++)
        for (let j = Math.floor((o.z - o.r) / CELL); j <= Math.floor((o.z + o.r) / CELL); j++) {
          const key = `${i},${j}`,
            cell = cells.get(key) ?? { round: [], fields: [] };
          cells.set(key, cell);
          (cell[into] as unknown as T[]).push(o);
        }
  };
  file(crops, 'fields');
  file(walls, 'round');
  country = {
    buildings: p.buildings,
    props: p.props,
    trees: p.trees,
    fields: p.fields,
    gates: [],
    squares: [],
    taken(x, z) {
      const cell = cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`);
      return (
        !!cell &&
        (cell.round.some((w) => Math.hypot(w.x - x, w.z - z) < w.r) ||
          cell.fields.some(({ q }) =>
            isInside(
              q.map((c) => [c.x, c.z] as const),
              x,
              z,
            ),
          ))
      );
    },
    roles,
    named,
    homes,
  };
  return country;
}
export const isWet = (x: number, z: number) => freshWater(x, z) !== undefined || coast(x, z) < 6;
