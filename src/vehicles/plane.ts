import type { CarInput } from '../core/controls';
import { PlaneMesh } from './planeMesh';
import { type Air, type Edges, PlanePhysics } from './planePhysics';
import type { Pose, Ride } from './ride';

/** The plane of the airport: how it flies and how it looks. */
export class Plane implements Ride {
  readonly name = 'plane';
  readonly nose = 0;
  readonly pose: PlanePhysics;
  readonly voice = {
    cylinders: 9,
    idle: 700,
    redline: 2600,
    burble: 0.35,
    pipe: 0.8,
    open: 0.8,
    clatter: 0.15,
    pops: 0.2,
    volume: 0.8,
  };
  readonly radius = 2.4;
  readonly chaseDistance = 1.55;
  readonly eyes = { inside: { up: 2.75, ahead: -0.45 }, bonnet: { up: 2.55, ahead: 1.6 } };
  readonly lamps: Ride['lamps'] = [
    { at: [5.2, 1.5, 0.75], color: [0.9, 0.05, 0.03], size: 2.2 },
    { at: [-5.2, 1.5, 0.75], color: [0.05, 0.8, 0.15], size: 2.2 },
    { at: [0, 2.9, -4.1], color: [0.8, 0.8, 0.75], size: 1.8 },
  ];
  private readonly mesh = new PlaneMesh();
  /** Somebody sits in it, and the engine runs. */
  running = false;

  constructor(ground: Air, edges: Edges) {
    this.pose = new PlanePhysics(ground, edges);
  }
  get root() {
    return this.mesh.root;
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
  show({ x, y, z, yaw, pitch, roll }: Omit<Pose, 'speed'>, _ahead: number, dt: number) {
    this.root.position.set(x, y + 0.1, z);
    this.root.rotation.set(pitch, yaw, roll);
    this.animate(dt);
  }
  private animate(dt: number) {
    this.mesh.animate(this.running ? 0.3 + this.power * 0.7 : 0, dt);
  }
  hop(top: number) {
    return this.pose.hop(top);
  }
  bounce(nx: number, nz: number, depth: number) {
    return this.pose.bounce(nx, nz, depth);
  }
}
