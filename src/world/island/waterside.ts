import * as THREE from 'three';
import { makeRng } from '../../core/math';
import { Batch } from '../../graphics/batch';
import { mix } from '../buildings/colors';
import type { Collider } from '../colliders';
import { lampGlass, plain } from '../materials';
import {
  BAR,
  BARREL,
  BEACH,
  BOATS,
  type Boat,
  FISHING,
  freshWater,
  LAKE,
  land,
  POLE,
  type Point,
  shore,
  waterWays,
} from '../plan';
import { pathMesh } from './pathMesh';
import { DRAWN } from './terrain';

const WOOD = 0xa9794c,
  LONG = 3.6;
/** From the rim over the bilge to the keel and up again: part of the half width, and height. */
const RIB: readonly (readonly [number, number])[] = [
  [-1, 0.62],
  [-0.86, 0.24],
  [-0.4, 0.03],
  [0, 0],
  [0.4, 0.03],
  [0.86, 0.24],
  [1, 0.62],
];
/** The skin of a boat, `thin` times as wide. Seen from outside, or from inside. */
function hull(thin: number, inside: boolean): THREE.BufferGeometry {
  const rows = 10,
    position: number[] = [],
    index: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const t = (i / rows) * 2 - 1,
      // Pointed in front, and cut off at the back
      half = 0.72 * thin * (t > 0 ? Math.sqrt(1 - t ** 2.6) : 1 - 0.28 * t * t),
      rise = 0.22 * Math.max(0, t) ** 2;
    for (const [x, y] of RIB)
      position.push(x * half, y * (1 - 0.1 * (1 - thin)) + rise + (inside ? 0.05 : 0), (t * LONG) / 2);
  }
  const n = RIB.length;
  for (let i = 0; i < rows; i++)
    for (let k = 0; k < n - 1; k++) {
      const a = i * n + k,
        [b, c, d] = [a + 1, a + n, a + n + 1];
      index.push(...(inside ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
const groundAt = (x: number, z: number) =>
  Math.hypot(x - BEACH.x, z - BEACH.z) < 60 ? 0.02 : land.drawn(x, z) + DRAWN;

function drawBoat(b: Batch, { x, z, yaw, color, over }: Boat) {
  const m = new THREE.Matrix4().makeRotationFromEuler(
    new THREE.Euler(over ? 0 : 0.07, yaw, over ? Math.PI + 0.12 : 0.1, 'YXZ'),
  );
  b.at = m.setPosition(x, groundAt(x, z) + (over ? 0.66 : 0), z);
  b.add(hull(1, false), color).add(hull(0.93, true), WOOD);
  b.box(mix(color, 0, 0.3), 1.03, 0.5, 0.06, 0, 0.1, -LONG / 2 + 0.03);
  for (const t of [-0.9, 0.1]) b.box(mix(WOOD, 0, 0.15), 1.24, 0.05, 0.26, 0, 0.4, t);
  for (const s of [-1, 1])
    b.add(new THREE.CylinderGeometry(0.025, 0.025, 2.3, 6), 0xd9b98a, s * 0.3, 0.5, -0.2, Math.PI / 2, 0.06 * s);
}

/** Reeds at the south bank of the lake, in clumps with gaps where one gets to the water. */
function drawReeds(b: Batch) {
  const rng = makeRng(61);
  b.origin(0, 0, 0);
  for (let x = 52; x < 158; x += 2.2) {
    // Around the fishing spot two clumps, like a door. Elsewhere by chance.
    const from = Math.abs(x - FISHING.x),
      thick = from < 2.6 ? 0 : from < 6 ? 1 : Math.sin(x * 0.21) + Math.sin(x * 0.083 + 1) > 0.35 ? 0.75 : 0;
    if (!thick || BOATS.some((o) => Math.abs(o.x - x) < 1.9)) continue;
    let z = -735;
    while (freshWater(x, z) === undefined && z > -800) z -= 0.5;
    for (let i = 0; i < 42 * thick; i++) {
      const px = x + (rng() - 0.5) * 2.6,
        pz = z - 1.2 + (rng() - 0.5) * 2.8,
        high = 1.1 + rng() * 0.9,
        green = [0x6f8f45, 0x85a052, 0xa3a860, 0x5d7f3f][Math.floor(rng() * 4)],
        y = Math.max(groundAt(px, pz), LAKE.level - 0.5);
      b.add(
        new THREE.ConeGeometry(0.028, high, 3),
        green,
        px,
        y + high / 2,
        pz,
        (rng() - 0.5) * 0.3,
        0,
        (rng() - 0.5) * 0.3,
      );
      if (i % 5 === 0) b.cylinder(0x6b4a2e, 0.035, 0.035, 0.22, px, y + high * 0.92, pz, 5);
    }
  }
}

/** Two towels, and what the last high tide has left: shells, pebbles and seaweed in a broken line. */
export function beachThings() {
  const b = new Batch(),
    rng = makeRng(62);
  for (const [dx, dz, yaw, color] of [
    [-1.2, 1.6, 0.25, 0xf2c14e],
    [6.9, 1.2, -0.3, 0x58b3a8],
  ]) {
    b.origin(BEACH.x + dx, 0.03, BEACH.z + dz, yaw);
    for (let i = 0; i < 6; i++) b.box(i % 2 ? 0xfdf6e6 : color, 0.95, 0.025, 0.32, 0, 0, -0.8 + i * 0.32);
  }
  b.origin(0, 0, 0);
  for (let i = 0; i < 90; i++) {
    const x = BEACH.x - 26 + rng() * 62;
    if (Math.sin(x * 0.4) < -0.1) continue;
    // Where the wet sand begins. The shore has bends.
    let z = BEACH.z - 12;
    while (shore(x, z) < -1.3 && z < BEACH.z + 20) z += 0.1;
    z -= rng() * 0.8;
    const kind = rng();
    if (kind < 0.35)
      b.add(new THREE.SphereGeometry(0.22, 6, 3).scale(1.6, 0.12, 0.6), 0x4f6340, x, 0.03, z, 0, rng() * 3);
    else b.bead(kind < 0.8 ? 0x9c958a : 0xf4e6da, 0.05 + rng() * 0.06, x, 0.03, z);
  }
  return b;
}

/** Bulbs on a line from the bar to a pole at the tables. */
function drawLights(b: Batch, bulbs: Batch) {
  const from = new THREE.Vector3(BAR.x + 3.2, groundAt(BAR.x, BAR.z) + 3.1, BAR.z + 1),
    foot = POLE,
    ground = groundAt(foot.x, foot.z),
    to = new THREE.Vector3(foot.x, ground + 3, foot.z);
  b.origin(0, 0, 0).cylinder(0x6b4a34, 0.05, 0.07, 3.1, foot.x, ground, foot.z, 8);
  bulbs.origin(0, 0, 0);
  const sag = (t: number) =>
    from
      .clone()
      .lerp(to, t)
      .add(new THREE.Vector3(0, -0.55 * 4 * t * (1 - t), 0));
  b.add(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => sag(i / 8))), 16, 0.012, 4),
    0x2b2b2b,
  );
  for (let i = 1; i < 12; i++) {
    const { x, y, z } = sag(i / 12);
    bulbs.ball([0xffd9a0, 0xffb070, 0xffe6c0][i % 3], 0.07, x, y - 0.08, z, 8);
  }
}

/** What stands at the water and stays there. The rest can be knocked over: see `watersideProps`. */
export function makeWaterside(): THREE.Object3D[] {
  const things = new Batch(),
    reeds = new Batch(),
    beach = beachThings(),
    bulbs = new Batch();
  for (const boat of BOATS) drawBoat(boat.over ? beach : things, boat);
  drawReeds(reeds);
  const lights = new Batch();
  drawLights(lights, bulbs);
  return [
    things.mesh(plain)!,
    reeds.mesh(plain)!,
    beach.mesh(plain)!,
    lights.mesh(plain)!,
    bulbs.mesh(lampGlass, false)!,
    ...waterWays().map(({ path, flat }) => pathMesh([path], flat)!),
  ];
}
export function watersideWalls(): Collider[] {
  const post = ({ x, z }: Point, r: number, tall: number) => ({ x, z, hw: r, hd: r, r, high: groundAt(x, z) + tall });
  return [
    ...BOATS.map(({ x, z, yaw }) => {
      const dx = Math.sin(yaw) * (LONG / 2 - 0.5),
        dz = Math.cos(yaw) * (LONG / 2 - 0.5);
      return {
        x,
        z,
        hw: Math.abs(dx) + 0.6,
        hd: Math.abs(dz) + 0.6,
        r: 0.6,
        to: [dx, dz] as const,
        high: groundAt(x, z) + 0.8,
      };
    }),
    post(POLE, 0.15, 3.2),
    post(BARREL, 0.36, 1),
  ];
}
