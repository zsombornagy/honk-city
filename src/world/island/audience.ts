import * as THREE from 'three';
import { makeRng, pick } from '../../core/math';
import { Batch } from '../../graphics/batch';
import { dissolve } from '../../graphics/dissolve';
import { plain } from '../materials';
import { FIELD, WALL } from '../plan';

const { x: X, z: Z, y: FLOOR, length: LONG, width: WIDE } = FIELD;
/** The steps behind the long wall in the north. */
export const STEPS = { rows: 5, high: 0.85, deep: 1.7 };
/** Where the top of a step is, and its middle. */
export const stepAt = (row: number) => ({
  y: FLOOR + WALL.high + row * STEPS.high,
  z: Z - WIDE - 2.2 - row * STEPS.deep,
});
/** Seconds in which people jump after a goal, and how high the happy ones get, in metres. */
const CHEERS = 5,
  HIGH = 0.55;
/** Between these distances they fade away, and further away they are not there at all, in metres. The second is measured from the middle of the field, and the steps are long. */
export const FADES = [330, 430] as const,
  SIGHT = 540;

/** Shirts of the western fans, of the eastern ones, and of those who only came for the noise. */
const SHIRTS = [
    [0xf2553d, 0xc93a28],
    [0x2f8fd0, 0x2468a8],
    [0xf4f1e8, 0xffc93c, 0x4f9a66],
  ],
  SKIN = [0xf0c8a8, 0xc68d62, 0x7a5236],
  HAIR = [0x2a2020, 0x7a5233, 0xc79a52, 0xb9b6b0];

/** Somebody who sits there, or stands with both arms in the air. They are small in the picture and many, so a few corners are enough. */
function fan(shirt: number, skin: number, hair: number, stands: boolean): THREE.BufferGeometry {
  const b = new Batch(),
    y = stands ? 0.42 : 0;
  b.add(new THREE.CapsuleGeometry(0.17, 0.3, 2, 7).scale(1.15, 1, 0.8), shirt, 0, y + 0.72, 0);
  b.add(new THREE.SphereGeometry(0.125, 8, 6).scale(0.9, 1.15, 1), skin, 0, y + 1.2, 0.01);
  b.add(
    new THREE.SphereGeometry(0.135, 8, 4, 0, Math.PI * 2, 0, 1.5).scale(0.92, 1.1, 1.05),
    hair,
    0,
    y + 1.215,
    -0.01,
    -0.5,
  );
  for (const s of [-1, 1]) {
    if (stands) {
      b.add(new THREE.CapsuleGeometry(0.05, 0.5, 1, 5), skin, s * 0.33, y + 1.22, 0.02, 0, 0, -s * 0.45);
      b.add(new THREE.CapsuleGeometry(0.075, 0.5, 1, 5), 0x3b4a6b, s * 0.09, 0.3, 0);
    } else {
      b.add(new THREE.CapsuleGeometry(0.05, 0.36, 1, 5), skin, s * 0.24, 0.66, 0.1, -0.7, 0, s * 0.1);
      b.add(new THREE.CapsuleGeometry(0.08, 0.3, 1, 5), 0x3b4a6b, s * 0.1, 0.47, 0.2, Math.PI / 2);
      b.add(new THREE.CapsuleGeometry(0.06, 0.32, 1, 5), 0x3b4a6b, s * 0.1, 0.25, 0.42);
    }
  }
  return b.geometry()!;
}

export interface Seat {
  x: number;
  y: number;
  z: number;
  /** 0 and 1 are for a team, 2 for nobody. */
  side: 0 | 1 | 2;
  /** Nobody jumps together with everybody else. */
  phase: number;
  eager: number;
}
/** Who sits where: the fans of a team near to its own goal, and in the middle all kinds of people. */
export function seats(): Seat[] {
  const rng = makeRng(17),
    all: Seat[] = [];
  for (let row = 0; row < STEPS.rows; row++) {
    const { y, z } = stepAt(row);
    for (let k = 0; k < Math.floor((LONG * 2 - 2) / 1.52); k++) {
      const x = X - LONG + 1.2 + k * 1.52 + (rng() - 0.5) * 0.3,
        from = (x - X) / LONG;
      if (rng() < 0.2) continue;
      const side = rng() < 0.15 || Math.abs(from) < 0.15 ? 2 : from < 0 ? 0 : 1;
      all.push({ x, y, z: z - 0.1, side, phase: rng() * Math.PI, eager: 0.6 + rng() * 0.4 });
    }
  }
  return all;
}
/** How high somebody is over their seat, `since` seconds after a goal. Fans of the other team stay where they are. */
export function jumpOf({ side, phase, eager }: Seat, team: 0 | 1, since: number): number {
  if (since < 0 || since > CHEERS || side === 1 - team) return 0;
  // It begins with a wave, and in the end they get tired.
  const tired = Math.min(1, (CHEERS - since) / 1.5),
    begins = since > phase * 0.15;
  return begins ? Math.abs(Math.sin(since * 7.5 * (0.9 + eager * 0.2) + phase)) * HIGH * eager * tired : 0;
}

/** The people on the steps of the stadium. They sit and watch, until somebody shoots a goal. */
export class Audience {
  readonly group = new THREE.Group();
  private readonly looks: { who: Seat[]; sits: THREE.InstancedMesh; stands: THREE.InstancedMesh }[] = [];
  private since = Infinity;
  private team: 0 | 1 = 0;

  constructor() {
    const rng = makeRng(5),
      everybody = seats(),
      cloth = dissolve(plain.clone(), { within: FADES });
    // A few looks for each side: people of one look are one thing for the graphics card.
    SHIRTS.forEach((shirts, side) => {
      const own = everybody.filter((s) => s.side === side);
      shirts.forEach((shirt, n) => {
        const who = own.filter((_, i) => i % shirts.length === n),
          [skin, hair] = [SKIN[(side + n) % SKIN.length], pick(HAIR, rng)],
          [sits, stands] = [false, true].map((up) => {
            const mesh = new THREE.InstancedMesh(fan(shirt, skin, hair, up), cloth, who.length);
            mesh.receiveShadow = true;
            who.forEach((s, i) => {
              mesh.setMatrixAt(i, AT.makeTranslation(s.x, s.y, s.z));
            });
            mesh.computeBoundingSphere();
            this.group.add(mesh);
            return mesh;
          });
        stands.visible = false;
        this.looks.push({ who, sits, stands });
      });
    });
  }
  /** A goal for this team. */
  cheer(team: 0 | 1) {
    this.team = team;
    this.since = 0;
  }
  update(dt: number, eye: { x: number; z: number }) {
    this.group.visible = Math.hypot(eye.x - X, eye.z - Z) < SIGHT;
    const was = this.since;
    this.since += dt;
    if (was > CHEERS) return;
    const over = this.since > CHEERS;
    for (const { who, sits, stands } of this.looks) {
      const up = !over && who[0]?.side !== 1 - this.team;
      stands.visible = up;
      sits.visible = !up;
      if (!up) continue;
      who.forEach((s, i) => {
        stands.setMatrixAt(i, AT.makeTranslation(s.x, s.y + jumpOf(s, this.team, this.since), s.z));
      });
      stands.instanceMatrix.needsUpdate = true;
    }
  }
}
const AT = new THREE.Matrix4();
