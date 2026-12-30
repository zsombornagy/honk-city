import type * as THREE from 'three';
import { Batch } from '../../graphics/batch';
import { metal, plain } from '../materials';
import { onTrack, RAILWAY, type RoadPoint } from '../plan';
import { LOOKS, type Look, Strips } from './roadMeshes';
import { beam, type Station, stations, sweep } from './sweep';

/** From the middle of the track to the middle of each rail. */
export const RAIL_OUT = 0.75;
/** Top of the rails over the height in the plan. The wheels of the train roll here. */
export const RAIL_TOP = 0.2;
const PLANKS = 0.17,
  WOOD = 0x6b4a32;

/** Sleepers are painted, because there are five thousand of them. From far away they are only a darker middle. */
const BED: Look = {
  surface: 'asphalt',
  color: 0xa89f92,
  shoulder: 0x8b8470,
  paint: `
  float tie = fract(along / 0.68), blurred = smoothstep(0.12, 0.6, fwidth(along / 0.68));
  float beam = mix(smoothstep(0.2, 0.25, tie) * smoothstep(0.62, 0.57, tie), 0.38, blurred) * smoothstep(1.28, 1.24, abs(across));
  float stones = texture2D(noise, vWorld.xz * 1.7).r;
  diffuseColor.rgb *= 0.62 + 0.75 * stones;
  // The stones lie a little higher than the wood, so there is a shadow at both sides of it
  float edge = smoothstep(0.1, 0.0, min(abs(tie - 0.2), abs(tie - 0.62))) * step(abs(across), 1.3) * (1.0 - blurred);
  diffuseColor.rgb *= 1.0 - 0.45 * edge;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.082, 0.052) * (0.7 + 0.6 * texture2D(noise, vWorld.xz * 0.9).g), beam);`,
};

/** The line has no end: its first and its last point look in the same direction. */
function aroundIsland(points: readonly RoadPoint[]): Station[] {
  return stations([points[points.length - 2], ...points, points[1]]).slice(1, -1);
}
/** A piece of the rails with a point at every metre or so. */
function piece(from: number, to: number, step = 1): Station[] {
  const { track } = RAILWAY!,
    count = Math.max(1, Math.round((to - from) / step));
  return Array.from({ length: count + 1 }, (_, i) => {
    const s = from + ((to - from) * i) / count,
      { x, y, z, dx, dz } = onTrack(track, s);
    return { x, y, z, s, rx: -dz, rz: dx };
  });
}
/** Metres along the rails that a road covers, from its middle to its edge: more when it comes at an angle. */
export function halfOfCrossing({
  road,
  roadS,
  s,
}: {
  road: { points: RoadPoint[]; half: number };
  roadS: number;
  s: number;
}) {
  const i = road.points.findIndex((p) => p.s > roadS),
    a = road.points[i - 1],
    b = road.points[i],
    { dx, dz } = onTrack(RAILWAY!.track, s);
  return road.half / Math.abs(((b.x - a.x) * dz - (b.z - a.z) * dx) / (b.s - a.s));
}

/** The paved places in front of the stations, and the ways from there to the road. Where they meet, the road is on top. */
function makeYards(): THREE.Object3D[] {
  const yards = new Strips(LOOKS.lane, -2),
    drives = new Strips({ ...LOOKS.lane, paint: '' }, -1);
  for (const { yard, drive } of RAILWAY!.stations) {
    yards.road(stations(yard.points), yard, [0, 0], () => false);
    drives.road(stations(drive.points), drive, [0, 0], () => false);
  }
  return [yards.mesh('yards'), drives.mesh('drives')];
}

/** The bed of stones, the rails, and the planks where a road crosses. */
export function makeTracks(): THREE.Object3D[] {
  const { track, crossings } = RAILWAY!,
    { points } = track,
    line = aroundIsland(points),
    bed = new Strips(BED, 0),
    rust = new Batch(),
    shine = new Batch(),
    wood = new Batch();
  const gaps = crossings.map((c) => ({ s: c.s, half: halfOfCrossing(c) }));
  // Under a road the stones lie a little lower: so they end where the asphalt begins, at any angle.
  const low = line.map((p) => {
    const k = Math.min(1, Math.max(0, ...gaps.map((g) => g.half + 3 - Math.abs(g.s - p.s))));
    return { ...p, y: p.y - 0.07 * k };
  });
  bed.road(low, track, [100, 100], (i) => !!points[i].over);
  for (const side of [-1, 1]) {
    rust.shape(sweep(line, beam(side * RAIL_OUT, 0, 0.13, RAIL_TOP - 0.03), 0x7a5644));
    shine.shape(sweep(line, beam(side * RAIL_OUT, RAIL_TOP - 0.04, 0.08, 0.04), 0xd5d9dc));
  }
  for (const { s, half } of gaps) {
    const across = piece(s - half - 0.6, s + half + 0.6);
    // One board between the rails, and one on each side that goes down to the road
    wood.shape(sweep(across, beam(0, 0, RAIL_OUT * 2 - 0.24, PLANKS), WOOD, 6.4, true));
    for (const side of [-1, 1]) {
      const near = side * (RAIL_OUT + 0.1),
        far = side * 2.1,
        board: [number, number][] = [
          [near, 0],
          [near, PLANKS],
          [far - side * 0.6, PLANKS],
          [far, 0.05],
          [far, 0],
          [near, 0],
        ];
      wood.shape(sweep(across, side > 0 ? board : board.reverse(), 0x5f412b, 6.4, true));
    }
  }
  return [
    ...makeYards(),
    bed.mesh('rails'),
    rust.mesh(plain, false)!,
    shine.mesh(metal, false)!,
    wood.mesh(plain, false)!,
  ];
}
