import * as THREE from 'three';
import { clamp, pick, type Rng } from '../../core/math';
import { Batch } from '../batch';
import { JOINTS, type Joint } from './pose';

const NAMES = Object.keys(JOINTS) as Joint[],
  SHIRTS = [
    0xc4574b, 0x3f78ad, 0xe0b23e, 0x4f9a66, 0x7d64a3, 0xd98aa6, 0xd67f3c, 0x3d9a97, 0xe9e4d8, 0x3a4254, 0x8b9099,
  ],
  TROUSERS = [0x3b4a6b, 0x2d313b, 0x6b5a45, 0x8c8472, 0x4b5b4a, 0x5a3d4d],
  SKIN = [0xf0c8a8, 0xe3b08a, 0xc68d62, 0x9a6844, 0x6f4a33],
  HAIR = [0x2a2020, 0x4a3324, 0x7a5233, 0xc79a52, 0x9a4a2a, 0x1c1c20],
  GREY = [0xb9b6b0, 0xd9d6d0, 0x8d8a86],
  SHOES = [0x2b2b30, 0x5b4030, 0xe8e6e0, 0xb5463c],
  LIPS = 0xa85a52;

/** Which bones hold a corner, and how strongly. Two at most, and together they are 1. */
type Hold = (x: number, y: number, z: number) => [Joint, number][];
const only =
  (joint: Joint): Hold =>
  () => [[joint, 1]];
/** Above a height one bone, below it the other, and around it a little of both: that is what makes a knee soft. */
const joins = (above: Joint, at: number, below: Joint, soft: number): Hold => {
  return (_, y) => {
    const k = clamp((at + soft - y) / (soft * 2), 0, 1),
      s = k * k * (3 - 2 * k);
    return [
      [above, 1 - s],
      [below, s],
    ];
  };
};
const chain =
  (...parts: [until: number, hold: Hold][]): Hold =>
  (x, y, z) =>
    (parts.find(([until]) => y >= until) ?? parts.at(-1)!)[1](x, y, z);

/** One ring of a body: height, half of the width, half of the depth, and where its middle is. */
type Ring = [y: number, wide: number, deep: number, x?: number, z?: number];
/** Far away nobody counts the corners: bodies for there are made with few of them, and without what is smaller than a hand. */
let fine = true;
const few = (n: number) => (fine ? n : Math.max(5, Math.round(n * 0.6)));

/** Skin over rings, round all the way and closed at both ends. */
function loft(rings: Ring[], corners = 9): THREE.BufferGeometry {
  const pos: number[] = [],
    index: number[] = [],
    sides = few(corners);
  for (const [y, wide, deep, x = 0, z = 0] of rings)
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      pos.push(x + Math.sin(a) * wide, y, z + Math.cos(a) * deep);
    }
  const down = rings[0][0] > rings[1][0];
  for (let r = 0; r < rings.length - 1; r++)
    for (let i = 0; i < sides; i++) {
      const a = r * sides + i,
        b = r * sides + ((i + 1) % sides),
        [p, q] = [a + sides, b + sides];
      if (down) index.push(a, p, b, b, p, q);
      else index.push(a, b, p, b, q, p);
    }
  for (const [r, [y, , , x = 0, z = 0]] of [
    [0, rings[0]],
    [rings.length - 1, rings.at(-1)!],
  ] as [number, Ring][]) {
    const middle = pos.length / 3;
    pos.push(x, y, z);
    for (let i = 0; i < sides; i++) {
      const a = r * sides + i,
        b = r * sides + ((i + 1) % sides);
      if ((r === 0) === down) index.push(middle, a, b);
      else index.push(middle, b, a);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
const egg = (wide: number, high: number, deep: number, x: number, y: number, z: number, n = 12, open?: number) =>
  new THREE.SphereGeometry(1, few(n), Math.round(few(n) * 0.7), 0, Math.PI * 2, 0, open ?? Math.PI)
    .scale(wide, high, deep)
    .translate(x, y, z);

/** Collects the parts of a body. Every corner knows which bones it follows. */
class Flesh {
  private readonly batch = new Batch();
  add(shape: THREE.BufferGeometry, color: number, hold: Hold) {
    const at = shape.attributes.position,
      bones = new Float32Array(at.count * 4),
      weights = new Float32Array(at.count * 4);
    for (let i = 0; i < at.count; i++)
      hold(at.getX(i), at.getY(i), at.getZ(i)).forEach(([joint, weight], k) => {
        bones[i * 4 + k] = NAMES.indexOf(joint);
        weights[i * 4 + k] = weight;
      });
    shape.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4));
    shape.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    shape.deleteAttribute('uv');
    this.batch.add(shape, color);
    return this;
  }
  get geometry() {
    return this.batch.geometry()!;
  }
}

/** How tall somebody is, 1 is a grown-up of 1.75 metres, and the shape of them. */
export interface PersonShape {
  geometry: THREE.BufferGeometry;
  size: number;
}
/** What is already known about somebody. */
interface Known {
  /** A grown-up without a hat, who fits behind a steering wheel, and with this shirt. */
  drives?: number;
}
/** Somebody new: a body with its clothes, as one shape. */
export function personShape(rng: Rng, detailed = true, { drives }: Known = {}): PersonShape {
  fine = detailed;
  const b = new Flesh(),
    roll = rng(),
    child = drives === undefined && roll < 0.2,
    old = roll > 0.84,
    // Wide at the hips and narrow at the shoulders, or the other way
    curvy = rng() < 0.5,
    stout = child ? 0.95 : 0.9 + rng() ** 2 * 0.45,
    skin = pick(SKIN, rng),
    any = pick(SHIRTS, rng),
    shirt = drives ?? any,
    trousers = pick(TROUSERS, rng),
    shoes = pick(SHOES, rng),
    hair = pick(old ? GREY : HAIR, rng),
    skirt = curvy && rng() < 0.4,
    shorts = !skirt && !old && rng() < 0.25,
    coat = !skirt && !child && rng() < 0.28 && drives === undefined,
    bare = !coat && rng() < 0.55,
    shoulders = curvy ? 0.9 : 1.03,
    hips = curvy ? 1.08 : 0.97,
    waist = (curvy ? 0.86 : 0.98) * stout,
    belly = (stout - 0.9) * 0.16;

  // The trunk: what one wears above goes down over the belt.
  const trunk = joins('chest', 1.1, 'hips', 0.09);
  b.add(
    loft([
      [0.83, 0.1 * hips, 0.08],
      [0.88, 0.162 * hips, 0.112 * stout],
      [0.95, 0.168 * hips, 0.118 * stout],
      [1.01, 0.15 * waist, 0.11 * stout],
    ]),
    trousers,
    only('hips'),
  );
  b.add(
    loft(
      [
        [coat ? 0.74 : 0.94, 0.176 * hips * (coat ? 1.2 : 1), 0.124 * stout * (coat ? 1.45 : 1), 0, belly * 0.5],
        [0.97, 0.173 * hips * (coat ? 1.06 : 1), 0.124 * stout * (coat ? 1.12 : 1), 0, belly * 0.6],
        [1.08, 0.158 * waist, 0.112 * stout, 0, belly],
        [1.2, 0.166 * (waist + 1) * 0.5, 0.116 * stout, 0, belly * 0.7],
        [1.31, 0.182 * shoulders, 0.118, 0, 0.004],
        [1.39, 0.176 * shoulders, 0.1],
        [1.43, 0.135 * shoulders, 0.08],
        [1.455, 0.066, 0.06],
      ],
      13,
    ),
    shirt,
    chain([0.9, trunk], [-1, only('hips')]),
  );
  b.add(
    loft([
      [1.42, 0.06, 0.056],
      [1.48, 0.05, 0.05],
      [1.56, 0.05, 0.052],
    ]),
    skin,
    joins('head', 1.47, 'chest', 0.04),
  );

  for (const side of ['L', 'R'] as const) {
    const s = side === 'L' ? 1 : -1,
      arm = `arm${side}` as const,
      elbow = `elbow${side}` as const,
      leg = `leg${side}` as const,
      knee = `knee${side}` as const,
      foot = `foot${side}` as const,
      holdsArm = chain([1.3, joins('chest', 1.43, arm, 0.05)], [-1, joins(arm, 1.13, elbow, 0.05)]),
      holdsLeg = chain(
        [0.7, joins('hips', 0.9, leg, 0.07)],
        [0.25, joins(leg, 0.49, knee, 0.07)],
        [-1, joins(knee, 0.08, foot, 0.03)],
      ),
      ax = (y: number) => s * (0.172 * shoulders + (1.4 - y) * 0.11 - Math.max(0, y - 1.36) * 0.9),
      sleeve = (r: number, until: number): Ring[] =>
        [1.43, 1.395, 1.3, 1.2, 1.13, 1.05, 0.96, 0.89]
          .filter((y) => y >= until)
          .map((y, i) => [
            y,
            [0.02, 0.046, 0.05, 0.046, 0.042, 0.039, 0.034, 0.029][i] * r,
            [0.024, 0.052, 0.054, 0.048, 0.043, 0.04, 0.034, 0.03][i] * r,
            ax(y),
          ]);
    if (bare) b.add(loft(sleeve(0.88, 0)), skin, holdsArm);
    b.add(loft(sleeve(bare ? 1.14 : coat ? 1.25 : 1.1, bare ? 1.2 : 0)), shirt, holdsArm);
    b.add(egg(0.026, 0.058, 0.042, ax(0.84), 0.84, 0.008, 7), skin, only(elbow));
    b.add(egg(0.013, 0.034, 0.014, ax(0.86) - s * 0.004, 0.865, 0.045, 6), skin, only(elbow));

    const lx = s * 0.088,
      limb = (r: number, from: number, to: number): Ring[] =>
        (
          [
            [0.92, 0.082, 0.088],
            [0.8, 0.084, 0.09],
            [0.66, 0.072, 0.078],
            [0.55, 0.061, 0.064],
            [0.49, 0.058, 0.061],
            [0.42, 0.055, 0.058],
            [0.32, 0.054, 0.061],
            [0.2, 0.043, 0.047],
            [0.08, 0.037, 0.041],
          ] as const
        )
          .filter(([y]) => y <= from && y >= to)
          .map(([y, w, d]) => [y, w * r, d * r, lx, y < 0.45 && y > 0.25 ? -0.008 : 0]);
    if (skirt || shorts) b.add(loft(limb(0.92, 1, 0)), skin, holdsLeg);
    if (!skirt) b.add(loft(limb(1.1, 1, shorts ? 0.5 : 0)), trousers, holdsLeg);
    // A shoe: round above, flat below
    const shoe = egg(0.046, 0.062, 0.128, lx, 0.03, 0.045, 9),
      at = shoe.attributes.position;
    for (let i = 0; i < at.count; i++) at.setY(i, Math.max(0.002, at.getY(i)));
    b.add(shoe, shoes, only(foot));
  }
  if (skirt) {
    const swings: Hold = (x, y) => {
      const low = clamp((0.92 - y) / 0.4, 0, 1) * 0.75;
      return [
        ['hips', 1 - low],
        [x > 0 ? 'legL' : 'legR', low * clamp(Math.abs(x) / 0.05, 0.5, 1)],
      ];
    };
    b.add(
      loft(
        [
          [1.0, 0.155 * waist, 0.112 * stout],
          [0.9, 0.18 * hips, 0.135 * stout],
          [0.75, 0.205 * hips, 0.17],
          [0.6, 0.225 * hips, 0.195],
          [0.52, 0.232 * hips, 0.203],
        ],
        14,
      ),
      trousers,
      (x, y, z) => {
        const [a, c] = swings(x, y, z);
        return [[a[0], 1 - c[1]], c];
      },
    );
  }

  head(b, rng, { skin, hair, child, old, curvy, shirt, drives });
  const geometry = b.geometry,
    size = child ? 0.62 + rng() * 0.16 : (curvy ? 0.95 : 1.01) + (rng() - 0.5) * 0.1 - (old ? 0.03 : 0);
  return { geometry, size };
}

interface Face {
  drives?: number;
  skin: number;
  hair: number;
  child: boolean;
  old: boolean;
  curvy: boolean;
  shirt: number;
}
/** Everything above the neck. It is a little larger than in reality, because faces are what one looks at, and the one of a child is larger still. */
function head(b: Flesh, rng: Rng, { skin, hair, child, old, curvy, shirt, drives }: Face) {
  const r = child ? 1.5 : 1.16,
    y0 = 1.5,
    grow = (g: THREE.BufferGeometry) => g.translate(0, -y0, 0).scale(r, r, r).translate(0, y0, 0),
    put = (g: THREE.BufferGeometry, color: number) => b.add(grow(g), color, only('head'));
  // Skull and jaw in one: an egg that gets narrow below
  const skull = egg(0.078, 0.112, 0.094, 0, 1.617, 0.004, 15),
    at = skull.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const low = clamp((1.61 - at.getY(i)) / 0.1, 0, 1);
    at.setX(i, at.getX(i) * (1 - low * 0.2));
    if (at.getZ(i) < 0) at.setZ(i, at.getZ(i) * (1 - low * 0.35));
    else at.setZ(i, at.getZ(i) * (1 - low * 0.06) + low * 0.006);
  }
  skull.computeVertexNormals();
  put(skull, skin);
  if (fine) put(egg(0.012, 0.02, 0.016, 0, 1.604, 0.098, 8), skin);
  // Everybody here is in a good mood.
  put(
    new THREE.TorusGeometry(0.021, 0.0042, 5, 10, 2.1).rotateZ(Math.PI * 1.5 - 1.05).translate(0, 1.581, 0.0875),
    LIPS,
  );
  for (const s of [-1, 1]) {
    put(egg(0.01, 0.022, 0.014, s * 0.079, 1.61, -0.002, 8), skin);
    put(egg(0.0145, 0.0095, 0.008, s * 0.031, 1.627, 0.088, 10), 0xfbfaf6);
    put(egg(0.0075, 0.0085, 0.005, s * 0.031, 1.627, 0.0945, 8), 0x2a211c);
    put(new THREE.BoxGeometry(0.03, 0.006, 0.008).rotateZ(-s * 0.06).translate(s * 0.032, 1.65, 0.092), hair);
  }
  /** Hair or wool over the head: low in the neck, and high over the forehead. */
  const cap = (up = 0.004, open = 1.78, tip = -0.72) => {
    const g = new THREE.SphereGeometry(1, few(15), few(9), 0, Math.PI * 2, 0, open).scale(0.087, 0.112, 0.104);
    return g.rotateX(tip).translate(0, 1.624 + up, -0.004);
  };
  const bald = !curvy && old && rng() < 0.4,
    hat = drives === undefined ? rng() : 1;
  if (bald) put(egg(0.084, 0.05, 0.07, 0, 1.6, -0.035, 12), hair);
  else {
    put(cap(), hair);
    if (curvy) {
      const long = rng();
      if (long < 0.5)
        // Down to the shoulders
        put(
          loft([
            [1.68, 0.07, 0.05, 0, -0.04],
            [1.6, 0.09, 0.055, 0, -0.045],
            [1.5, 0.088, 0.045, 0, -0.05],
            [1.43, 0.06, 0.03, 0, -0.055],
          ]),
          hair,
        );
      else if (long < 0.75) put(egg(0.042, 0.042, 0.042, 0, 1.69, -0.095, 10), hair);
      else
        put(
          loft(
            [
              [1.67, 0.03, 0.03, 0, -0.1],
              [1.6, 0.03, 0.03, 0, -0.13],
              [1.48, 0.012, 0.012, 0, -0.12],
            ],
            8,
          ),
          hair,
        );
    } else if (rng() < 0.3)
      for (let i = 0; i < 12; i++)
        put(
          egg(
            0.032,
            0.03,
            0.032,
            Math.sin(i * 2.4) * 0.055,
            1.705 + (i % 3) * 0.008,
            Math.cos(i * 2.4) * 0.055 - 0.012,
            7,
          ),
          hair,
        );
    if (!curvy && !child && rng() < 0.3) put(egg(0.056, 0.04, 0.05, 0, 1.548, 0.042, 12), hair);
  }
  const wool = pick(SHIRTS, rng);
  if (hat < 0.14) {
    put(cap(0.008, 1.5, -0.2).scale(1.05, 1, 1.05), wool);
    put(egg(0.07, 0.008, 0.06, 0, 1.662, 0.105, 12), wool);
  } else if (hat < 0.22) {
    put(cap(0.01, 1.62, -0.4).scale(1.07, 1.005, 1.07), wool);
    put(egg(0.025, 0.025, 0.025, 0, 1.758, -0.02, 8), 0xf3f0e8);
  }
  if (old || rng() < 0.18)
    for (const s of [-1, 1])
      put(
        new THREE.TorusGeometry(0.019, 0.0028, 5, 14).translate(s * 0.031, 1.627, 0.1),
        old ? 0x6b5a45 : shirt === 0x3a4254 ? 0xb5463c : 0x22242a,
      );
}
