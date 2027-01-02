import type { CarInput } from '../core/controls';
import type { Pose, Ride } from './ride';
import { CARS, CHIMNEY, ENGINE_HALF, placeAhead, TrainMesh, WAGGON_FLOOR } from './trainMesh';
import { type Line, TrainPhysics } from './trainPhysics';

/** Half of the width of everything on the rails, and how high it is. */
const HALF_WIDTH = 1.42,
  HIGH = 3.9;

/** The Kettle Express: how it moves and how it looks. */
export class Train implements Ride {
  readonly name = 'train';
  readonly pose: TrainPhysics;
  /** It has no engine that hums. Its steam is heard by the turns of the wheels, see the journey. */
  readonly voice = {
    cylinders: 2,
    idle: 300,
    redline: 900,
    burble: 0,
    pipe: 2,
    open: 0,
    clatter: 0,
    pops: 0,
    volume: 0,
  };
  readonly radius = 1.5;
  readonly nose = ENGINE_HALF;
  readonly chaseDistance = 2.1;
  readonly eyes = { inside: { up: 3.4, ahead: -1.75, left: 1.62 }, bonnet: { up: 3.1, ahead: 5.1 } };
  readonly lamps: Ride['lamps'] = [
    { at: [0.8, 1.72, 4.7], color: [1, 0.86, 0.6], size: 3 },
    { at: [-0.8, 1.72, 4.7], color: [1, 0.86, 0.6], size: 3 },
  ];
  /** The journey says what is next. */
  dial = '';
  /** It is time to brake. */
  hurry = false;
  /** Metres that it has rolled in its life, backwards less. */
  rolled = 0;
  private readonly mesh = new TrainMesh();

  /** `railTop` is how high the rails are over the line. */
  constructor(
    line: Line,
    private readonly railTop: number,
  ) {
    this.pose = new TrainPhysics(line, ENGINE_HALF);
    this.show(this.pose, 0);
  }
  get root() {
    return this.mesh.root;
  }
  get power() {
    return this.pose.throttle;
  }
  /** From the middle of the engine to the end of the last coach. */
  get tail() {
    const { ahead, half } = CARS[CARS.length - 1];
    return half - ahead;
  }
  /** Where the steam comes out. */
  get chimney() {
    const { x, y, z, yaw } = this.pose;
    return {
      x: x + Math.sin(yaw) * CHIMNEY.ahead,
      y: y + this.railTop + CHIMNEY.up,
      z: z + Math.cos(yaw) * CHIMNEY.ahead,
    };
  }
  /** The middle of every coach: where people get in and out. */
  get coaches(): Pose[] {
    return CARS.slice(1, 3).map(({ ahead, half }) => this.pose.carAt(ahead, half));
  }
  /** The floor of a place on the goods waggon, from 0 in front to 2 behind. */
  waggonPlace(place: number) {
    const { ahead, half } = CARS[3],
      { x, y, z, yaw, pitch } = this.pose.carAt(ahead, half),
      on = placeAhead(place);
    return {
      x: x + Math.sin(yaw) * on,
      y: y + this.railTop + WAGGON_FLOOR - Math.sin(pitch) * on,
      z: z + Math.cos(yaw) * on,
      yaw,
      pitch,
    };
  }

  step(input: CarInput, dt: number) {
    this.pose.step(input, dt);
    this.rolled += this.pose.speed * dt;
  }
  /** Another computer drives it. */
  glide(dt: number) {
    this.pose.glide(dt);
    this.rolled += this.pose.speed * dt;
  }
  show(at: Omit<Pose, 'speed'>, ahead: number) {
    const further = this.pose.speed * ahead;
    this.mesh.show(
      [at, ...CARS.map((car) => this.pose.carAt(car.ahead + further, car.half))],
      this.railTop,
      this.rolled + further,
    );
  }
  /** Rails lead past everything. Whatever is in the way has to go. */
  hop() {
    return false;
  }
  bounce() {
    return 0;
  }

  /** The way out for a circle that touches the train. */
  hit(x: number, z: number, r: number, y?: number) {
    const { pose } = this;
    // Most of what asks is somewhere else on the island.
    if (Math.hypot(x - pose.x, z - pose.z) > this.tail + r + 2) return undefined;
    let best: { nx: number; nz: number; depth: number; top: number; vx: number; vz: number } | undefined;
    for (const { car, half } of [
      { car: pose as Pose, half: ENGINE_HALF },
      ...CARS.map(({ ahead, half }) => ({ car: pose.carAt(ahead, half), half })),
    ]) {
      if (y !== undefined && (y < car.y - 0.5 || y > car.y + HIGH)) continue;
      const sin = Math.sin(car.yaw),
        cos = Math.cos(car.yaw),
        dx = x - car.x,
        dz = z - car.z,
        along = dx * sin + dz * cos,
        aside = dx * cos - dz * sin,
        overLong = half + r - Math.abs(along),
        overWide = HALF_WIDTH + r - Math.abs(aside);
      if (overLong <= 0 || overWide <= 0) continue;
      const depth = Math.min(overLong, overWide);
      if (best && best.depth >= depth) continue;
      // Out through the nearest side, or in front of the nose
      const end = overLong < overWide ? Math.sign(along) || 1 : 0,
        side = end ? 0 : Math.sign(aside) || 1;
      best = {
        nx: end * sin + side * cos,
        nz: end * cos - side * sin,
        depth,
        top: car.y + HIGH,
        vx: sin * pose.speed,
        vz: cos * pose.speed,
      };
    }
    return best;
  }
}
