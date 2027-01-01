import type * as THREE from 'three';
import { PaintDrops } from '../effects';
import type { ShotsMessage, SplatMessage } from '../link/messages';
import { short } from '../link/messages';
import { aimAt, Blobs, FIRE_EVERY, Protection, type Target } from '../rules/paint';
import type { Plane } from '../vehicles/plane';
import { blotsOn, splat, touchOf, wash } from '../vehicles/splats';
import type { GameContext } from './context';
import type { PlayerCar } from './playerCar';

/** Something in the world that can get paint on it. */
export interface Paintable {
  target: Target;
  /** What one sees of it. */
  thing: THREE.Object3D;
  /** The number of the player who sits in it. */
  who?: number;
  name?: string;
}
/** What the gun needs to know about everything around it. */
export interface PaintWorld {
  /** The plane, while this player sits in it. */
  plane(): Plane | undefined;
  /** Other players, cars, the police. */
  around(): Paintable[];
  balloons(): { target: Target; pop: () => void; color: number }[];
  /** Whether a hit on this player brings a point: in a game only those who play count. */
  counts(who: number): boolean;
  /** To everybody in the room. */
  tell(message: ShotsMessage | SplatMessage): void;
}
/** From the middle of the plane to where the paint comes out. */
const MUZZLE = { ahead: 3.6, up: 1.2 };
/** So high over its wheels is the middle of a plane and of a car. */
const MIDDLE = 1.4;

/**
 * The paint gun of the planes. Whoever shoots decides who was hit, and tells everybody: only on that screen one has aimed. So a hit that one has
 * seen always counts, also when the Wi-Fi is slow.
 */
export class PaintGun {
  /** How often this player has hit others. It only counts up, because a message could get lost. */
  hits = 0;
  /** How often it has washed its plane or car. A number that counts up, and not "clean now": somebody with a menu open would miss that. */
  washes = 0;
  private readonly blobs = new Blobs();
  private readonly drops = new PaintDrops();
  private readonly protection = new Protection();
  private pause = 0;

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
    private readonly world: PaintWorld,
  ) {
    game.stage.scene.add(this.drops.group);
  }
  /** What this player sits in now. */
  private get own(): THREE.Object3D {
    return this.world.plane()?.root ?? this.player.mesh.root;
  }
  /** Blots on it. */
  get spots() {
    return blotsOn(this.own);
  }
  clean() {
    if (!this.spots) return;
    this.washes++;
    wash(this.own);
    this.drops.burst({ ...this.player.physics, y: this.player.physics.y + 1 }, 0xbfe6ff, 3);
    this.game.sound.splash(0.5);
  }

  update(dt: number, fire: boolean) {
    const plane = this.world.plane(),
      things = this.blobs.all.length || (fire && plane) ? this.world.around() : [],
      balloons = things.length || this.blobs.all.length || fire ? this.world.balloons() : [];
    this.pause = Math.max(0, this.pause - dt);
    if (plane && fire && !this.pause)
      this.shoot(plane, [...things.map((t) => t.target), ...balloons.map((b) => b.target)]);
    this.blobs.update(
      dt,
      [...things.map((t) => t.target), ...balloons.map((b) => b.target)],
      (at) => this.solid(at),
      (blob, at, which) => {
        // What those of others hit, their own computer says.
        if (!blob.own && which !== undefined && which < things.length) return;
        this.drops.burst(at, blob.color, which !== undefined && which >= things.length ? 6 : 1);
        if (which === undefined || !blob.own) return;
        if (which < things.length) this.paint(things[which], at, blob.color);
        else balloons[which - things.length].pop();
      },
    );
    this.drops.update(dt, this.blobs.all);
  }
  private solid({ x, y, z }: { x: number; y: number; z: number }) {
    const { ground, obstacles } = this.game;
    // High up there is nothing, and most blobs are there.
    if (y > 260) return false;
    return y < ground.below(x, z, y + 2).y || (y < 130 && !!obstacles.hit(x, z, 0.3, y, () => {}));
  }
  private shoot(plane: Plane, targets: Target[]) {
    const { pose } = plane,
      { ahead, top } = pose,
      from = {
        x: pose.x + ahead.x * MUZZLE.ahead + top.x * MUZZLE.up,
        y: pose.y + ahead.y * MUZZLE.ahead + top.y * MUZZLE.up,
        z: pose.z + ahead.z * MUZZLE.ahead + top.z * MUZZLE.up,
      },
      color = this.player.paint,
      b = this.blobs.shoot(from, aimAt(from, ahead, pose.velocity, targets), pose.velocity, color);
    this.pause = FIRE_EVERY;
    this.game.sound.squirt();
    this.world.tell({ kind: 'shots', color, blobs: [[b.x, b.y, b.z, b.vx, b.vy, b.vz].map((v) => short(v))] });
  }
  private paint({ thing, target, who, name }: Paintable, from: { x: number; y: number; z: number }, color: number) {
    // All blobs fly to the middle of whoever is helped to aim. Spread out a little, they look like paint and not like a tower.
    const wide = () => (Math.random() - 0.5) * target.r * 1.1,
      near = { x: target.x + wide(), y: target.y + wide() * 0.4, z: target.z + wide() },
      at = touchOf(thing, from, near).map((v) => short(v, 3));
    splat(thing, at, color, who === undefined ? 0.8 : 1);
    const { sound, hud, save, time, input } = this.game;
    sound.splat();
    save.stats.painted++;
    if (who === undefined) return;
    const counts = this.world.counts(who) && this.protection.hit(who, time);
    if (counts) {
      this.hits++;
      input.rumble(0.2, 0.5, 0.1);
      hud.toast(`🎨 Got the ${name}!`, '', false, 1.2);
    }
    this.world.tell({ kind: 'splat', who, color, at, counts });
  }

  /** Another player has shot. */
  seeShots({ color, blobs }: ShotsMessage) {
    for (const [x, y, z, vx, vy, vz] of blobs) this.blobs.add({ x, y, z, vx, vy, vz, age: 0, color, own: false });
  }
  /** Somebody was hit, perhaps this player: `thing` is what they sit in. */
  seeSplat({ color, at, counts, who }: SplatMessage, me: boolean, thing: THREE.Object3D | undefined, by: string) {
    const on = me ? this.own : thing;
    if (!on) return;
    splat(on, at, color);
    if (counts) this.protection.hit(who, this.game.time);
    if (!me) return;
    this.game.sound.splat();
    this.player.shake = Math.max(this.player.shake, 0.25);
    this.game.input.rumble(0.5, 0.3, 0.15);
    if (counts) this.game.hud.toast(`🎨 The ${by} got you!`, '', false, 1.4);
  }
  /** Height of the middle of something that stands at `y`. */
  static middle = (y: number) => y + MIDDLE;
}
