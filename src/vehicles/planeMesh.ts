import * as THREE from 'three';
import { Batch } from '../graphics/batch';
import { dark, glass, PAINT_FINISH } from './materials';
import { jetShape, type PlaneShape, seaplaneShape } from './planeShapes';
import type { PlaneId } from './planes';
import { NO_PAINT } from './splats';

const RED = 0xd23a2c,
  WHITE = 0xf6f1e6,
  YELLOW = 0xffc43a,
  GREY = 0x8d949b,
  BLACK = 0x1d1f24;
/** Height of the middle of the body over the wheels. */
const MIDDLE = 1.45;
/** The hole for the pilot, from the back to the front, and its floor, all seen from the middle. */
const SEAT = [-0.85, 0.75],
  FLOOR = 0.15;
/** Where the propeller turns, in front of the middle. */
const NOSE = 3.35;

/** The small red one with an open seat. */
function stuntShape(): PlaneShape {
  const body = new Batch();
  // The body is turned like on a lathe and then laid down: y becomes z.
  const round = (color: number, points: [number, number][]) => {
    const g = new THREE.LatheGeometry(
        points.map(([r, y]) => new THREE.Vector2(r, y)),
        36,
      ).rotateX(Math.PI / 2),
      at = g.attributes.position;
    // Open where the pilot sits, or the round back of the plane would be all there is to see.
    for (let i = 0; i < at.count; i++)
      if (at.getZ(i) > SEAT[0] && at.getZ(i) < SEAT[1]) at.setY(i, Math.min(at.getY(i), FLOOR));
    g.computeVertexNormals();
    return body.add(g, color, 0, MIDDLE, 0);
  };
  round(RED, [
    [0.02, -4.3],
    [0.16, -4.2],
    [0.34, -3.2],
    [0.62, -1.7],
    [0.74, -0.9],
    [0.75, -0.8],
    [0.82, -0.2],
    [0.85, 0.3],
    [0.87, 0.72],
    [0.87, 0.78],
    [0.88, 1],
    [0.86, 2.1],
  ]);
  round(WHITE, [
    [0.865, 2.1],
    [0.88, 2.35],
    [0.84, 2.7],
  ]);
  round(YELLOW, [
    [0.84, 2.7],
    [0.78, 3],
    [0.6, 3.2],
    [0.3, 3.26],
    [0.02, 3.26],
  ]);
  // Wings that rise a little to their ends
  for (const s of [-1, 1]) {
    const wing = (color: number, from: number, to: number) => {
      const middle = (from + to) / 2;
      body.add(
        new THREE.SphereGeometry(1, 20, 10).scale((to - from) / 2 + 0.12, 0.1, 0.86 - middle * 0.035),
        color,
        s * middle,
        MIDDLE - 0.42 + middle * 0.07,
        0.75,
        0,
        0,
        s * 0.07,
      );
      body.add(
        new THREE.BoxGeometry(to - from, 0.13, 1.45 - middle * 0.06),
        color,
        s * middle,
        MIDDLE - 0.42 + middle * 0.07,
        0.75,
        0,
        0,
        s * 0.07,
      );
    };
    wing(RED, 0.5, 3.9);
    wing(WHITE, 3.9, 4.5);
    wing(YELLOW, 4.5, 5.2);
    // Tail, struts and wheels
    body
      .soft(RED, 1.5, 0.09, 0.85, s * 0.85, MIDDLE + 0.12, -3.75, 0.04)
      .soft(YELLOW, 0.3, 0.1, 0.86, s * 1.6, MIDDLE + 0.115, -3.75, 0.04)
      .add(new THREE.CylinderGeometry(0.06, 0.06, 1.05, 8), GREY, s * 1.05, 0.72, 1.35, 0, 0, s * 0.35)
      .ball(RED, 0.42, s * 1.22, 0.42, 1.35, 14);
  }
  body
    .add(new THREE.BoxGeometry(0.1, 1.35, 0.95), RED, 0, MIDDLE + 0.82, -3.8, -0.28)
    .soft(YELLOW, 0.11, 0.3, 0.8, 0, MIDDLE + 1.42, -4.02, 0.04)
    .add(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 8), GREY, 0, 0.5, -3.5)
    .add(new THREE.ConeGeometry(0.27, 0.55, 18), WHITE, 0, MIDDLE, NOSE + 0.16, Math.PI / 2)
    // The edge of the open seat, and the dashboard in front of it
    .add(new THREE.TorusGeometry(0.62, 0.09, 8, 24).scale(0.88, 1.5, 1), BLACK, 0, MIDDLE + 0.68, 0.1, Math.PI / 2)
    .soft(0x6b4630, 0.7, 0.75, 0.2, 0, MIDDLE + 0.35, -0.62, 0.08);
  // What the pilot looks at: a board with three dials, leaning towards the eyes
  const board = (g: THREE.BufferGeometry, color: number, x: number, up: number, out: number) =>
    body.add(g, color, x, MIDDLE + 0.86 + up * 0.94 + out * 0.34, 0.62 + up * 0.34 - out * 0.94, -0.35);
  board(new THREE.BoxGeometry(1.1, 0.34, 0.06), BLACK, 0, 0, 0);
  for (const [x, turn] of [
    [-0.33, 0.8],
    [0, -0.5],
    [0.33, -2],
  ]) {
    board(new THREE.CylinderGeometry(0.125, 0.125, 0.02, 24).rotateX(Math.PI / 2), WHITE, x, 0, 0.035);
    board(new THREE.BoxGeometry(0.018, 0.1, 0.02).translate(0, 0.04, 0).rotateZ(turn), RED, x, 0, 0.05);
  }

  const rubber = new Batch();
  for (const [x, y, z, r, w] of [
    [-1.22, 0.38, 1.35, 0.38, 0.24],
    [1.22, 0.38, 1.35, 0.38, 0.24],
    [0, 0.2, -3.5, 0.2, 0.14],
  ])
    rubber.add(new THREE.CylinderGeometry(r, r, w, 18), BLACK, x, y, z, 0, 0, Math.PI / 2);

  return {
    body: body.geometry()!,
    rubber: rubber.geometry()!,
    glass: new THREE.CylinderGeometry(0.52, 0.62, 0.5, 20, 1, true, -1.15, 2.3).translate(0, MIDDLE + 0.98, 0.62),
    propellers: [{ at: [0, MIDDLE, NOSE], size: 1 }],
    flames: [],
  };
}

const SHAPES: Record<PlaneId, () => PlaneShape> = { stunt: stuntShape, jet: jetShape, sea: seaplaneShape };
const known = new Map<PlaneId, PlaneShape>();
function shapeOf(id: PlaneId) {
  const shape = known.get(id) ?? SHAPES[id]();
  known.set(id, shape);
  return shape;
}
/** What all kinds share. */
function makeParts() {
  const blades = new Batch();
  for (const s of [-1, 1])
    blades
      .soft(BLACK, 0.2, 1.05, 0.06, 0, s > 0 ? 0.1 : -1.15, 0, 0.03)
      .soft(YELLOW, 0.21, 0.16, 0.065, 0, s > 0 ? 1.05 : -1.22, 0, 0.03);
  return {
    paint: new THREE.MeshPhysicalMaterial({ ...PAINT_FINISH, vertexColors: true }),
    blades: blades.geometry()!,
    disc: new THREE.CircleGeometry(1.22, 32),
    haze: new THREE.MeshBasicMaterial({
      color: 0xe8e4d8,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    // It points backwards, and its tip is the end.
    flame: new THREE.ConeGeometry(0.46, 1, 18, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5),
    fire: new THREE.MeshBasicMaterial({
      color: 0xffa040,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  };
}
let parts: ReturnType<typeof makeParts> | undefined;

/** A plane of one kind. It looks along +z and stands on its wheels or floats at height 0. */
export class PlaneMesh {
  readonly root = new THREE.Group();
  private readonly propellers: THREE.Mesh[] = [];
  /** What one sees of a propeller that turns fast. */
  private readonly blurs: THREE.Mesh[] = [];
  private readonly flames: THREE.Mesh[] = [];
  private turned = 0;
  private running = false;

  constructor(readonly id: PlaneId = 'stunt') {
    parts ??= makeParts();
    const { paint, blades, disc, haze, flame, fire } = parts,
      { body, rubber, glass: pane, propellers, flames } = shapeOf(id),
      solid = (shape: THREE.BufferGeometry, material: THREE.Material) => {
        const mesh = new THREE.Mesh(shape, material);
        mesh.castShadow = mesh.receiveShadow = true;
        return mesh;
      };
    this.root.add(solid(body, paint), new THREE.Mesh(pane, glass));
    if (rubber) this.root.add(solid(rubber, dark));
    for (const { at, size } of propellers) {
      const propeller = solid(blades, paint),
        blur = new THREE.Mesh(disc, haze);
      for (const m of [propeller, blur]) {
        m.position.set(...at);
        m.scale.setScalar(size);
      }
      blur.name = NO_PAINT;
      blur.visible = false;
      this.propellers.push(propeller);
      this.blurs.push(blur);
    }
    for (const at of flames) {
      const mesh = new THREE.Mesh(flame, fire);
      mesh.name = NO_PAINT;
      mesh.position.set(...at);
      mesh.visible = false;
      this.flames.push(mesh);
    }
    this.root.add(...this.propellers, ...this.blurs, ...this.flames);
    this.root.rotation.order = 'YXZ';
  }

  /** One sees the blades, and not only a blur. */
  get still() {
    return !this.running;
  }
  /** `power` is 0 when the engine is off. */
  animate(power: number, dt: number) {
    this.running = power > 0.25;
    // Not faster than a screen can show, or it seems to stand still.
    this.turned += Math.min(power * 45, 23) * dt;
    for (const [i, propeller] of this.propellers.entries()) {
      propeller.rotation.z = this.turned * (i % 2 ? -1 : 1);
      propeller.visible = !this.running;
      this.blurs[i].visible = this.running;
    }
    for (const f of this.flames) {
      f.visible = power > 0.3;
      // It flickers.
      f.scale.set(1, 1, 0.5 + power * 2.6 + Math.sin(this.turned * 7) * 0.25);
    }
  }
}
