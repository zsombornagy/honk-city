import * as THREE from 'three';
import type { Batch } from '../graphics/batch';
import type { PropKind } from './plan';

export interface PropDefinition {
  radius: number;
  /** Part of its speed that a car loses. */
  slows: number;
  sound: 'wood' | 'metal' | 'quack';
  /** How high and how fast it tumbles; 1 when it is left out. */
  lift?: number;
  spin?: number;
  /** Water shoots up where it stood. */
  sprays?: boolean;
  /** Takes others of its kind along, like bowling pins do. */
  topples?: boolean;
  /** It stands up again after so many seconds, when the player is so many metres away. */
  returns?: { after: number; away: number };
  draw(b: Batch): void;
}

/** The same colour in the shade: the lower side of a thin cloth. */
const mixed = (hex: number) => new THREE.Color(hex).multiplyScalar(0.72).getHex();

/** Where the float of the angler swims, seen from the seat: metres to the side, out over the water, and up. */
export const FLOAT = { side: 0.72, out: 3.9, up: -0.22 };

/** Everything that stands in the street and can be knocked over. */
export const PROPS: Record<PropKind, PropDefinition> = {
  cone: {
    radius: 0.35,
    slows: 0,
    sound: 'wood',
    draw: (b) =>
      b
        .soft(0x2a2b30, 0.72, 0.06, 0.72, 0, 0, 0, 0.03)
        .turned(0xff5f1f, [
          [0.27, 0.05],
          [0.255, 0.09],
          [0.06, 0.86],
          [0.05, 0.89],
          [0.0, 0.89],
        ])
        .turned(0xffffff, [
          [0.219, 0.28],
          [0.168, 0.46],
        ])
        .turned(0xffffff, [
          [0.146, 0.56],
          [0.111, 0.7],
        ]),
  },
  bin: {
    radius: 0.45,
    slows: 0.03,
    sound: 'metal',
    draw: (b) => {
      b.turned(0x2f7a4f, [
        [0.3, 0],
        [0.33, 0.04],
        [0.38, 0.98],
        [0.42, 1.0],
        [0.42, 1.06],
        [0.36, 1.06],
        [0.35, 0.9],
      ]);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        b.add(
          new THREE.BoxGeometry(0.035, 0.86, 0.03),
          0x3f9563,
          Math.sin(a) * 0.37,
          0.5,
          Math.cos(a) * 0.37,
          0.055,
          a,
        );
      }
      // A roof on four legs, with a hole for ice cream sticks
      b.turned(
        0x276a43,
        [
          [0.44, 1.26],
          [0.45, 1.3],
          [0.3, 1.42],
          [0.0, 1.46],
        ],
        0,
        0,
        0,
        24,
      );
      for (const [x, z] of [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ])
        b.box(0x276a43, 0.04, 0.24, 0.04, x * 0.27, 1.04, z * 0.27);
      b.cylinder(0x15161a, 0.35, 0.35, 0.02, 0, 0.98).soft(0xf4f1e8, 0.24, 0.24, 0.03, 0, 0.5, 0.385, 0.02);
    },
  },
  hydrant: {
    radius: 0.35,
    slows: 0.06,
    sound: 'metal',
    sprays: true,
    draw: (b) => {
      const red = 0xd8362b,
        cap = 0xf0c040;
      b.turned(red, [
        [0.27, 0],
        [0.27, 0.06],
        [0.19, 0.08],
        [0.175, 0.56],
        [0.23, 0.59],
        [0.23, 0.64],
        [0.2, 0.66],
        [0.17, 0.78],
        [0.08, 0.86],
        [0.0, 0.87],
      ]).cylinder(cap, 0.05, 0.06, 0.09, 0, 0.86, 0, 5);
      for (let i = 0; i < 8; i++)
        b.cylinder(0x8d9298, 0.018, 0.018, 0.03, Math.sin(i * 0.785) * 0.225, 0.06, Math.cos(i * 0.785) * 0.225, 6);
      for (const s of [-1, 1])
        b.add(new THREE.CylinderGeometry(0.075, 0.09, 0.14, 12), red, s * 0.21, 0.45, 0, 0, 0, Math.PI / 2)
          .add(new THREE.CylinderGeometry(0.095, 0.095, 0.05, 12), cap, s * 0.3, 0.45, 0, 0, 0, Math.PI / 2)
          .add(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 5), cap, s * 0.345, 0.45, 0, 0, 0, Math.PI / 2);
      b.add(new THREE.CylinderGeometry(0.11, 0.12, 0.12, 14), red, 0, 0.42, 0.2, Math.PI / 2).add(
        new THREE.CylinderGeometry(0.125, 0.125, 0.05, 14),
        cap,
        0,
        0.42,
        0.27,
        Math.PI / 2,
      );
    },
  },
  lamp: {
    radius: 0.25,
    slows: 0.1,
    sound: 'metal',
    lift: 0.5,
    spin: 0.3,
    draw: (b) => {
      const iron = 0x2f3a46;
      b.turned(
        iron,
        [
          [0.2, 0],
          [0.2, 0.1],
          [0.15, 0.16],
          [0.13, 0.7],
          [0.155, 0.74],
          [0.1, 0.84],
          [0.075, 2.4],
          [0.09, 2.44],
          [0.07, 2.5],
          [0.055, 5.0],
        ],
        0,
        0,
        0,
        12,
      );
      const arm = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 4.95, 0),
        new THREE.Vector3(0, 5.3, 0.12),
        new THREE.Vector3(0, 5.5, 0.6),
        new THREE.Vector3(0, 5.5, 1.35),
      ]);
      b.add(new THREE.TubeGeometry(arm, 14, 0.045, 8), iron)
        .soft(iron, 0.3, 0.12, 0.78, 0, 5.42, 1.6, 0.05)
        .soft(0xfff1c4, 0.22, 0.04, 0.6, 0, 5.39, 1.6, 0.02)
        .soft(0x9aa1a8, 0.12, 0.3, 0.03, 0, 0.3, 0.135, 0.01);
    },
  },
  mailbox: {
    radius: 0.4,
    slows: 0.03,
    sound: 'metal',
    draw: (b) => {
      const red = 0xcf3528;
      b.soft(0x2a2c31, 0.66, 0.14, 0.56, 0, 0, 0, 0.03)
        .soft(red, 0.7, 1.05, 0.6, 0, 0.13, 0, 0.04)
        .add(
          new THREE.CylinderGeometry(0.35, 0.35, 0.6, 24, 1, false, -Math.PI / 2, Math.PI),
          red,
          0,
          1.14,
          0,
          -Math.PI / 2,
        )
        .soft(0x9e2219, 0.5, 0.5, 0.03, 0, 0.28, 0.295, 0.02)
        .soft(0x17181c, 0.44, 0.06, 0.03, 0, 1.12, 0.295, 0.01)
        .add(new THREE.BoxGeometry(0.5, 0.02, 0.1), 0xe04a3c, 0, 1.2, 0.33, 0.4)
        .soft(0xf4f1e8, 0.3, 0.16, 0.02, 0, 0.86, 0.302, 0.01)
        .cylinder(0xc9cdd1, 0.02, 0.02, 0.03, 0.18, 0.5, 0.31, 8);
      for (let i = 0; i < 3; i++) b.box(0x8a8d92, 0.22, 0.012, 0.005, 0, 0.9 + i * 0.035, 0.314);
    },
  },
  bench: {
    radius: 0.75,
    slows: 0.05,
    sound: 'wood',
    draw: (b) => {
      const wood = [0xa8693a, 0xb5753f, 0x9c5f34];
      for (let i = 0; i < 4; i++) b.soft(wood[i % 3], 1.9, 0.045, 0.115, 0, 0.44, 0.2 - i * 0.135, 0.015);
      for (let i = 0; i < 3; i++)
        b.add(
          new THREE.BoxGeometry(1.9, 0.115, 0.04),
          wood[(i + 1) % 3],
          0,
          0.62 + i * 0.145,
          -0.29 - i * 0.035,
          -0.24,
        );
      for (const s of [-1, 1]) {
        const x = s * 0.78;
        b.soft(0x2f3a46, 0.06, 0.42, 0.06, x, 0, 0.2)
          .soft(0x2f3a46, 0.06, 0.42, 0.06, x, 0, -0.24)
          .soft(0x2f3a46, 0.06, 0.05, 0.54, x, 0.4, -0.02)
          .add(new THREE.BoxGeometry(0.05, 0.56, 0.05), 0x2f3a46, x, 0.7, -0.35, -0.24)
          .soft(0x2f3a46, 0.06, 0.04, 0.46, x, 0.64, 0.0)
          .soft(0x2f3a46, 0.05, 0.22, 0.05, x, 0.44, 0.2);
      }
    },
  },
  shelter: {
    radius: 1.2,
    slows: 0.12,
    sound: 'metal',
    lift: 0.7,
    spin: 0.5,
    draw: (b) => {
      const frame = 0x2f3a46,
        pane = 0xa9cfe0;
      for (const x of [-1.6, 1.6]) for (const z of [-0.55, 0.55]) b.soft(frame, 0.08, 2.3, 0.08, x, 0, z, 0.02);
      // The roof hangs over a little in front, and the rain runs off behind.
      b.add(new THREE.BoxGeometry(3.6, 0.09, 1.6), 0xf2553d, 0, 2.37, 0.08, 0.06);
      b.add(new THREE.BoxGeometry(3.64, 0.14, 0.06), 0xfff4e0, 0, 2.38, 0.88, 0.06);
      // Panes behind and at one side, light enough to look like glass
      for (const x of [-0.79, 0.79]) b.soft(pane, 1.46, 1.5, 0.03, x, 0.5, -0.57, 0.01);
      b.soft(pane, 0.03, 1.5, 0.96, -1.6, 0.5, 0, 0.01);
      b.box(frame, 0.06, 1.9, 0.05, 0, 0.3, -0.57).box(frame, 3.2, 0.05, 0.05, 0, 2.02, -0.57);
      // A bench for two
      for (let i = 0; i < 3; i++) b.soft(0xb5753f, 1.9, 0.045, 0.13, -0.5, 0.44, -0.08 - i * 0.145, 0.015);
      for (const x of [-1.3, 0.3]) b.soft(frame, 0.06, 0.43, 0.34, x, 0, -0.22);
      // The plan of the buses, and a round sign that one sees from afar
      b.soft(0xfff4e0, 0.5, 0.7, 0.03, 1.1, 0.95, -0.53, 0.01);
      for (let i = 0; i < 4; i++) b.box(i ? 0x6b7684 : 0xf2553d, 0.36, 0.03, 0.01, 1.1, 1.5 - i * 0.13, -0.51);
      b.cylinder(frame, 0.035, 0.035, 3, 1.95, 0, 0.55, 8);
      b.add(new THREE.CylinderGeometry(0.34, 0.34, 0.05, 28), 0xffc93c, 1.95, 2.95, 0.55, Math.PI / 2);
      for (const s of [-1, 1]) {
        // A bus on it, from both sides
        const z = 0.55 + s * 0.03;
        b.box(0x1f2a44, 0.36, 0.2, 0.01, 1.95, 2.87, z).box(0xfff4e0, 0.3, 0.07, 0.01, 1.95, 2.97, z + s * 0.004);
        for (const x of [-0.1, 0.1])
          b.add(new THREE.CylinderGeometry(0.04, 0.04, 0.02, 12), 0x1f2a44, 1.95 + x, 2.86, z, Math.PI / 2);
      }
    },
  },
  crate: {
    radius: 0.55,
    slows: 0.02,
    sound: 'wood',
    draw: (b) => {
      const wood = [0xc08a4c, 0xcd9857, 0xb37d42];
      b.box(0x6b4a2c, 0.9, 0.9, 0.9, 0, 0.05);
      for (let i = 0; i < 5; i++) {
        const y = 0.03 + i * 0.194,
          c = wood[i % 3];
        for (const s of [-1, 1])
          b.box(c, 0.98, 0.172, 0.045, 0, y, s * 0.47).box(wood[(i + 1) % 3], 0.045, 0.172, 0.98, s * 0.47, y);
        b.box(c, 0.98, 0.045, 0.172, 0, 0.94, -0.388 + i * 0.194);
      }
      for (const s of [-1, 1])
        for (const t of [-1, 1]) {
          b.box(0x94683a, 0.11, 1, 0.035, s * 0.43, 0, t * 0.505).box(0x94683a, 0.035, 1, 0.11, s * 0.505, 0, t * 0.43);
          for (const y of [0.1, 0.9]) b.box(0x4a4f57, 0.03, 0.03, 0.012, s * 0.43, y, t * 0.525);
        }
      b.add(new THREE.BoxGeometry(1.12, 0.1, 0.03), 0x94683a, 0, 0.5, 0.505, 0, 0, 0.75);
    },
  },
  pin: {
    radius: 0.42,
    slows: 0,
    sound: 'wood',
    topples: true,
    returns: { after: 8, away: 32 },
    draw: (b) =>
      b
        .add(
          new THREE.LatheGeometry(
            [
              [0, 0],
              [0.24, 0],
              [0.36, 0.5],
              [0.3, 0.95],
              [0.14, 1.35],
              [0.13, 1.5],
              [0.2, 1.75],
              [0.14, 1.98],
              [0, 2.04],
            ].map(([x, y]) => new THREE.Vector2(x, y)),
            18,
          ),
          0xfdfdf8,
        )
        .cylinder(0xd8402f, 0.155, 0.17, 0.09, 0, 1.3)
        .cylinder(0xd8402f, 0.155, 0.15, 0.07, 0, 1.45),
  },
  duck: {
    radius: 0.4,
    slows: 0,
    sound: 'quack',
    draw: (b) =>
      b
        .add(new THREE.SphereGeometry(0.42, 12, 9).scale(1, 0.75, 1.25), 0xffd23e, 0, 0.32, 0)
        .ball(0xffd23e, 0.27, 0, 0.82, 0.3)
        .add(new THREE.ConeGeometry(0.11, 0.26, 8), 0xff8a2b, 0, 0.78, 0.62, Math.PI / 2)
        .ball(0x222222, 0.045, 0.12, 0.9, 0.51, 6)
        .ball(0x222222, 0.045, -0.12, 0.9, 0.51, 6),
  },
  parasol: {
    radius: 0.3,
    slows: 0.01,
    sound: 'wood',
    lift: 1.3,
    draw: (b) => {
      b.cylinder(0xf2ead8, 0.025, 0.03, 2.3, 0, 0, 0, 8);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2,
          e = ((i + 1) / 10) * Math.PI * 2,
          color = i % 2 ? 0xfdf6e6 : 0xe0604f,
          rim = (t: number): [number, number, number] => [Math.sin(t) * 1.35, 1.92, Math.cos(t) * 1.35];
        b.poly(color, [rim(a), rim(e), [0, 2.36, 0]]).poly(mixed(color), [rim(e), rim(a), [0, 2.32, 0]]);
      }
      b.bead(0xe0604f, 0.06, 0, 2.38, 0);
    },
  },
  chair: {
    radius: 0.35,
    slows: 0.01,
    sound: 'wood',
    draw: (b) => {
      for (const x of [-0.24, 0.24]) {
        b.add(new THREE.BoxGeometry(0.04, 0.95, 0.05), 0xb98a5a, x, 0.45, -0.18, -0.2);
        b.add(new THREE.BoxGeometry(0.04, 0.55, 0.05), 0xb98a5a, x, 0.24, 0.1, 0.5);
      }
      for (let i = 0; i < 4; i++) b.box(0xd9b98a, 0.5, 0.025, 0.08, 0, 0.43, -0.12 + i * 0.1);
      for (let i = 0; i < 3; i++)
        b.add(new THREE.BoxGeometry(0.5, 0.08, 0.025), 0xd9b98a, 0, 0.64 + i * 0.11, -0.22 - i * 0.022, -0.2);
    },
  },
  table: {
    radius: 0.5,
    slows: 0.02,
    sound: 'wood',
    draw: (b) =>
      b
        .cylinder(0xd9b98a, 0.5, 0.5, 0.045, 0, 0.72, 0, 20)
        .cylinder(0x7a5a40, 0.05, 0.05, 0.72, 0, 0, 0, 10)
        .cylinder(0x7a5a40, 0.26, 0.3, 0.05, 0, 0, 0, 14)
        .cylinder(0xfdfdf8, 0.05, 0.045, 0.11, 0.18, 0.765, 0.1, 10)
        .cylinder(0xe9a13a, 0.045, 0.045, 0.16, -0.14, 0.765, -0.12, 10),
  },
  bucket: {
    radius: 0.2,
    slows: 0,
    sound: 'metal',
    lift: 1.5,
    draw: (b) =>
      b
        .cylinder(0xff8a2b, 0.17, 0.13, 0.3, 0, 0, 0, 14)
        .cylinder(0xfdf6e6, 0.165, 0.152, 0.07, 0, 0.16, 0, 14)
        .cylinder(0x3a7fa0, 0.145, 0.145, 0.01, 0, 0.285, 0, 14)
        .add(new THREE.TorusGeometry(0.16, 0.012, 6, 16, Math.PI), 0x9aa1a8, 0, 0.28, 0, -0.9),
  },
  /** A wooden seat with a rod in its holder, and on the seat a box with cake from the village. */
  angler: {
    radius: 0.55,
    slows: 0.03,
    sound: 'wood',
    draw: (b) => {
      b.box(0xa9794c, 1.3, 0.07, 0.42, 0, 0.44, 0);
      for (const x of [-0.5, 0.5]) b.box(0x7a5a40, 0.09, 0.44, 0.36, x, 0, 0);
      b.box(0xf6d5dc, 0.34, 0.16, 0.3, -0.38, 0.51, 0).box(0xe0604f, 0.35, 0.165, 0.05, -0.38, 0.51, 0);
      // The rod leans out over the water. Its tip is right over the float, and the line hangs down to it.
      const { side, out, up } = FLOAT,
        foot = { y: 0.5, z: -0.1 },
        tip = { y: 2.75, z: out },
        long = Math.hypot(tip.y - foot.y, tip.z - foot.z);
      b.add(
        new THREE.CylinderGeometry(0.01, 0.03, long, 6),
        0x5a3a26,
        side,
        (foot.y + tip.y) / 2,
        (foot.z + tip.z) / 2,
        Math.atan2(tip.z - foot.z, tip.y - foot.y),
      )
        .add(new THREE.CylinderGeometry(0.004, 0.004, tip.y - up, 3), 0xf4f4f4, side, (tip.y + up) / 2, out)
        .ball(0xff4a35, 0.07, side, up, out, 8);
    },
  },
};
