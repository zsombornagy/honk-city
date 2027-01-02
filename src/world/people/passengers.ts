import type { Point } from '../plan';
import type { Feet } from './feet';
import type { Walker } from './walker';

/** How fast somebody goes to the door, in m/s. */
const BRISK = 2.4;
/** They are back where they live when the player is so far away from both places, in metres. Nobody sees how. */
const HOME = 95;

/** Everybody who goes by bus: to the door, in it, and out again at another stop. */
export class Passengers {
  constructor(
    private readonly all: readonly Walker[],
    private readonly feet: Feet,
  ) {}

  /** How many people at this stop want to get in. */
  waiting(stop: number) {
    return this.all.filter((p) => p.busStop === stop && !p.bus && p.state === 'walk').length;
  }
  /** The next one goes to the door. */
  board(stop: number, door: Point) {
    const p = this.all.find((q) => q.busStop === stop && !q.bus && q.state === 'walk');
    if (p) Object.assign(p, { bus: 'boards', goal: door, rest: undefined });
    return p;
  }
  /** Out of the door, and to a place at the shelter. */
  alight(count: number, door: Point & { y: number }, places: (i: number) => Point) {
    this.all
      .filter((p) => p.bus === 'rides' || p.bus === 'boards')
      .slice(0, count)
      .forEach((p, i) => {
        const side = (i % 3) * 0.6 - 0.6;
        Object.assign(p, {
          bus: 'there',
          x: door.x + side,
          z: door.z + side,
          floor: door.y,
          y: door.y,
          goal: places(i),
        });
        p.was = { x: p.x, z: p.z };
      });
  }
  /** There is no bus any more: whoever sits in it is at home again. */
  goHome() {
    for (const p of this.all) if (p.bus) this.home(p);
  }
  private home(p: Walker) {
    const { x, z, y } = p.seat ? { ...p.seat, y: p.floor } : p.walk.at(p.s);
    Object.assign(p, { bus: undefined, goal: undefined, x, z, floor: y, y, state: 'walk', was: { x, z } });
  }
  /** Returns true for somebody whom nobody can see. */
  rides(p: Walker, car: Point): boolean {
    if (p.bus === 'there') {
      const at = p.seat ?? p.walk.at(p.s),
        far = (o: Point) => Math.hypot(o.x - car.x, o.z - car.z) > HOME;
      if (far(p) && far(at)) this.home(p);
    }
    return p.bus === 'rides';
  }
  /** One step to where they want to go. Returns false for everybody who does not go by bus. */
  move(p: Walker, dt: number): { yaw: number; stands: boolean } | undefined {
    const { goal } = p;
    if (!p.bus || !goal) return undefined;
    const dx = goal.x - p.x,
      dz = goal.z - p.z,
      d = Math.hypot(dx, dz);
    if (d < 0.25) {
      if (p.bus === 'boards') p.bus = 'rides';
      return { yaw: p.mesh.rotation.y, stands: true };
    }
    // Straight on: the bus itself would be in the way otherwise.
    const step = Math.min(d, BRISK * dt);
    p.x += (dx / d) * step;
    p.z += (dz / d) * step;
    p.floor = this.feet.floorAt(p);
    return { yaw: Math.atan2(dx, dz), stands: false };
  }
}
