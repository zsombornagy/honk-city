import * as THREE from 'three';
import { Batch } from '../../graphics/batch';
import { surface } from '../../graphics/textures';
import { signMesh } from '../buildings/sign';
import type { Collider } from '../colliders';
import { lampGlass, metal, plain } from '../materials';
import { FIELD, GOAL, STADIUM, WALL } from '../plan';

const { x: X, z: Z, y: FLOOR, length: LONG, width: WIDE } = FIELD;
/** The turf lies over the drawn ground, and the paint over the turf. */
const TOP = FLOOR + 0.1;
const WHITE = 0xf4f1e8,
  CONCRETE = 0xb9b5aa,
  /** The western team and the eastern one. */
  SIDES = [0xf2553d, 0x2f8fd0] as const,
  CROWD = [0xf2553d, 0x2f8fd0, 0xffc93c, 0x7ed957, 0xf4f1e8, 0xc77dff, 0xff8ad8];

const flat = (material: THREE.MeshStandardMaterial, layer: number) => {
  material.polygonOffset = true;
  material.polygonOffsetFactor = material.polygonOffsetUnits = -2 * layer;
  return material;
};
const sheet = (w: number, d: number) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);

/** The walls: middle, size along x and along z. The short ones have a hole for the goal, the southern one a gate. */
function walls(): { x: number; z: number; w: number; d: number; side?: 0 | 1 }[] {
  const t = WALL.thick,
    all: ReturnType<typeof walls> = [{ x: X, z: Z - WIDE - t / 2, w: LONG * 2 + t * 2, d: t }],
    half = (LONG + t - WALL.gate) / 2;
  for (const s of [-1, 1]) {
    const side = s < 0 ? 0 : 1,
      short = WIDE - GOAL.half;
    all.push({ x: X + s * (WALL.gate + half), z: Z + WIDE + t / 2, w: half * 2, d: t });
    for (const e of [-1, 1])
      all.push({ x: X + s * (LONG + t / 2), z: Z + e * (GOAL.half + short / 2), w: t, d: short, side });
    // The box of the goal
    all.push({ x: X + s * (LONG + GOAL.deep + t / 2), z: Z, w: t, d: GOAL.half * 2 + t * 2, side });
    for (const e of [-1, 1])
      all.push({ x: X + s * (LONG + GOAL.deep / 2 + t / 2), z: Z + e * (GOAL.half + t / 2), w: GOAL.deep, d: t, side });
  }
  return all;
}

function turf(): THREE.Object3D[] {
  const grass = new Batch(),
    paint = new Batch(),
    stripes = 12,
    wide = (LONG * 2) / stripes;
  // Mown to and fro
  for (let i = 0; i < stripes; i++)
    grass.ground(i % 2 ? 0x6fae4e : 0x7fbd5b, sheet(wide, WIDE * 2), X - LONG + (i + 0.5) * wide, TOP, Z);
  for (const s of [-1, 1])
    grass.ground(0x8a8f96, sheet(GOAL.deep, GOAL.half * 2), X + s * (LONG + GOAL.deep / 2), TOP, Z);
  // From the gate to the road
  grass.ground(0x8a8f96, sheet(WALL.gate * 2, 9), X, TOP, Z + WIDE + 4.5);
  const line = (x: number, z: number, w: number, d: number) => paint.add(sheet(w, d), WHITE, X + x, TOP + 0.01, Z + z);
  line(0, 0, 0.35, WIDE * 2);
  paint.add(new THREE.RingGeometry(9, 9.35, 48).rotateX(-Math.PI / 2), WHITE, X, TOP + 0.01, Z);
  for (const s of [-1, 1]) {
    line(s * (LONG - 0.4), 0, 0.35, GOAL.half * 2);
    line(s * (LONG - 12), 0, 0.35, GOAL.half * 2 + 8);
    for (const e of [-1, 1]) line(s * (LONG - 6), e * (GOAL.half + 4), 12, 0.35);
  }
  return [grass.mesh(flat(surface('grass').clone(), 1), false)!, paint.mesh(flat(plain.clone(), 2), false)!];
}

function buildings(): THREE.Object3D[] {
  const solid = new Batch(),
    steel = new Batch(),
    light = new Batch();
  for (const { x, z, w, d, side } of walls()) {
    const color = side === undefined ? CONCRETE : SIDES[side];
    solid.origin(0, 0, 0).wall(color, w, WALL.high + 1, d, x, FLOOR - 1, z);
    solid.soft(WHITE, w + 0.16, 0.22, d + 0.16, x, FLOOR + WALL.high, z, 0.05);
  }
  for (const s of [-1, 1]) {
    const gx = X + s * LONG,
      color = SIDES[s < 0 ? 0 : 1];
    // The frame of the goal, and a net of thin rods
    for (const e of [-1, 1]) solid.cylinder(color, 0.32, 0.32, GOAL.high, gx, FLOOR, Z + e * (GOAL.half + 0.3), 14);
    solid.add(
      new THREE.CylinderGeometry(0.32, 0.32, GOAL.half * 2 + 1.2, 14).rotateX(Math.PI / 2),
      color,
      gx,
      FLOOR + GOAL.high,
      Z,
    );
    for (let k = -4; k <= 4; k++)
      steel.add(
        new THREE.CylinderGeometry(0.05, 0.05, Math.hypot(GOAL.deep, GOAL.high - WALL.high), 5).rotateZ(
          s * Math.atan2(GOAL.deep, GOAL.high - WALL.high),
        ),
        WHITE,
        gx + (s * GOAL.deep) / 2,
        FLOOR + (GOAL.high + WALL.high) / 2,
        Z + (k * GOAL.half) / 4,
      );
    for (let k = 1; k < 5; k++)
      steel.add(
        new THREE.CylinderGeometry(0.05, 0.05, GOAL.half * 2, 5).rotateX(Math.PI / 2),
        WHITE,
        gx + (s * GOAL.deep * k) / 5,
        FLOOR + GOAL.high - ((GOAL.high - WALL.high) * k) / 5,
        Z,
      );
  }
  // Steps with an audience behind the long wall in the north, and beside both goals
  const people = (x: number, y: number, z: number, k: number) => {
    const color = CROWD[((k * 7 + Math.floor(x + z)) % CROWD.length) & 7] ?? CROWD[0];
    solid.ball(color, 0.38, x, y + 0.45, z, 7).ball(0xe8b48c, 0.26, x, y + 1.05, z, 7);
  };
  for (let row = 0; row < 5; row++) {
    const y = FLOOR + WALL.high + row * 0.85,
      z = Z - WIDE - 2.2 - row * 1.7;
    solid.wall(row % 2 ? 0xa8a49a : CONCRETE, LONG * 2, y - FLOOR + 1, 1.7, X, FLOOR - 1, z);
    for (let k = 0; k < 44; k++) if ((k * 13 + row * 7) % 5) people(X - LONG + 1.4 + k * 2.15, y, z, k + row);
  }
  for (const s of [-1, 1])
    for (const e of [-1, 1]) {
      // Lamps on high masts at the four corners
      const mx = X + s * (LONG + 6),
        mz = Z + e * (WIDE + 5);
      steel.cylinder(GREY, 0.18, 0.34, 17, mx, FLOOR, mz, 10);
      solid.box(DARK, 3.6, 1.8, 0.5, mx, FLOOR + 16.4, mz, e > 0 ? Math.PI : 0);
      for (const a of [-1, 0, 1])
        for (const b of [0, 1]) light.ball(0xfff4d0, 0.34, mx + a * 1.05, FLOOR + 16.9 + b * 0.8, mz - e * 0.3, 10);
    }
  const sign = signMesh(STADIUM.name.toUpperCase().replace('THE ', ''), 13, 2.4, '#d23a2c');
  sign.position.set(X, FLOOR + 6.4, Z + WIDE + 1.2);
  for (const s of [-1, 1]) solid.box(0xd23a2c, 0.8, 6, 0.8, X + s * (WALL.gate + 0.5), FLOOR, Z + WIDE + 0.8);
  solid.box(0xd23a2c, WALL.gate * 2 + 2, 0.5, 0.8, X, FLOOR + 5, Z + WIDE + 0.8);
  return [solid.mesh(plain)!, steel.mesh(metal)!, light.mesh(lampGlass)!, sign];
}
const GREY = 0x8d949b,
  DARK = 0x2a2e36;

/** The stadium. What is played in it belongs to the game. */
export function makeStadium(): THREE.Object3D[] {
  return [...turf(), ...buildings()];
}
/** One cannot drive through its walls, its steps and its masts. */
export function stadiumWalls(): Collider[] {
  const box = (x: number, z: number, w: number, d: number, h: number): Collider => ({
    x,
    z,
    hw: w / 2,
    hd: d / 2,
    high: FLOOR + h,
  });
  return [
    ...walls().map(({ x, z, w, d }) => box(x, z, w, d, WALL.high)),
    box(X, Z - WIDE - 5.6, LONG * 2, 8.6, WALL.high + 4),
    ...[-1, 1].flatMap((s) => [
      box(X + s * (WALL.gate + 0.5), Z + WIDE + 0.8, 0.8, 0.8, 6),
      ...[-1, 1].map((e) => ({ ...box(X + s * (LONG + 6), Z + e * (WIDE + 5), 0.7, 0.7, 17), r: 0.35 })),
    ]),
  ];
}
