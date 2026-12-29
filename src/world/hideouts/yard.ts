import * as THREE from 'three';
import { damp, makeRng } from '../../core/math';
import { Batch } from '../../graphics/batch';
import { surface } from '../../graphics/textures';
import { signMesh } from '../buildings/sign';
import { type Collider, turnedBox } from '../colliders';
import { DRAWN } from '../island/terrain';
import { plain } from '../materials';
import { fromYard, HIDEOUTS, land, YARD } from '../plan';

const { x: MX, z: MZ, yaw: YAW } = HIDEOUTS.yard;
const { half: HALF, door: DOOR, height: HIGH } = YARD;
const THICK = 0.55,
  BRICK = 0x9c5a44,
  STONE = 0xb8ab92;

/** The parts of the wall as [middle to the right, middle to the front, width, depth]. The last one only looks solid. */
const WALLS: [number, number, number, number][] = [
  [0, -HALF, HALF * 2 + THICK, THICK],
  [-HALF, 0, THICK, HALF * 2],
  [HALF, 0, THICK, HALF * 2],
  [-(HALF + DOOR) / 2, HALF, HALF - DOOR, THICK],
  [(HALF + DOOR) / 2, HALF, HALF - DOOR, THICK],
  [0, HALF, DOOR * 2, THICK],
];
const c = Math.cos(YAW),
  s = Math.sin(YAW);
const place = (a: number, f: number) => ({ x: MX + a * c + f * s, z: MZ - a * s + f * c });

/** All walls but the one that is none. */
export const yardWalls = (): Collider[] =>
  WALLS.slice(0, -1).map(([a, f, w, d]) => {
    const { x, z } = place(a, f);
    return turnedBox(x, z, w, d, YAW);
  });

/** An old yard without a gate. In it a broom does its work and needs nobody for that. */
export class Yard {
  readonly group = new THREE.Group();
  private readonly broom: THREE.Mesh;
  private readonly leaves: THREE.InstancedMesh;
  private readonly floor = land.drawn(MX, MZ) + DRAWN;
  /** Seconds that the broom pretends to be an ordinary one. */
  private plays = 0;
  private fallen = 0;
  private clock = 0;
  private wasIn = false;
  private stroke = 0;
  onWall: (x: number, y: number, z: number) => void = () => {};
  onBroom: () => void = () => {};
  /** Every stroke over the stones, for the sound. */
  onStroke: () => void = () => {};

  constructor() {
    const y = this.floor,
      walls = new Batch().origin(MX, y - 0.4, MZ, YAW),
      caps = new Batch().origin(MX, y, MZ, YAW),
      ground = new Batch().origin(MX, y - 0.35, MZ, YAW);
    for (const [a, f, w, d] of WALLS) {
      walls.wall(BRICK, w, HIGH + 0.4, d, a, 0, f);
      caps.box(STONE, w + (w > d ? 0 : 0.16), 0.16, d + (w > d ? 0.16 : 0), a, HIGH, f);
    }
    for (const [a, f] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      caps.box(STONE, 0.9, HIGH + 0.45, 0.9, a * HALF, 0, f * HALF).ball(STONE, 0.34, a * HALF, HIGH + 0.7, f * HALF);
    ground.wall(0xa79c88, HALF * 2, 0.4, HALF * 2);
    // Somebody drives in and out here: the tyres have left their marks up to the wall.
    for (const side of [-1, 1])
      for (let i = 0; i < 9; i++)
        caps.box(0x4d4436, 0.3, 0.02, 1.27, side * 0.78, 0.015, HALF + 0.9 + i * 1.25, side * 0.02 * i);
    const rng = makeRng(12);
    // A bench, a lantern and a heap of leaves that never gets smaller
    caps.box(0x7a5536, 2.4, 0.1, 0.55, -4.6, 0.5, -HALF + 1).box(0x7a5536, 2.4, 0.5, 0.08, -4.6, 0.66, -HALF + 0.75);
    for (const x of [-5.6, -3.6]) caps.box(0x3c3a40, 0.1, 0.5, 0.5, x, 0, -HALF + 1);
    for (let i = 0; i < 70; i++) {
      const a = rng() * 6.3,
        r = rng() ** 0.6 * 1.3;
      caps.box(LEAF[i % 4], 0.2, 0.03, 0.14, 5.2 + Math.sin(a) * r, (1.3 - r) * 0.35, -5.2 + Math.cos(a) * r, a);
    }
    const sign = signMesh('7½', 0.75, 0.6, '#2b2b31', '#ffd98a'),
      at = place(-DOOR - 1.1, HALF + THICK / 2 + 0.03);
    sign.position.set(at.x, y + 2.1, at.z);
    sign.rotation.y = YAW;
    this.group.add(walls.mesh(surface('bricks'))!, caps.mesh(plain)!, ground.mesh(surface('paving'), false)!, sign);

    const stick = new Batch()
      .cylinder(0x8a5e38, 0.035, 0.04, 1.75, 0, 0.55, 0, 8)
      .turned(0xc9a04e, [
        [0.24, 0],
        [0.2, 0.25],
        [0.11, 0.55],
        [0.05, 0.66],
      ])
      .turned(0xb0463a, [
        [0.15, 0.42],
        [0.125, 0.5],
      ]);
    this.broom = stick.mesh(plain)!;
    this.group.add(this.broom);
    this.leaves = new THREE.InstancedMesh(new Batch().box(0xffffff, 0.2, 0.03, 0.14).geometry()!, plain, 26);
    this.leaves.frustumCulled = false;
    const color = new THREE.Color();
    for (let i = 0; i < this.leaves.count; i++) this.leaves.setColorAt(i, color.set(LEAF[i % 4]));
    this.group.add(this.leaves);
    this.animate(0);
  }

  /** Whether the broom works or lies there as if it had never moved. */
  get working() {
    return this.plays <= 0;
  }
  honk(x: number, z: number) {
    if (Math.hypot(x - MX, z - MZ) < 20) this.plays = 5;
  }
  update(dt: number, car: { x: number; y: number; z: number }) {
    const [a, f] = fromYard(car.x, car.z),
      inside = Math.abs(a) < HALF && Math.abs(f) < HALF,
      low = car.y < this.floor + HIGH;
    // Through the wall, in or out. Over it does not count.
    if (inside !== this.wasIn && low && Math.abs(a) < DOOR && f > HALF - 2) this.onWall(car.x, this.floor + 1, car.z);
    this.wasIn = inside;
    if (inside && low) this.onBroom();
    this.plays = Math.max(0, this.plays - dt);
    this.animate(dt);
  }
  private animate(dt: number) {
    if (this.working) this.clock += dt;
    this.fallen = damp(this.fallen, this.working ? 0 : 1, this.working ? 4 : 9, dt);
    const t = this.clock,
      // Up and down the yard in long rows
      a = Math.sin(t * 0.23) * 5,
      f = Math.sin(t * 0.61 + 1) * 4.4,
      swing = Math.sin(t * 3.4),
      { x, z } = place(a + swing * 0.45 * (1 - this.fallen), f);
    const stroke = Math.floor((t * 3.4) / Math.PI);
    if (stroke !== this.stroke && this.working) this.onStroke();
    this.stroke = stroke;
    this.broom.position.set(
      x,
      this.floor + 0.05 + this.fallen * 0.1 + Math.abs(Math.cos(t * 3.4)) * 0.12 * (1 - this.fallen),
      z,
    );
    this.broom.rotation.set(this.fallen * 1.5, YAW + Math.sin(t * 0.4) * 0.6, -swing * 0.38 * (1 - this.fallen), 'YXZ');
    for (let i = 0; i < this.leaves.count; i++) {
      // Leaves jump up behind the broom and lie down again.
      const late = t - (i % 13) * 0.21,
        b = place(
          Math.sin(late * 0.23) * 5 + Math.sin(late * 3.4) * 0.6 + Math.sin(i * 7) * 0.7,
          Math.sin(late * 0.61 + 1) * 4.4 + Math.cos(i * 5) * 0.7,
        );
      P.set(b.x, this.floor + 0.05 + Math.max(0, Math.sin(late * 5 + i)) * 0.35 * (1 - this.fallen), b.z);
      Q.setFromEuler(E.set(Math.sin(late * 6 + i) * 0.6 * (1 - this.fallen), i + late * 1.5, 0));
      this.leaves.setMatrixAt(i, M.compose(P, Q, ONE));
    }
    this.leaves.instanceMatrix.needsUpdate = true;
  }
}
const LEAF = [0xd98a2e, 0xc2562e, 0xe0b23c, 0xa8683a];
const M = new THREE.Matrix4(),
  P = new THREE.Vector3(),
  Q = new THREE.Quaternion(),
  E = new THREE.Euler(),
  ONE = new THREE.Vector3(1, 1, 1);
