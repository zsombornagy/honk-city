import * as THREE from 'three';
import { clamp, damp, wrapAngle } from '../../core/math';
import { Batch } from '../../graphics/batch';
import { trim } from './materials';
import type { PlayerBody } from './roadCar';

/** Metres over the ground, and behind the player. */
const HIGH = 26,
  BACK = 15;
/** Its fastest speed, in m/s: nobody outruns it on a road. */
const FASTEST = 75;
/** How wide its light is on the ground, in metres. */
export const LIGHT = 7.5;
/** How quickly the light follows: at 100 km/h it is a little behind, and a quick bend leaves it. */
const FOLLOWS = 4;
/** Seconds of light until the crew has somebody, and seconds without it until they have lost them. */
const SEES = 0.6,
  LOSES = 4;
/** How much of the light one sees in the air. */
const BEAM = 0.08;

const beam = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: BEAM,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  }),
  lamps = new THREE.MeshStandardMaterial({ color: 0xff3020, emissive: 0xff2010, roughness: 0.3 });

interface Shapes {
  body: THREE.BufferGeometry;
  rotor: THREE.BufferGeometry;
  tail: THREE.BufferGeometry;
  cone: THREE.BufferGeometry;
  lamp: THREE.BufferGeometry;
}
/** Seconds for which one still sees it fly away. */
const HOME = 9;

let shapes: Shapes | undefined;
function draw(): Shapes {
  const body = new Batch(),
    white = 0xf4f6f8,
    blue = 0x2456b0,
    dark = 0x23252b;
  // The cabin with its glass nose, the boom, the fin, and two skids
  body.add(new THREE.SphereGeometry(1, 18, 12).scale(1.05, 1.05, 1.9), white, 0, 0, 0);
  body.add(new THREE.SphereGeometry(1, 16, 10).scale(0.95, 0.88, 1.35), dark, 0, 0.08, 0.78);
  body.box(blue, 2.16, 0.26, 1.7, 0, -0.18, -0.55);
  body.add(new THREE.CylinderGeometry(0.14, 0.42, 4.2, 10).rotateX(-Math.PI / 2), white, 0, 0.3, -3.4);
  body.box(blue, 0.12, 1.25, 0.62, 0, 0.85, -5.35);
  body.box(white, 1.5, 0.08, 0.42, 0, 0.32, -4.9);
  body.box(dark, 0.34, 0.5, 0.5, 0, 1.15, -0.2);
  for (const s of [-1, 1]) {
    body.box(dark, 0.1, 0.1, 3.3, s * 0.95, -1.5, 0.1);
    for (const z of [-0.8, 0.9]) body.box(dark, 0.07, 0.75, 0.07, s * 0.85, -1.15, z);
  }
  const rotor = new Batch();
  for (const turn of [0, 1])
    rotor.add(new THREE.BoxGeometry(9.6, 0.04, 0.24).rotateY((turn * Math.PI) / 2), dark, 0, 0, 0);
  const tail = new Batch();
  for (const turn of [0, 1])
    tail.add(new THREE.BoxGeometry(0.04, 1.5, 0.12).rotateX((turn * Math.PI) / 2), dark, 0, 0, 0);
  // One metre long and one wide at its end, bright at the lamp and nothing at the ground
  const cone = new THREE.CylinderGeometry(0.05, 1, 1, 28, 1, true).translate(0, -0.5, 0),
    { position } = cone.attributes,
    colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) colors.fill(1 + position.getY(i) * 0.75, i * 3, i * 3 + 3);
  cone.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return {
    body: body.geometry()!,
    rotor: rotor.geometry()!,
    tail: tail.geometry()!,
    cone,
    lamp: new THREE.SphereGeometry(0.16, 8, 6),
  };
}

/**
 * The helicopter of the police. It flies over everything, and its searchlight runs after the player. Whoever is in the light cannot shake the cars off: the crew tells
 * them the way. In a tunnel, under a bridge and after quick bends it has to search.
 */
export class Helicopter {
  readonly group = new THREE.Group();
  x = 0;
  y = 0;
  z = 0;
  yaw = 0;
  /** Where the light falls. */
  readonly light = { x: 0, y: 0, z: 0 };
  private vx = 0;
  private vz = 0;
  /** Seconds of light on the player without a break, and seconds for which the crew still knows where the car must be. */
  private seen = 0;
  private knows = 0;
  /** Seconds until it is gone, when nobody needs it any more. */
  private home = 0;
  private readonly rotor: THREE.Mesh;
  private readonly tail: THREE.Mesh;
  private readonly cone: THREE.Mesh;

  constructor() {
    shapes ??= draw();
    const { body, rotor, tail, cone, lamp } = shapes;
    this.rotor = new THREE.Mesh(rotor, trim);
    this.rotor.position.y = 1.45;
    this.tail = new THREE.Mesh(tail, trim);
    this.tail.position.set(0.16, 0.85, -5.5);
    this.cone = new THREE.Mesh(cone, beam);
    this.cone.position.set(0, -1, 1);
    // It is drawn after everything that one sees through it.
    this.cone.renderOrder = 5;
    const red = new THREE.Mesh(lamp, lamps);
    red.position.set(0, 1.55, -5.35);
    this.group.add(new THREE.Mesh(body, trim), this.rotor, this.tail, red, this.cone);
    this.group.rotation.order = 'YXZ';
    this.group.visible = false;
  }
  get visible() {
    return this.group.visible;
  }
  /** With its light on. */
  get shines() {
    return this.visible && this.cone.visible;
  }
  /** Comes from far away, behind the player. */
  arrive(p: PlayerBody) {
    Object.assign(this, { x: p.x - Math.sin(p.yaw) * 190 + 60, z: p.z - Math.cos(p.yaw) * 190, y: p.y + HIGH + 30 });
    Object.assign(this.light, { x: p.x - Math.sin(p.yaw) * 60, y: p.y, z: p.z - Math.cos(p.yaw) * 60 });
    this.yaw = p.yaw;
    this.vx = this.vz = 0;
    this.seen = this.knows = this.home = 0;
    this.cone.visible = this.group.visible = true;
  }
  /** Gone at once. */
  leave() {
    this.group.visible = false;
  }
  /** Flies away with its light off. */
  flyHome() {
    if (!this.visible || this.home) return;
    this.home = HOME;
    this.cone.visible = false;
  }
  /** Returns whether the crew knows where the player is. `hidden`: there is a roof over the car. */
  update(dt: number, time: number, p: PlayerBody, ground: number, hidden: boolean): boolean {
    if (this.home) {
      this.home = Math.max(0, this.home - dt);
      this.vx = damp(this.vx, Math.sin(this.yaw) * FASTEST, 1, dt);
      this.vz = damp(this.vz, Math.cos(this.yaw) * FASTEST, 1, dt);
      this.x += this.vx * dt;
      this.y += 4 * dt;
      this.z += this.vz * dt;
      this.show(dt, time);
      if (!this.home) this.leave();
      return false;
    }
    const v = Math.hypot(p.vx, p.vz),
      // Behind somebody who drives, and in a slow circle around somebody who stands
      turn = v > 4 ? Math.atan2(p.vx, p.vz) : time * 0.25,
      goal = { x: p.x + p.vx * 0.6 - Math.sin(turn) * BACK, z: p.z + p.vz * 0.6 - Math.cos(turn) * BACK },
      dx = goal.x - this.x,
      dz = goal.z - this.z,
      d = Math.hypot(dx, dz) || 1,
      want = Math.min(FASTEST, d * 1.2);
    this.vx = damp(this.vx, (dx / d) * want + p.vx * 0.5, 2, dt);
    this.vz = damp(this.vz, (dz / d) * want + p.vz * 0.5, 2, dt);
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.y = damp(this.y, Math.max(ground, p.y) + HIGH + Math.sin(time * 0.8), 1.2, dt);
    const ahead = Math.hypot(p.x - this.x, p.z - this.z) > 3 ? Math.atan2(p.x - this.x, p.z - this.z) : this.yaw;
    this.yaw = wrapAngle(this.yaw + clamp(wrapAngle(ahead - this.yaw), -1, 1) * (1 - Math.exp(-3 * dt)));
    // Over somebody who is hidden the light looks around where the car went in.
    const { light } = this,
      aim = hidden ? { x: light.x + Math.sin(time * 1.7) * 6, z: light.z + Math.cos(time * 1.3) * 6 } : p;
    light.x = damp(light.x, aim.x, hidden ? 1 : FOLLOWS, dt);
    light.z = damp(light.z, aim.z, hidden ? 1 : FOLLOWS, dt);
    light.y = damp(light.y, p.y, 5, dt);
    const lit = !hidden && Math.hypot(p.x - light.x, p.z - light.z) < LIGHT + 1;
    this.seen = lit ? this.seen + dt : 0;
    this.show(dt, time);
    if (this.seen >= SEES) this.knows = LOSES;
    else this.knows -= dt;
    return this.knows > 0;
  }
  /** For the computers of others, which are only told where it is. */
  follow([x, y, z, yaw, lx, lz]: number[], lightAt: number, dt: number, time: number) {
    const near = this.visible && Math.hypot(x - this.x, z - this.z) < 60,
      part = near ? 1 - Math.exp(-9 * dt) : 1;
    this.vx = (x - this.x) * part * (near ? 1 / Math.max(dt, 1e-3) : 0);
    this.vz = (z - this.z) * part * (near ? 1 / Math.max(dt, 1e-3) : 0);
    this.x += (x - this.x) * part;
    this.y += (y - this.y) * part;
    this.z += (z - this.z) * part;
    this.yaw = wrapAngle(this.yaw + wrapAngle(yaw - this.yaw) * part);
    // Without a place for the light it is switched off.
    this.cone.visible = lx !== undefined;
    if (this.cone.visible) {
      this.light.x += (lx - this.light.x) * part;
      this.light.z += (lz - this.light.z) * part;
      this.light.y = lightAt;
    }
    this.group.visible = true;
    this.show(dt, time);
  }
  get news(): number[] {
    const { x, y, z, yaw, light } = this;
    return !this.visible ? [] : this.shines ? [x, y, z, yaw, light.x, light.z] : [x, y, z, yaw];
  }
  private show(dt: number, time: number) {
    const { group, yaw, vx, vz } = this,
      // The nose goes down when it hurries, and it leans into a bend.
      along = vx * Math.sin(yaw) + vz * Math.cos(yaw),
      side = vx * Math.cos(yaw) - vz * Math.sin(yaw);
    group.position.set(this.x, this.y, this.z);
    group.rotation.set(
      damp(group.rotation.x, clamp(along * 0.008, -0.2, 0.35), 3, dt),
      yaw,
      damp(group.rotation.z, clamp(-side * 0.012, -0.35, 0.35), 3, dt),
    );
    this.rotor.rotation.y = time * 31;
    this.tail.rotation.x = time * 47;
    lamps.emissiveIntensity = time % 1.1 < 0.15 ? 5 : 0.2;
    // The beam, from the lamp to the ground: turned in the space of the helicopter
    group.updateMatrixWorld();
    AT.set(this.light.x, this.light.y - 0.5, this.light.z);
    group.worldToLocal(AT).sub(this.cone.position);
    const long = AT.length();
    this.cone.scale.set(LIGHT, long, LIGHT);
    this.cone.quaternion.setFromUnitVectors(DOWN, AT.normalize());
  }
}
const AT = new THREE.Vector3(),
  DOWN = new THREE.Vector3(0, -1, 0);
/** For the first picture: the graphics card learns the beam before somebody is chased. */
export const beamSample = () => new THREE.Mesh(new THREE.BoxGeometry().setAttribute('color', WHITE()), beam);
const WHITE = () => new THREE.BufferAttribute(new Float32Array(72).fill(1), 3);
