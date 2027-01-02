import * as THREE from 'three';
import { clamp, damp, pick } from '../../core/math';
import { Batch } from '../../graphics/batch';
import { CAR_CATALOG } from '../../vehicles/catalog';
import type { PieceId } from '../../vehicles/wreckParts';
import type { Point } from '../../world/plan';
import { trim } from './materials';
import { type PlayerBody, RoadCar } from './roadCar';

const some = (from: number, to: number) => from + Math.random() * (to - from);
const IDEAS: (() => { back: number; side: number })[] = [
  // Watch from behind
  () => ({ back: some(11, 17), side: some(-1.5, 1.5) }),
  // Push
  () => ({ back: some(1, 3), side: some(-0.8, 0.8) }),
  // Beside the player, left or right
  () => ({ back: some(-1, 3), side: some(3, 4.5) }),
  () => ({ back: some(-1, 3), side: some(-4.5, -3) }),
  // In front of the nose
  () => ({ back: some(-10, -6), side: some(-2, 2) }),
];

/** A place around a slow car. */
export type Place = 'front' | 'left' | 'right' | 'back';
/** Metres behind the player and to the left. */
const AROUND: Record<Place, { back: number; side: number }> = {
  front: { back: -5.4, side: 0.4 },
  left: { back: 0.6, side: 3.1 },
  right: { back: 0.6, side: -3.1 },
  back: { back: 6.2, side: 0 },
};
/** Who is alone stays at a corner, on the side where it is. Alone nobody can close a road. */
const CORNER = { back: 4, side: 2.6 };
/** Around the player with room between the cars: so far beside it, and so far behind it. */
const PAST = { back: 6.5, side: 3.6 };
/** So near to somebody who stands, in metres, it is good enough. */
const BESIDE = 6.4;
/** Slower than this, in m/s, they surround the player. */
export const SLOW = 6;

/** A pickup from the shop would never see a fast car again. */
const TUNED = { power: 11, grip: 13, gears: [11, 18, 25, 32, 38, 44] };

/** What makes a pickup a police car. All of them share these shapes: when friends are chased, their police come and go. */
function build() {
  const b = new Batch(),
    [doorBack] = CAR_CATALOG.pickup.panels.door;
  // In two parts, so that the front one opens with the door.
  const stripe = (into: Batch, s: number, from: number, to: number) =>
    into
      .box(0x2456b0, 0.02, 0.26, to - from, s * 1.0, 0.72, (from + to) / 2)
      .box(0xffd23e, 0.022, 0.06, to - from, s * 1.0, 0.63, (from + to) / 2);
  const doors = ([-1, 1] as const).map((s) => {
    stripe(b, s, -0.94, doorBack);
    const piece: PieceId = s < 0 ? 'doorRight' : 'doorLeft';
    return { shape: stripe(new Batch(), s, doorBack, 0.94).geometry()!, piece };
  });
  b.box(0x17181c, 1.24, 0.06, 0.3, 0, 1.87, -0.05);
  return {
    stripes: doors,
    /** The other half of the stripes, and what the lamps stand on */
    bar: b.geometry()!,
    lamps: [
      { side: -1, color: 0x2060ff },
      { side: 1, color: 0xff2020 },
    ].map(({ side, color }) => ({
      color,
      shape: new THREE.BoxGeometry(0.52, 0.17, 0.26).translate(side * 0.31, 2, -0.05),
    })),
  };
}
let shared: ReturnType<typeof build> | undefined;

/** A white pickup with stripes and flashing lights. */
export class PoliceCar extends RoadCar {
  private lights: THREE.MeshStandardMaterial[] = [];
  /** Whoever pushes other cars for a living does not fly off at every touch. Only a real crash throws it aside. */
  protected override steady = 8;
  /** Seconds of being too far behind, and seconds until it comes back after it has lost the player. */
  behind = 0;
  away = 0;
  /** Seconds since it came. */
  here = 0;
  /** Where it was a moment ago, to see whether it gets anywhere: against a wall the wheels turn all the same. */
  private mark = { x: 0, z: 0, here: 0 };
  /** Metres to the player. */
  distance = 999;
  /** What the officer wants at the moment: metres behind the player and to the left, and until when. */
  private plan = { back: 10, side: 0, left: 0 };
  private back = 10;
  private side = 0;
  /** What the officer has seen of the player lately, the oldest first. */
  private seen: { time: number; x: number; z: number; yaw: number; speed: number }[] = [];

  /** `late` is how many seconds this officer needs to see what the player does. */
  constructor(private readonly late = 0.4) {
    super('pickup', 0xf4f6f8, TUNED);
    shared ??= build();
    for (const { shape, piece } of shared.stripes) this.mesh.decorate(shape, trim, piece);
    this.mesh.decorate(shared.bar, trim);
    for (const { shape, color } of shared.lamps) {
      const m = new THREE.MeshStandardMaterial({ color, emissive: color, roughness: 0.3 });
      this.lights.push(m);
      this.mesh.decorate(shape, m);
    }
  }
  /** Its lamps are its own, the shapes belong to all police cars. */
  dispose() {
    this.mesh.dispose();
    for (const m of this.lights) m.dispose();
  }
  /**
   * Close to the player. Nobody can drive exactly beside another car: an officer reacts late, so in a bend this car
   * goes too far out, and every few seconds there is another idea, such as falling back or pushing from behind. `place` is
   * where it belongs around a slow car, if it is not alone with it.
   */
  chase(p: PlayerBody, time: number, dt: number, place?: Place): { aim: Point; want: number } {
    const speed = Math.hypot(p.vx, p.vz);
    this.seen.push({ time, x: p.x, z: p.z, yaw: p.yaw, speed });
    while (this.seen.length > 1 && this.seen[1].time <= time - this.late) this.seen.shift();
    const old = this.seen[0],
      passed = time - old.time > 1 ? 0 : (time - old.time) * old.speed;
    const fx = Math.sin(old.yaw),
      fz = Math.cos(old.yaw);

    this.plan.left -= dt;
    if (this.plan.left <= 0) this.plan = { ...pick(IDEAS)(), left: 1.6 + Math.random() * 2.4 };
    // Whoever stands still is surrounded.
    const slow = speed < SLOW,
      ahead = (this.x - old.x) * fx + (this.z - old.z) * fz,
      left = (this.x - old.x) * fz - (this.z - old.z) * fx,
      wish = !slow
        ? this.plan
        : place
          ? AROUND[place]
          : { back: CORNER.back, side: CORNER.side * Math.sign(left || 1) };
    this.back = damp(this.back, wish.back, slow ? 2.5 : 1.1, dt);
    this.side = damp(this.side, wish.side, slow ? 2.5 : 1.3, dt);
    // Around the player and never through: beside it to the front, and behind it to the other side.
    // It crosses over only when it is well behind, and then stays there until it is on the right side.
    const wrongSide = slow && place !== 'front' && place !== 'back' && wish.side * left < 1;
    if ((wrongSide && ahead > -PAST.back + 1) || (slow && place === 'front' && ahead < 1))
      this.side = PAST.side * Math.sign(left || 1);
    // It lets a player who moves drive ahead. Beside one who stands still it stays where it is.
    if (wrongSide && speed > 1.5) this.back = PAST.back;

    const side = this.side + Math.sin(time * 1.7 + this.late * 20) * 0.5,
      x = old.x + fx * (passed - this.back) + fz * side,
      z = old.z + fz * (passed - this.back) - fx * side;
    const behind = (x - this.x) * fx + (z - this.z) * fz;
    // Next to somebody who stands: the officer stops as well. A car cannot turn on the spot to the perfect place.
    if (speed < 1.5 && Math.hypot(p.x - this.x, p.z - this.z) < BESIDE) return { aim: { x, z }, want: 0 };
    // Whoever overtook has to turn around when the player stops. Too slow for that, it would count as stuck.
    const gap = Math.hypot(x - this.x, z - this.z),
      least = wrongSide ? 0 : speed < 8 ? clamp(gap * 1.4, 3, 14) : 6;
    return {
      // A little ahead of that place, or the car would turn on the spot when it gets there.
      aim: { x: x + fx * 7, z: z + fz * 7 },
      want: clamp(old.speed + behind * 0.55, least, 38),
    };
  }
  /** It has just come out of a side street. */
  arrive() {
    this.behind = this.away = this.here = 0;
    this.mark = { x: this.x, z: this.z, here: 0 };
    this.forget();
  }
  /** Asked in every frame: whether it has hardly moved for three seconds. */
  goesNowhere(): boolean {
    const { mark, here, x, z } = this;
    if (here - mark.here < 3) return false;
    this.mark = { x, z, here };
    return Math.hypot(x - mark.x, z - mark.z) < 4;
  }
  forget() {
    this.seen = [];
    this.plan.left = 0;
  }
  flash(time: number) {
    this.lights.forEach((m, i) => {
      m.emissiveIntensity = Math.sin(time * 15 + i * Math.PI) > 0 ? 3.5 : 0.1;
    });
  }
}
