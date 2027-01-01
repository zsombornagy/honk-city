import * as THREE from 'three';
import type { CarInput } from '../core/controls';
import { PlaneMesh } from './planeMesh';
import { type Air, type Edges, PlanePhysics, type Vector } from './planePhysics';
import { type PlaneId, planeSpec } from './planes';
import type { Pose, Ride } from './ride';

/** What a pilot sees, and where the lamps are: the three planes have different shapes. */
const LOOKS: Record<PlaneId, { eyes: Ride['eyes']; wing: number; lamp: number; radius: number; chase: number }> = {
  stunt: {
    eyes: { inside: { up: 2.75, ahead: -0.45 }, bonnet: { up: 2.55, ahead: 1.6 } },
    wing: 5.2,
    lamp: 1.5,
    radius: 2.4,
    chase: 1.55,
  },
  jet: {
    eyes: { inside: { up: 2.3, ahead: 1.5 }, bonnet: { up: 2.1, ahead: 3.6 } },
    wing: 4.2,
    lamp: 1.35,
    radius: 2.4,
    chase: 1.7,
  },
  sea: {
    eyes: { inside: { up: 3.1, ahead: 1.6 }, bonnet: { up: 2.9, ahead: 3.4 } },
    wing: 5.8,
    lamp: 3.5,
    radius: 2.8,
    chase: 1.9,
  },
};
const AHEAD = new THREE.Vector3(),
  TOP = new THREE.Vector3(),
  LEFT = new THREE.Vector3(),
  TURN = new THREE.Matrix4();

/** One of the planes of the airport: how it flies and how it looks. */
export class Plane implements Ride {
  readonly name = 'plane';
  readonly nose = 0;
  readonly pose: PlanePhysics;
  /** Stays the same when another kind of plane is taken: whoever sits in it, paints it or shows it only knows this. */
  readonly root = new THREE.Group();
  private mesh: PlaneMesh;
  /** Somebody sits in it, and the engine runs. */
  running = false;

  constructor(ground: Air, edges: Edges, id: PlaneId = 'stunt') {
    this.pose = new PlanePhysics(ground, edges, planeSpec(id));
    this.mesh = new PlaneMesh(id);
    this.root.add(this.mesh.root);
  }
  get id(): PlaneId {
    return this.mesh.id;
  }
  /** Another kind of plane. */
  change(id: string) {
    const spec = planeSpec(id);
    this.pose.spec = spec;
    if (spec.id === this.id) return;
    this.mesh.root.removeFromParent();
    this.mesh = new PlaneMesh(spec.id);
    this.root.add(this.mesh.root);
  }
  get voice() {
    return this.pose.spec.voice;
  }
  get radius() {
    return LOOKS[this.id].radius;
  }
  get chaseDistance() {
    return LOOKS[this.id].chase;
  }
  get eyes() {
    return LOOKS[this.id].eyes;
  }
  get lamps(): Ride['lamps'] {
    const { wing, lamp } = LOOKS[this.id];
    return [
      { at: [wing, lamp, 0], color: [0.9, 0.05, 0.03], size: 2.2 },
      { at: [-wing, lamp, 0], color: [0.05, 0.8, 0.15], size: 2.2 },
      { at: [0, 2.9, -4.1], color: [0.8, 0.8, 0.75], size: 1.8 },
    ];
  }
  /** Where it points, and where its top is. */
  get axes(): { ahead: Vector; top: Vector } {
    return this.pose;
  }
  get propellerStands() {
    return this.mesh.still;
  }
  get power() {
    return this.pose.throttle;
  }
  step(input: CarInput, dt: number) {
    this.pose.step(input, dt);
  }
  get dial() {
    return `${Math.round(this.pose.y)} m`;
  }
  show({ x, y, z }: Omit<Pose, 'speed'>, _ahead: number, dt: number) {
    this.showAt(x, y, z, this.pose, dt);
  }
  /** With two arrows and not with angles: in a loop all angles jump at once. */
  showAt(x: number, y: number, z: number, { ahead, top }: { ahead: Vector; top: Vector }, dt: number) {
    AHEAD.copy(ahead as THREE.Vector3);
    TOP.copy(top as THREE.Vector3);
    LEFT.crossVectors(TOP, AHEAD);
    this.root.position.set(x, y + 0.1, z);
    this.root.quaternion.setFromRotationMatrix(TURN.makeBasis(LEFT, TOP, AHEAD));
    this.mesh.animate(this.running ? 0.3 + this.power * 0.7 : 0, dt);
  }
  hop(top: number) {
    return this.pose.hop(top);
  }
  bounce(nx: number, nz: number, depth: number) {
    return this.pose.bounce(nx, nz, depth);
  }
}
