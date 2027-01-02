import * as THREE from 'three';
import { clamp, damp, lerp, wrapAngle } from '../core/math';
import type { CarMesh } from '../vehicles/carMesh';
import type { Ride } from '../vehicles/ride';
import type { GameContext } from './context';
import { Leash } from './leash';
import type { PlayerCar } from './playerCar';

/** How far the steering wheel of the car turns with the keyboard; a T248 turns 450 degrees to each side. */
const KEYBOARD_TURN = 130,
  WHEEL_TURN = 450;
/** Radians to each side for the head of the driver, and for a look over the shoulder. */
const HEAD = 1.9,
  BACK_INSIDE = -2.6;
/** Seconds that the camera behind the car looks ahead for houses. */
const SOON = 0.25;
/** Metres above the road: just below the ceiling of a tunnel. */
const UNDER_ROOF = 5.6;
const TURN = new THREE.Quaternion(),
  HEAD_TURN = new THREE.Quaternion(),
  EULER = new THREE.Euler();
const NOSE = new THREE.Vector3(),
  UP = new THREE.Vector3(),
  VIEW = new THREE.Vector3(),
  AIM = new THREE.Vector3(),
  BASIS = new THREE.Matrix4();
type Point3 = [x: number, y: number, z: number];
/** How something is turned that points to `ahead`, with its top at `top`. */
function turnOf({ ahead, top }: NonNullable<Ride['axes']>, into: THREE.Quaternion) {
  NOSE.copy(ahead as THREE.Vector3);
  UP.copy(top as THREE.Vector3);
  return into.setFromRotationMatrix(BASIS.makeBasis(VIEW.crossVectors(UP, NOSE), UP, NOSE));
}

/** Where the player looks from: behind the car, inside, on the bonnet, or flying over the city before the start. */
export class CameraRig {
  /** Direction of the camera behind the car; it follows the car a little late. */
  private yaw = 0;
  private readonly leash = new Leash();
  private lookedBack = false;
  /** Small turn of the head into a corner. */
  private glance = 0;
  /** Where the player looks on purpose: to the left, and up or down. */
  private look = 0;
  private tilt = 0;
  /** Seconds since the player last looked around. */
  private idle = 0;
  /** Behind a plane: where the camera looks and where its top is, a little later than the plane. */
  private chased?: { ahead: THREE.Vector3; top: THREE.Vector3 };
  private frames = 0;
  /** The car whose mirror has a picture already. */
  private mirrorOf?: CarMesh;

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
  ) {}

  /** Straight behind the car at once, after it was put somewhere else. */
  snap() {
    this.yaw = this.player.physics.yaw;
    this.chased = undefined;
    this.look = this.tilt = 0;
    this.leash.drop();
  }
  update(dt: number) {
    const { player } = this,
      { hud } = this.game;
    player.shake = damp(player.shake, 0, 6, dt);
    this.lookAround(dt);
    const { ride } = player;
    // From inside it goes straight to its place behind the car, and with a look back straight to the other side.
    const { back } = this.game.input.look;
    if (!hud.visible || this.player.view === 'inside' || this.player.view === 'bonnet' || back !== this.lookedBack)
      this.leash.drop();
    this.lookedBack = back;
    if (!hud.visible) this.flyOverCity();
    else if (ride && (this.player.view === 'inside' || this.player.view === 'bonnet'))
      this.sitInRide(ride, this.player.view);
    else if (this.player.view === 'inside') this.sitInside(dt);
    else if (this.player.view === 'bonnet') this.standOnBonnet();
    else if (ride?.axes) this.chasePlane(dt, ride, ride.axes, this.player.view === 'far');
    else this.follow(dt, this.player.view === 'far');
  }

  /** A head cannot turn as far as a camera can fly. */
  private get around() {
    const { input } = this.game;
    if (!input.look.back) return this.look;
    return this.player.view === 'inside' ? BACK_INSIDE : Math.PI;
  }
  private lookAround(dt: number) {
    const { look: wish } = this.game.input,
      { view } = this.player,
      seated = view === 'inside' || view === 'bonnet';
    this.idle += dt;
    if (wish.held) {
      this.look -= wish.x * 0.006;
      this.tilt += wish.y * 0.004;
    }
    this.look -= wish.turn * (seated ? 2.8 : 1.9) * dt;
    this.tilt += wish.lift * 1.1 * dt;
    if (wish.held || wish.turn || wish.lift) this.idle = 0;
    // The head turns back at once. The camera waits, and beside a parked car it stays.
    else if (seated ? this.idle > 0.1 : this.idle > 1 && Math.abs(this.player.physics.speed) > 2) {
      this.look = damp(this.look, 0, 5, dt);
      this.tilt = damp(this.tilt, 0, 5, dt);
    }
    this.look = view === 'inside' ? clamp(this.look, -HEAD, HEAD) : wrapAngle(this.look);
    this.tilt = seated ? clamp(this.tilt, -0.5, 0.4) : clamp(this.tilt, -0.3, 1);
  }

  private flyOverCity() {
    const { stage, time } = this.game,
      a = time * 0.05 + 0.6;
    stage.camera.position.set(Math.cos(a) * 120, 52, Math.sin(a) * 120);
    stage.camera.lookAt(0, 0, 0);
    stage.setFieldOfView(58);
  }
  private get jolt() {
    return (Math.random() - 0.5) * this.player.shake * 0.5;
  }
  /** From wide to wider: speed looks faster that way. */
  private widen(slow: number, fast: number, top: number) {
    this.game.stage.setFieldOfView(lerp(slow, fast, clamp(Math.abs(this.player.physics.speed) / top, 0, 1)));
  }

  /** Screwed to the car: uphill, in a jump and on a slope it tilts with it. */
  private standOnBonnet() {
    const { height, forward } = this.player.spec.bonnetView,
      { x, y, z, yaw, pitch, lean } = this.player.physics;
    this.ride(TURN.setFromEuler(EULER.set(pitch, yaw, lean, 'YXZ')), { x, y, z }, [0, height, forward], 0.4);
    this.widen(68, 82, 45);
  }
  /** The eyes of a pilot. They lean with the plane. */
  private sitInRide({ eyes, axes }: Ride, view: 'inside' | 'bonnet') {
    const { x, y, z, yaw, pitch, roll } = this.player.physics,
      { up, ahead, left = 0 } = eyes[view];
    if (axes) turnOf(axes, TURN);
    else TURN.setFromEuler(EULER.set(pitch, yaw, roll, 'YXZ'));
    this.ride(TURN, { x, y, z }, [left, up, ahead], 0.3);
    this.widen(64, 76, 60);
  }
  /** Puts the camera onto something that is turned like this, `from` its middle, and lets the head turn there. */
  private ride(turn: THREE.Quaternion, at: { x: number; y: number; z: number }, from: Point3, shaky: number) {
    const { camera } = this.game.stage;
    camera.position
      .set(...from)
      .applyQuaternion(turn)
      .add(at);
    camera.position.y += this.jolt * shaky;
    // It looks along +z and a camera along -z: half a turn.
    camera.quaternion
      .copy(turn)
      .multiply(HEAD_TURN.setFromEuler(EULER.set(-0.06 - this.tilt, Math.PI + this.around, 0, 'YXZ')));
  }
  private follow(dt: number, far: boolean) {
    const c = this.player.physics,
      { camera } = this.game.stage,
      size = this.player.ride?.chaseDistance ?? this.player.spec.chaseDistance;
    const back = (far ? 14 : 8) * size,
      up = (far ? 7.5 : 3.7) * size,
      jx = this.jolt,
      jy = this.jolt;
    // In a slide look a little to where the car really goes.
    const moving = c.speed < -1.5 ? c.yaw : Math.hypot(c.vx, c.vz) > 4 ? Math.atan2(c.vx, c.vz) : c.yaw;
    const want = c.yaw + clamp(wrapAngle(moving - c.yaw), -0.5, 0.5) * 0.6;
    this.yaw = wrapAngle(this.yaw + wrapAngle(want - this.yaw) * (1 - Math.exp(-5 * dt)));
    const way = this.yaw + this.around,
      cx = Math.sin(way),
      cz = Math.cos(way);
    // Come closer instead of looking through a house. It looks over a low wall, and past a tree: those fly away from the car as well.
    // It also looks at where the car is about to be, so it is on its way before the corner of the house comes.
    const wall = (k: number, soon: number) =>
      !!this.game.obstacles.hit(
        c.x + c.vx * soon - cx * k,
        c.z + c.vz * soon - cz * k,
        0.6,
        // Not higher than the camera can be in a tunnel, or it would look over the walls there.
        c.y + lerp(1, Math.min(up, UNDER_ROOF), k / back),
        () => {},
      );
    const distance = this.leash.update(back, (k) => wall(k, 0) || wall(k, SOON), dt);
    camera.position.set(
      c.x - cx * distance + jx,
      c.y + up * (0.6 + (0.4 * distance) / back) + this.tilt * distance + jy,
      c.z - cz * distance + jx,
    );
    // Not in the ground, and in a tunnel not in the ceiling
    const { height } = this.game.ground,
      { position: p } = camera,
      floor = height(p.x, p.z, c.y + 2);
    p.y = Math.max(p.y, floor + 1.3, height((p.x + c.x) / 2, (p.z + c.z) / 2, c.y + 2) + 1.1);
    if (height(p.x, p.z) > floor + 7) p.y = Math.min(p.y, floor + UNDER_ROOF);
    // And not under water: from there one would see neither the sea nor the car.
    if (c.depth > 0.7) p.y = Math.max(p.y, c.y + c.depth + 0.7);
    // Ahead of the car while driving; whoever flies around it wants to see the car itself.
    const ahead = 5 * Math.max(0, Math.cos(this.around));
    camera.lookAt(c.x + cx * ahead, c.y + 1.5, c.z + cz * ahead);
    this.widen(58, 76, 50);
  }
  /**
   * Behind a plane, wherever that points. In a loop it goes along over the top, and in a bend it leans only half as far as the plane: whoever
   * sees the horizon stand on its side does not know any more where the ground is.
   */
  private chasePlane(dt: number, { chaseDistance }: Ride, { ahead, top }: NonNullable<Ride['axes']>, far: boolean) {
    const c = this.player.physics,
      { camera } = this.game.stage;
    NOSE.copy(ahead as THREE.Vector3);
    // The more upright and level it is, the more the world decides what is up.
    const upright = clamp((top.y + 0.5) / 0.8, 0, 1) * (1 - ahead.y * ahead.y);
    UP.copy(top as THREE.Vector3);
    UP.y += 0.9 * upright;
    UP.normalize();
    this.chased ??= { ahead: NOSE.clone(), top: UP.clone() };
    const { chased } = this;
    chased.ahead.lerp(NOSE, 1 - Math.exp(-6 * dt)).normalize();
    chased.top.lerp(UP, 1 - Math.exp(-4 * dt));
    chased.top.addScaledVector(chased.ahead, -chased.top.dot(chased.ahead)).normalize();
    const most = (far ? 14 : 8) * chaseDistance,
      up = (far ? 5 : 2.6) * chaseDistance;
    // Looking around turns it around the plane.
    VIEW.copy(chased.ahead).applyAxisAngle(chased.top, this.around);
    // Whoever has bounced off a tower has it behind them now, and the camera would be inside.
    const place = (k: number, into: THREE.Vector3) =>
        into
          .set(c.x, c.y + 1.5, c.z)
          .addScaledVector(VIEW, -k)
          .addScaledVector(chased.top, (up * k) / most + this.tilt * k),
      // Asked about the very place where the camera would be, or it ends up in a wall all the same.
      back = this.leash.update(
        most,
        (k) => {
          const { x, y, z } = place(k, AIM);
          return !!this.game.obstacles.hit(x, z, 0.8, y, () => {});
        },
        dt,
      );
    place(back, camera.position);
    camera.position.x += this.jolt;
    camera.position.y += this.jolt;
    const { x, z } = camera.position,
      { y: floor } = this.game.ground.below(x, z, c.y + 4);
    camera.position.y = Math.max(camera.position.y, floor + 1.3);
    camera.up.copy(chased.top);
    AIM.set(c.x, c.y + 1.5, c.z).addScaledVector(VIEW, 9 * Math.max(0, Math.cos(this.around)));
    camera.lookAt(AIM);
    camera.up.set(0, 1, 0);
    this.widen(60, 84, 120);
  }
  /** Eyes of the driver: fixed to the seat, with a small glance into corners. */
  private sitInside(dt: number) {
    const { player } = this,
      { input, save, stage, time } = this.game,
      { camera } = stage,
      c = player.physics,
      inside = player.mesh.cockpit;
    // The wheel on the screen turns exactly as far as the real one.
    const turn = input.wheelConnected ? save.steerRange * WHEEL_TURN : KEYBOARD_TURN;
    inside.update(
      {
        angle: (c.steer * turn * Math.PI) / 180,
        kmh: Math.abs(c.wheels) * 3.6,
        top: c.spec.gears.at(-1)! * 3.6,
        rev: c.gearbox.rev,
        gear: c.gearbox.gear,
        sway: c.yawRate * c.speed,
        rain: player.rainOn,
        time,
        damage: player.damage,
      },
      dt,
    );
    this.glance = damp(this.glance, clamp(c.yawRate * 0.16, -0.2, 0.2), 4, dt);
    inside.group.updateWorldMatrix(true, false);
    camera.position.copy(inside.eye).applyMatrix4(inside.group.matrixWorld);
    camera.position.y += Math.sin(time * 37) * player.shake * 0.03;
    // The car looks along +z and a camera along -z: half a turn.
    camera.quaternion
      .setFromRotationMatrix(inside.group.matrixWorld)
      .multiply(TURN.setFromEuler(EULER.set(-0.075 - this.tilt, Math.PI + this.glance + this.around, 0, 'YXZ')));
    this.widen(62, 68, 45);
  }

  /**
   * Draws what the player sees. The mirror is a second picture and costs about a sixth of the first one. Only a computer that has
   * nothing else left to give up gets a new one every other frame.
   */
  draw() {
    const { mesh } = this.player,
      { stage } = this.game;
    this.frames++;
    let placed = false;
    if (mesh.cockpit.group.visible) {
      placed = this.mirrorOf !== mesh || !stage.quality.simplest || this.frames % 2 === 0;
      if (placed) this.drawMirror();
      this.mirrorOf = mesh;
    } else this.mirrorOf = undefined;
    stage.draw(placed);
  }
  drawMirror() {
    const { mirror, mirrorCamera, group } = this.player.mesh.cockpit,
      { renderer, scene } = this.game.stage;
    mirrorCamera.updateWorldMatrix(true, false);
    group.visible = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(mirror);
    renderer.render(scene, mirrorCamera);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = true;
    group.visible = true;
  }
}
