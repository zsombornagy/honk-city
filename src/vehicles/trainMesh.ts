import * as THREE from 'three';
import { Batch } from '../graphics/batch';
import { patch, swap } from '../graphics/shaders';
import { detail, PAINT_FINISH, shiny } from './materials';
import type { Pose } from './ride';

const GREEN = 0x1f6a45,
  RED = 0xc23428,
  CREAM = 0xf3e6c6,
  BRASS = 0xe0b04a,
  BLACK = 0x1d1f24,
  GREY = 0x8d949b,
  ROOF = 0x59606a,
  COAL = 0x17181b;
/** Middle of the boiler over the rails, its radius, and the radius of the big wheels. */
const BOILER = 2.35,
  ROUND = 0.92;
export const WHEEL = 0.78;
/** Where the big wheels are, seen from the middle of the engine. */
const AXLES = [-1.75, 0.1, 1.95];
/** From the middle of a big wheel to the pin that the rod holds. */
const CRANK = 0.36;
/** Middle of the chimney: height and how far ahead. */
export const CHIMNEY = { up: 4.25, ahead: 3.55 };

/** The cars of the train: metres from the middle of the engine to the middle of each, and half of its length. */
export const ENGINE_HALF = 5,
  CARS = [
    { ahead: -8.2, half: 2.6 },
    { ahead: -17.4, half: 6.2 },
    { ahead: -30.3, half: 6.2 },
    { ahead: -43.2, half: 6.2 },
  ] as const;

const HALF_TURN = Math.PI / 2;
/** Something round that lies along the train. */
const lying = (points: [number, number][], sides = 32) =>
  new THREE.LatheGeometry(
    points.map(([r, y]) => new THREE.Vector2(r, y)),
    sides,
  ).rotateX(HALF_TURN);

/** Small wheels on their axle, for everything that is pulled. */
function bogie(b: Batch, z: number, r = 0.46, frame = true) {
  for (const s of [-1, 1]) {
    b.add(new THREE.CylinderGeometry(r, r, 0.12, 20), 0x6a6f76, s * 0.75, r, z, 0, 0, HALF_TURN)
      .add(new THREE.CylinderGeometry(r * 0.72, r * 0.72, 0.13, 20), 0x2a2d33, s * 0.755, r, z, 0, 0, HALF_TURN)
      .add(new THREE.CylinderGeometry(0.1, 0.1, 0.16, 10), GREY, s * 0.78, r, z, 0, 0, HALF_TURN);
    if (frame) b.box(BLACK, 0.12, 0.26, 0.5, s * 0.94, r - 0.1, z);
  }
  b.add(new THREE.CylinderGeometry(0.07, 0.07, 1.5, 8), BLACK, 0, r, z, 0, 0, HALF_TURN);
}
/** Bumpers and the hook between two cars. */
function ends(b: Batch, half: number, front = true, back = true) {
  for (const [end, there] of [
    [1, front],
    [-1, back],
  ] as const) {
    if (!there) continue;
    b.box(BLACK, 2.4, 0.4, 0.16, 0, 0.85, end * (half - 0.36));
    for (const s of [-0.8, 0.8])
      b.add(new THREE.CylinderGeometry(0.09, 0.09, 0.36, 10), GREY, s, 1.05, end * (half - 0.2), HALF_TURN).add(
        new THREE.CylinderGeometry(0.23, 0.23, 0.06, 18),
        GREY,
        s,
        1.05,
        end * (half - 0.03),
        HALF_TURN,
      );
    b.box(GREY, 0.12, 0.12, 0.5, 0, 0.95, end * (half - 0.05));
  }
}

/** A roof: a curved plate with its highest line along the middle, at height 0. */
function arch(wide: number, long: number, r: number, thick = 0.07) {
  const half = Math.asin(wide / 2 / r),
    shape = new THREE.Shape()
      .absarc(0, -r, r, Math.PI / 2 - half, Math.PI / 2 + half, false)
      .absarc(0, -r, r - thick, Math.PI / 2 + half, Math.PI / 2 - half, true);
  return new THREE.ExtrudeGeometry(shape, { depth: long, bevelEnabled: false, curveSegments: 20 }).translate(
    0,
    0,
    -long / 2,
  );
}
const paint = () => new THREE.MeshPhysicalMaterial({ ...PAINT_FINISH, vertexColors: true });
/** Windows of the coaches: dark by day, and at night somebody has switched on the light. */
const windows = () =>
  patch(
    new THREE.MeshStandardMaterial({ color: 0x24343d, roughness: 0.06, metalness: 0.3, envMapIntensity: 1.3 }),
    'coach-windows',
    (shader) => {
      shader.fragmentShader = swap(
        shader.fragmentShader,
        '#include <emissivemap_fragment>',
        'totalEmissiveRadiance += vec3(1.0, 0.66, 0.3) * 1.15 * townLamps;',
      );
    },
  );

function makeEngine(colors: THREE.Material) {
  const group = new THREE.Group(),
    body = new Batch(),
    black = new Batch(),
    brass = new Batch();
  body.add(
    lying([
      [ROUND, -1.7],
      [ROUND, 2.9],
    ]),
    GREEN,
    0,
    BOILER,
    0,
  );
  black
    .add(
      lying([
        [ROUND + 0.05, 2.85],
        [ROUND + 0.05, 4.2],
        [ROUND - 0.03, 4.3],
        [0.02, 4.38],
      ]),
      BLACK,
      0,
      BOILER,
      0,
    )
    .add(new THREE.TorusGeometry(0.62, 0.035, 8, 32), GREY, 0, BOILER, 4.36)
    .box(GREY, 1, 0.07, 0.05, 0, BOILER - 0.04, 4.4)
    // The chimney, wide at its top
    .turned(
      BLACK,
      [
        [0.42, 0],
        [0.28, 0.16],
        [0.26, 0.75],
        [0.36, 0.95],
        [0.38, 1.1],
        [0.27, 1.1],
        [0.2, 0.7],
      ],
      0,
      3.18,
      CHIMNEY.ahead,
      24,
    )
    // What carries it all
    .box(BLACK, 1.1, 0.5, 9, 0, 0.9, -0.1)
    .box(0x2c2f35, 1.5, 0.9, 1.5, 0, 0.9, 3.4);
  brass.turned(
    BRASS,
    [
      [0.29, 0],
      [0.4, 0.03],
      [0.4, 0.1],
      [0.3, 0.13],
    ],
    0,
    4.12,
    CHIMNEY.ahead,
    24,
  );
  for (const z of [-1.5, -0.3, 1.1, 2.75])
    brass.add(new THREE.TorusGeometry(ROUND + 0.012, 0.028, 8, 40), BRASS, 0, BOILER, z);
  // Steam dome, and the box for the sand
  brass.turned(
    BRASS,
    [
      [0.5, 0],
      [0.36, 0.12],
      [0.35, 0.5],
      [0.27, 0.68],
      [0.1, 0.78],
      [0, 0.79],
    ],
    0,
    3.12,
    0.45,
    28,
  );
  body.turned(
    GREEN,
    [
      [0.46, 0],
      [0.33, 0.1],
      [0.33, 0.4],
      [0.22, 0.55],
      [0, 0.6],
    ],
    0,
    3.14,
    2,
    24,
  );
  // Whistle and pipes
  for (const [x, h] of [
    [-0.12, 0.42],
    [0, 0.5],
    [0.12, 0.36],
  ])
    brass.cylinder(BRASS, 0.045, 0.045, h, x, 3.24, -1.2, 10);
  for (const s of [-1, 1]) {
    brass.add(new THREE.CylinderGeometry(0.03, 0.03, 4.6, 8), BRASS, s * (ROUND + 0.09), BOILER + 0.42, 0.7, HALF_TURN);
    // The plank to walk on, red below it
    body.box(RED, 0.72, 0.09, 7.6, s * 1.08, 1.72, 0.6).box(RED, 0.05, 0.2, 7.6, s * 1.42, 1.58, 0.6);
    // Cylinders in front, with their lids
    body.add(new THREE.CylinderGeometry(0.36, 0.36, 1.15, 24), GREEN, s * 1.12, 0.98, 3.35, HALF_TURN);
    brass.add(new THREE.CylinderGeometry(0.3, 0.3, 1.2, 24), BRASS, s * 1.12, 0.98, 3.35, HALF_TURN);
    black
      .add(new THREE.CylinderGeometry(0.045, 0.045, 1.2, 8), GREY, s * 1.14, 0.98, 2.3, HALF_TURN)
      .box(GREY, 0.08, 0.07, 1.5, s * 1.14, 1.12, 2.15)
      .box(BLACK, 0.5, 0.9, 1.1, s * 0.98, 0.82, -2.7);
    // Curved plates over the big wheels
    for (const z of AXLES)
      body.add(
        new THREE.CylinderGeometry(WHEEL + 0.14, WHEEL + 0.14, 0.3, 24, 1, true, -1, 2)
          .rotateX(-HALF_TURN)
          .rotateY(HALF_TURN),
        RED,
        s * 0.92,
        WHEEL,
        z,
      );
    // Steps to the cab
    black
      .box(BLACK, 0.4, 0.05, 0.4, s * 1.2, 0.55, -4.2)
      .box(BLACK, 0.4, 0.05, 0.4, s * 1.2, 1, -4.2)
      .box(BLACK, 0.05, 1.1, 0.4, s * 1.02, 0.55, -4.2);
  }
  // The cab: open at the back and over the boiler, so that one sees where the train goes
  for (const s of [-1, 1]) {
    body
      .box(GREEN, 0.09, 1.35, 2.7, s * 1.34, 1.5, -3.15)
      .box(GREEN, 0.09, 1, 0.22, s * 1.34, 2.85, -1.91)
      .box(GREEN, 0.09, 1, 0.22, s * 1.34, 2.85, -4.39)
      .box(CREAM, 0.1, 0.06, 2.3, s * 1.345, 2.84, -3.15)
      .box(CREAM, 0.1, 0.05, 2.3, s * 1.345, 1.7, -3.15);
    // Front wall beside the boiler
    body.box(GREEN, 0.44, 1.75, 0.09, s * 1.14, 1.5, -1.84);
    brass.add(new THREE.TorusGeometry(0.17, 0.03, 8, 24), BRASS, s * 1.14, 2.95, -1.78);
  }
  body.box(GREEN, 2.7, 0.09, 2.9, 0, 1.45, -3.15);
  body.add(arch(2.95, 3.3, 2.1), ROOF, 0, 4.36, -3.25);
  // What a driver has in front of the knees: the fire, taps and a gauge
  black
    .add(new THREE.CylinderGeometry(ROUND, ROUND, 0.1, 28), BLACK, 0, BOILER, -1.74, HALF_TURN)
    .box(0xff8a2a, 0.42, 0.3, 0.04, 0, 1.95, -1.82);
  for (const [x, y] of [
    [-0.36, 2.72],
    [0.36, 2.72],
    [0, 2.86],
  ])
    brass
      .add(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 20), BRASS, x, y, -1.82, HALF_TURN)
      .add(new THREE.CylinderGeometry(0.105, 0.105, 0.06, 20), CREAM, x, y, -1.825, HALF_TURN);
  // The front: red beam, two lamps, and a plate that pushes cows aside
  body.box(RED, 2.6, 0.42, 0.2, 0, 0.86, 4.55);
  for (const s of [-0.8, 0.8]) {
    brass.add(new THREE.CylinderGeometry(0.2, 0.16, 0.26, 20), BRASS, s, 1.52, 4.5, HALF_TURN);
    black
      .add(new THREE.CylinderGeometry(0.09, 0.09, 0.3, 10), GREY, s, 1.06, 4.76, HALF_TURN)
      .add(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 18), GREY, s, 1.06, 4.93, HALF_TURN);
  }
  for (let i = -5; i <= 5; i++)
    body.add(new THREE.BoxGeometry(0.09, 0.75, 0.07), RED, i * 0.2, 0.48, 4.98 - Math.abs(i) * 0.075, -0.45, 0, 0);
  bogie(black, 3.55, 0.4, false);
  bogie(black, 4.1, 0.4, false);
  bogie(black, -3.7, 0.46, false);
  group.add(body.mesh(colors)!, black.mesh(detail)!, brass.mesh(shiny)!);

  const glass = new Batch();
  for (const s of [-0.8, 0.8]) glass.add(new THREE.CircleGeometry(0.16, 20), 0xffffff, s, 1.52, 4.64);
  const shine = glass.mesh(
    new THREE.MeshStandardMaterial({ color: 0xfff6dc, emissive: 0xffe9b0, emissiveIntensity: 0.9 }),
    false,
  )!;
  group.add(shine);

  // Big wheels with spokes, and the rod that holds them together
  const wheel = new Batch();
  for (const s of [-1, 1]) {
    // The other side is a quarter of a turn ahead, as on real engines.
    const quarter = s > 0 ? 0 : HALF_TURN;
    wheel
      .add(new THREE.TorusGeometry(WHEEL - 0.07, 0.07, 8, 36).rotateY(HALF_TURN), GREY, s * 0.76, 0, 0)
      .add(new THREE.CylinderGeometry(0.16, 0.16, 0.2, 16), RED, s * 0.78, 0, 0, 0, 0, HALF_TURN);
    for (let i = 0; i < 6; i++)
      wheel.add(new THREE.BoxGeometry(0.07, 2 * (WHEEL - 0.1), 0.07), RED, s * 0.76, 0, 0, (i * Math.PI) / 6);
    wheel.add(
      new THREE.BoxGeometry(0.09, 0.34, 0.62),
      RED,
      s * 0.76,
      -Math.cos(quarter) * 0.45,
      -Math.sin(quarter) * 0.45,
      quarter,
    );
    wheel.add(
      new THREE.CylinderGeometry(0.07, 0.07, 0.24, 10),
      GREY,
      s * 0.9,
      Math.cos(quarter) * CRANK,
      Math.sin(quarter) * CRANK,
      0,
      0,
      HALF_TURN,
    );
  }
  wheel.add(new THREE.CylinderGeometry(0.08, 0.08, 1.5, 8), BLACK, 0, 0, 0, 0, 0, HALF_TURN);
  const shape = wheel.geometry()!,
    wheels = AXLES.map((z) => {
      const m = new THREE.Mesh(shape, detail);
      m.position.set(0, WHEEL, z);
      m.castShadow = true;
      group.add(m);
      return m;
    });
  const rods = [1, -1].map((s) => {
    const b = new Batch().box(0xc6ccd2, 0.06, 0.13, AXLES[2] - AXLES[0] + 0.3, 0, -0.065, AXLES[1]),
      m = b.mesh(shiny)!;
    m.position.x = s * 1.02;
    group.add(m);
    return m;
  });
  return { group, wheels, rods };
}

function makeTender(colors: THREE.Material) {
  const group = new THREE.Group(),
    { half } = CARS[0],
    body = new Batch(),
    black = new Batch();
  body
    .box(GREEN, 2.6, 1.45, half * 2 - 0.7, 0, 1.1, -0.05)
    .box(CREAM, 2.62, 0.05, half * 2 - 1.1, 0, 2.3, -0.05)
    .box(CREAM, 2.62, 0.05, half * 2 - 1.1, 0, 1.3, -0.05);
  black.box(BLACK, 2.2, 0.3, half * 2 - 0.5, 0, 0.8, 0);
  // Coal, in lumps
  for (let i = 0; i < 46; i++) {
    const x = Math.sin(i * 12.9) * 1.02,
      z = Math.sin(i * 7.7 + 1) * 1.75,
      up = 0.28 * (1 - Math.abs(x) / 1.3) * (1 - Math.abs(z) / 2.4);
    black.add(new THREE.IcosahedronGeometry(0.3 + 0.1 * Math.sin(i * 3.1), 0), COAL, x, 2.5 + up, z, i, i * 2);
  }
  for (const z of [-1.5, 0, 1.5]) bogie(black, z);
  ends(black, half, false);
  group.add(body.mesh(colors)!, black.mesh(detail)!);
  return group;
}

function coachShapes() {
  const { half } = CARS[1],
    long = half * 2 - 0.6,
    body = new Batch(),
    black = new Batch(),
    panes = new Batch();
  body.soft(RED, 2.8, 1.2, long, 0, 0.98, 0, 0.08).soft(CREAM, 2.78, 1.32, long - 0.02, 0, 2.12, 0, 0.06);
  // A roof that is a piece of a big round tube
  body.add(
    new THREE.CylinderGeometry(2.25, 2.25, long + 0.25, 28, 1, false, -0.72, 1.44).rotateX(-HALF_TURN),
    ROOF,
    0,
    1.76,
    0,
  );
  black.box(BLACK, 2.3, 0.3, long, 0, 0.72, 0).box(0x3a3d44, 1.5, 0.35, 2.6, 0, 0.45, 0);
  for (const s of [-1, 1]) {
    black.box(BRASS, 0.03, 0.05, long - 0.1, s * 1.4, 2.12, 0);
    for (let i = 0; i < 6; i++) {
      const z = (i - 2.5) * 1.55;
      panes.box(0xffffff, 0.03, 0.86, 1.14, s * 1.395, 2.36, z);
      black.box(BRASS, 0.025, 0.05, 1.24, s * 1.405, 3.22, z).box(BRASS, 0.025, 0.05, 1.24, s * 1.405, 2.31, z);
    }
    // A door at each end
    for (const e of [-1, 1]) {
      const z = e * (long / 2 - 0.72);
      black
        .box(BRASS, 0.03, 0.12, 0.04, s * 1.42, 1.9, z - 0.3)
        .box(0x8f261d, 0.025, 2.2, 0.035, s * 1.4, 1.08, z - 0.45)
        .box(0x8f261d, 0.025, 2.2, 0.035, s * 1.4, 1.08, z + 0.45);
      panes.box(0xffffff, 0.03, 0.8, 0.56, s * 1.395, 2.4, z);
      black.box(BLACK, 0.3, 0.05, 0.9, s * 1.28, 0.62, z);
    }
  }
  for (const e of [-1, 1]) black.box(0x4a2a22, 1.3, 2.2, 0.32, 0, 1.05, e * (long / 2 + 0.12));
  for (const z of [-half * 0.62 - 0.8, -half * 0.62 + 0.8, half * 0.62 - 0.8, half * 0.62 + 0.8]) bogie(black, z);
  ends(black, half);
  return { body: body.geometry()!, black: black.geometry()!, panes: panes.geometry()! };
}

/** The floor of the goods waggon, in metres over the rails, and from one place on it to the next. */
export const WAGGON_FLOOR = 1.22;
const PLACES_APART = 3.85;
/** Where a place on the goods waggon is, seen from its middle: 0 is in front. */
export const placeAhead = (place: number) => (1 - place) * PLACES_APART;

/** An open waggon with low walls at its ends and posts at its sides, so that one sees what is on it. */
function makeWaggon(colors: THREE.Material) {
  const group = new THREE.Group(),
    { half } = CARS[3],
    long = half * 2 - 0.6,
    body = new Batch(),
    black = new Batch();
  body.box(RED, 2.84, 0.26, long, 0, WAGGON_FLOOR - 0.32, 0);
  for (let i = 0; i < 29; i++)
    black.box(i % 3 ? 0x9a6f45 : 0x8a613b, 2.7, 0.06, long / 29 - 0.02, 0, WAGGON_FLOOR - 0.06, ((i - 14) * long) / 29);
  for (const e of [-1, 1]) body.box(RED, 2.84, 0.7, 0.1, 0, WAGGON_FLOOR, e * (long / 2 - 0.05));
  for (const s of [-1, 1]) {
    body.box(CREAM, 0.03, 0.05, long - 0.1, s * 1.43, WAGGON_FLOOR - 0.2, 0);
    // Posts between the loads, and at the ends
    for (const z of [-1.5, -0.5, 0.5, 1.5])
      black.box(BLACK, 0.08, 0.85, 0.1, s * 1.36, WAGGON_FLOOR - 0.1, z * PLACES_APART);
  }
  black.box(BLACK, 2, 0.28, long, 0, 0.66, 0);
  for (const z of [-half * 0.62 - 0.8, -half * 0.62 + 0.8, half * 0.62 - 0.8, half * 0.62 + 0.8]) bogie(black, z);
  ends(black, half);
  group.add(body.mesh(colors)!, black.mesh(detail)!);
  return group;
}

/** The Kettle Express: a steam engine with its coal, two coaches and a goods waggon. Everything stands on its rails at height 0 and looks along +z. */
export class TrainMesh {
  readonly root = new THREE.Group();
  private readonly engine: ReturnType<typeof makeEngine>;
  private readonly cars: THREE.Group[];

  constructor() {
    const colors = paint(),
      glass = windows(),
      { body, black, panes } = coachShapes();
    this.engine = makeEngine(colors);
    const coach = () => {
      const group = new THREE.Group();
      for (const [shape, material] of [
        [body, colors],
        [black, detail],
        [panes, glass],
      ] as const) {
        const mesh = new THREE.Mesh(shape, material);
        mesh.castShadow = material !== glass;
        mesh.receiveShadow = true;
        group.add(mesh);
      }
      return group;
    };
    this.cars = [this.engine.group, makeTender(colors), coach(), coach(), makeWaggon(colors)];
    for (const car of this.cars) car.rotation.order = 'YXZ';
    // Red lamps at the very end
    const end = new Batch();
    for (const s of [-1, 1]) end.ball(0xff3020, 0.12, s * 1.05, 1.35, -CARS[3].half + 0.24, 10);
    this.cars[4].add(end.mesh(new THREE.MeshBasicMaterial({ color: 0xe02a18 }), false)!);
    this.root.add(...this.cars);
  }
  /** `poses` are those of the engine and of every car behind it; `rolled` is how far the train has come, in metres. */
  show(poses: readonly Omit<Pose, 'speed'>[], up: number, rolled: number) {
    poses.forEach(({ x, y, z, yaw, pitch }, i) => {
      this.cars[i].position.set(x, y + up, z);
      this.cars[i].rotation.set(pitch, yaw, 0, 'YXZ');
    });
    const turn = rolled / WHEEL;
    for (const wheel of this.engine.wheels) wheel.rotation.x = turn;
    this.engine.rods.forEach((rod, i) => {
      const a = turn + (i ? HALF_TURN : 0);
      rod.position.y = WHEEL + Math.cos(a) * CRANK;
      rod.position.z = Math.sin(a) * CRANK;
    });
  }
}
