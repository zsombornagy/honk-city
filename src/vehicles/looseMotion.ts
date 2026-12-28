import * as THREE from 'three';
import { wrapAngle } from '../core/math';

/** What a flying piece can hit. */
export interface Surroundings {
  /** Where pieces go that are not on the car any more. */
  scene: THREE.Object3D;
  ground(x: number, z: number): number;
  wall(x: number, z: number, radius: number): { nx: number; nz: number; depth: number } | undefined;
}

const GRAVITY = 14;
const UP = new THREE.Vector3(0, 1, 0),
  THIN = new THREE.Vector3(),
  TURN = new THREE.Quaternion(),
  EULER = new THREE.Euler(0, 0, 0, 'YXZ'),
  P = new THREE.Vector3(),
  S = new THREE.Vector3();

/** One piece in the air or on the road. It bounces, slides and comes to rest on its flat side; a wheel rolls. */
export class Flight {
  /** Middle of the piece in the world. */
  readonly at = new THREE.Vector3();
  readonly turn = new THREE.Quaternion();
  readonly speed = new THREE.Vector3();
  readonly spin = new THREE.Vector3();
  resting = false;
  /** Left the car this many seconds ago. */
  private age = 0;
  private yaw = 0;
  private roll = 0;

  /** `middle` is in the space of the car, `thin` is the direction that points up when the piece lies flat. */
  constructor(
    private readonly object: THREE.Object3D,
    private readonly middle: THREE.Vector3,
    private readonly thin: THREE.Vector3,
    /** Half of its thickness, lying on the road. */
    private readonly half: number,
    /** Only for a wheel: its radius. */
    private readonly wheel = 0,
  ) {
    object.updateWorldMatrix(true, false);
    object.matrixWorld.decompose(P, this.turn, S);
    this.at.copy(middle).applyMatrix4(object.matrixWorld);
    // From now on it belongs to the scene, also in the picture that is drawn before it first moves.
    this.show();
  }

  /** Returns how hard it hit the road in this moment, or 0. */
  update(dt: number, around: Surroundings): number {
    if (this.resting) return 0;
    const { at, speed } = this;
    this.age += dt;
    speed.y -= GRAVITY * dt;
    at.addScaledVector(speed, dt);
    const wall = around.wall(at.x, at.z, 0.35);
    if (wall) {
      at.x += wall.nx * wall.depth;
      at.z += wall.nz * wall.depth;
      const into = speed.x * wall.nx + speed.z * wall.nz;
      if (into < 0) {
        speed.x -= wall.nx * into * 1.5;
        speed.z -= wall.nz * into * 1.5;
      }
    }
    const rolling = this.wheel > 0 && Math.hypot(speed.x, speed.z) > 0.9 && this.age < 9,
      floor = around.ground(at.x, at.z) + 0.08 + (rolling ? this.wheel : this.half);
    let knock = 0;
    if (at.y <= floor) {
      at.y = rolling ? floor : Math.max(floor, at.y);
      if (speed.y < -1.2) knock = -speed.y;
      speed.y = speed.y < -1.2 ? speed.y * -0.38 : 0;
      const slow = Math.exp(-(rolling ? 0.35 : 3.4) * dt);
      speed.x *= slow;
      speed.z *= slow;
      if (!rolling) this.lieDown(dt);
    } else if (!rolling)
      this.turn.premultiply(TURN.setFromEuler(EULER.set(this.spin.x * dt, this.spin.y * dt, this.spin.z * dt, 'YXZ')));
    if (rolling) this.rollOn(dt);
    this.show();
    return knock;
  }
  private rollOn(dt: number) {
    const { speed } = this,
      v = Math.hypot(speed.x, speed.z),
      way = Math.atan2(speed.x, speed.z);
    this.yaw = this.roll === 0 ? way : this.yaw + wrapAngle(way - this.yaw) * Math.min(1, dt * 8);
    this.roll += (v / this.wheel) * dt;
    // It wobbles more and more the slower it gets.
    const tilt = (Math.sin(this.age * 9) * 0.35) / Math.max(1.2, v);
    this.turn.setFromEuler(EULER.set(this.roll, this.yaw, tilt, 'YXZ'));
  }
  private lieDown(dt: number) {
    const { speed, turn } = this;
    THIN.copy(this.thin).applyQuaternion(turn);
    P.copy(UP).multiplyScalar(THIN.y < 0 ? -1 : 1);
    TURN.setFromUnitVectors(THIN, P).multiply(turn);
    turn.slerp(TURN, 1 - Math.exp(-9 * dt));
    if (Math.abs(THIN.y) > 0.9995 && Math.hypot(speed.x, speed.y, speed.z) < 0.15) this.resting = true;
  }
  private show() {
    this.object.quaternion.copy(this.turn);
    this.object.position.copy(this.at).sub(P.copy(this.middle).applyQuaternion(this.turn));
  }

  /** On the way back to the car, `k` from 0 to 1. */
  comeBack(k: number, car: THREE.Matrix4) {
    car.decompose(P, TURN, S);
    const home = S.copy(this.middle).applyMatrix4(car),
      { object } = this;
    object.quaternion.copy(this.turn).slerp(TURN, k);
    const middle = P.copy(this.at).lerp(home, k);
    middle.y += Math.sin(k * Math.PI) * 1.4;
    object.position.copy(middle).sub(home.copy(this.middle).applyQuaternion(object.quaternion));
  }
}
