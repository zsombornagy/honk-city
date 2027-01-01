import * as THREE from 'three';
import { Batch } from '../graphics/batch';

/** What a plane is made of. All planes of one kind share it, because every friend who flies has one. */
export interface PlaneShape {
  /** Painted parts, and those of black rubber. */
  body: THREE.BufferGeometry;
  rubber?: THREE.BufferGeometry;
  glass: THREE.BufferGeometry;
  /** Where propellers turn, and how large they are: 1 is a little more than a metre. */
  propellers: readonly { at: readonly [x: number, y: number, z: number]; size: number }[];
  /** Where fire comes out at the back. */
  flames: readonly (readonly [x: number, y: number, z: number])[];
}

const WHITE = 0xf6f1e6,
  GREY = 0x8d949b,
  DARK = 0x2a2e36,
  BLACK = 0x1d1f24;

/** Turned like on a lathe and then laid down: y becomes z. `flat` presses it together from above. */
const lathe = (points: readonly (readonly [radius: number, along: number])[], flat = 1, around = 32) =>
  new THREE.LatheGeometry(
    points.map(([r, y]) => new THREE.Vector2(r, y)),
    around,
  )
    .rotateX(Math.PI / 2)
    .scale(1, flat, 1);

/** A thin wing with these corners, seen from above: x to the side and z ahead. */
function blade(corners: readonly (readonly [x: number, z: number])[], thick: number) {
  const shape = new THREE.Shape(corners.map(([x, z]) => new THREE.Vector2(x, z)));
  return new THREE.ExtrudeGeometry(shape, {
    depth: thick,
    bevelEnabled: true,
    bevelThickness: thick * 0.5,
    bevelSize: thick * 0.8,
    bevelSegments: 2,
  })
    .translate(0, 0, -thick / 2)
    .rotateX(Math.PI / 2);
}
const mirrored = (corners: readonly (readonly [number, number])[], side: number) =>
  (side > 0 ? [...corners] : [...corners].reverse()).map(([x, z]) => [x * side, z] as const);

/** Like a kettle that somebody has taught to fly: a long nose, wings that point backwards, and fire at the back. */
export function jetShape(): PlaneShape {
  const BLUE = 0x2f6fd0,
    ORANGE = 0xff8a2a,
    HIGH = 1.5,
    body = new Batch();
  body.add(
    lathe(
      [
        [0.02, 5.6],
        [0.13, 5.1],
        [0.36, 4],
        [0.62, 2.6],
        [0.8, 1],
        [0.86, -0.8],
        [0.84, -2.6],
        [0.7, -4],
      ],
      0.92,
    ),
    BLUE,
    0,
    HIGH,
    0,
  );
  body.add(
    lathe([
      [0.02, 5.62],
      [0.135, 5.08],
      [0.27, 4.45],
    ]),
    ORANGE,
    0,
    HIGH,
    0.01,
  );
  // The pipe at the back, and the dark inside of it
  body.add(
    lathe([
      [0.72, -3.9],
      [0.66, -4.5],
      [0.56, -4.62],
      [0.5, -4.4],
    ]),
    DARK,
    0,
    HIGH,
    0,
  );
  const wing = [
      [0.5, 1.5],
      [4.1, -2.1],
      [4.1, -3],
      [0.5, -2.7],
    ] as const,
    tip = [
      [3.55, -1.6],
      [4.2, -2.2],
      [4.2, -3.1],
      [3.55, -3],
    ] as const,
    tail = [
      [0.4, -3],
      [2, -4.2],
      [2, -4.8],
      [0.4, -4.3],
    ] as const;
  for (const s of [-1, 1]) {
    body
      .add(blade(mirrored(wing, s), 0.12), BLUE, 0, HIGH - 0.18, 0)
      .add(blade(mirrored(tip, s), 0.14), ORANGE, 0, HIGH - 0.18, 0)
      .add(blade(mirrored(tail, s), 0.09), WHITE, 0, HIGH + 0.1, 0)
      // Mouths for the air
      .soft(BLUE, 0.5, 0.62, 2.6, s * 0.86, HIGH - 0.38, 0.5, 0.16)
      .soft(BLACK, 0.34, 0.44, 0.1, s * 0.88, HIGH - 0.29, 1.8, 0.04)
      // Two fins that lean outwards
      .add(
        new THREE.BoxGeometry(0.1, 1.5, 1.15).translate(0, 0.75, -0.3),
        WHITE,
        s * 0.55,
        HIGH + 0.35,
        -3.5,
        -0.3,
        0,
        -s * 0.3,
      )
      .add(
        new THREE.BoxGeometry(0.11, 0.35, 0.9).translate(0, 1.45, -0.42),
        ORANGE,
        s * 0.55,
        HIGH + 0.35,
        -3.5,
        -0.3,
        0,
        -s * 0.3,
      )
      .add(new THREE.CylinderGeometry(0.06, 0.06, 1, 8), GREY, s * 0.95, 0.75, -1.2);
  }
  body
    .add(new THREE.CylinderGeometry(0.05, 0.05, 0.95, 8), GREY, 0, 0.72, 2.9)
    .soft(0x6b4630, 0.6, 0.6, 0.18, 0, HIGH + 0.45, 0.75, 0.07);
  const rubber = new Batch();
  for (const [x, z, r] of [
    [-0.95, -1.2, 0.34],
    [0.95, -1.2, 0.34],
    [0, 2.9, 0.26],
  ])
    rubber.add(new THREE.CylinderGeometry(r, r, 0.22, 18), BLACK, x, r, z, 0, 0, Math.PI / 2);
  return {
    body: body.geometry()!,
    rubber: rubber.geometry()!,
    glass: new THREE.SphereGeometry(1, 24, 14).scale(0.5, 0.52, 1.25).translate(0, HIGH + 0.62, 1.5),
    propellers: [],
    flames: [[0, HIGH, -4.5]],
  };
}

/** A fat yellow boat with a wing on its back, an engine on each side and floats below. */
export function seaplaneShape(): PlaneShape {
  const YELLOW = 0xf7b52c,
    TEAL = 0x2a9d9a,
    HIGH = 2.15,
    WING = 1.35,
    body = new Batch();
  body.add(
    lathe(
      [
        [0.02, -5],
        [0.22, -4.8],
        [0.5, -3.3],
        [0.92, -1.4],
        [1.05, 0.2],
        [1.02, 1.8],
        [0.84, 2.9],
        [0.5, 3.6],
        [0.02, 3.85],
      ],
      1.05,
    ),
    YELLOW,
    0,
    HIGH,
    0,
  );
  body.soft(TEAL, 2.12, 0.26, 4.6, 0, HIGH - 0.35, 0.1, 0.1);
  body
    .soft(YELLOW, 11.4, 0.2, 1.7, 0, HIGH + WING, 0.35, 0.09)
    .add(new THREE.BoxGeometry(0.12, 1.7, 1.2), YELLOW, 0, HIGH + 1.15, -4.35, -0.25)
    .soft(TEAL, 0.14, 0.4, 1, 0, HIGH + 1.95, -4.6, 0.05)
    .soft(YELLOW, 4, 0.12, 1, 0, HIGH + 0.85, -4.35, 0.05);
  for (const s of [-1, 1]) {
    body
      .soft(TEAL, 1, 0.22, 1.72, s * 5.3, HIGH + WING, 0.35, 0.09)
      .soft(TEAL, 0.5, 0.13, 1.02, s * 1.8, HIGH + 0.85, -4.35, 0.05)
      // An engine under each half of the wing
      .add(
        lathe([
          [0.02, -1.3],
          [0.3, -1],
          [0.46, 0],
          [0.46, 0.8],
          [0.3, 1.05],
          [0.02, 1.1],
        ]),
        TEAL,
        s * 2.5,
        HIGH + WING - 0.1,
        0.9,
      )
      .add(new THREE.ConeGeometry(0.17, 0.35, 14), WHITE, s * 2.5, HIGH + WING - 0.1, 2.15, Math.PI / 2)
      // Floats like two small boats, on legs
      .add(new THREE.SphereGeometry(1, 20, 12).scale(0.42, 0.4, 2.9), WHITE, s * 1.75, 0.42, 0.5)
      .soft(TEAL, 0.3, 0.1, 3.4, s * 1.75, 0.78, 0.4, 0.04);
    for (const z of [-0.8, 1.5])
      body.add(new THREE.CylinderGeometry(0.06, 0.06, 1.55, 8), GREY, s * 1.3, 1.35, z, 0, 0, s * 0.62);
  }
  body.soft(0x6b4630, 0.9, 0.7, 0.2, 0, HIGH + 0.4, 1, 0.08);
  // Small wheels at the floats: it lands on the runway as well
  const rubber = new Batch();
  for (const s of [-1, 1])
    for (const z of [-0.6, 1.6])
      rubber.add(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 16), BLACK, s * 2.2, 0.24, z, 0, 0, Math.PI / 2);
  return {
    body: body.geometry()!,
    rubber: rubber.geometry()!,
    glass: new THREE.SphereGeometry(1, 24, 14).scale(0.86, 0.62, 1.05).translate(0, HIGH + 0.62, 1.95),
    propellers: [-1, 1].map((s) => ({ at: [s * 2.5, HIGH + WING - 0.1, 2.1] as const, size: 0.85 })),
    flames: [],
  };
}
