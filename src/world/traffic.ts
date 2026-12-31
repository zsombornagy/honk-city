import * as THREE from 'three';
import { damp, makeRng, pick } from '../core/math';
import { ALONE, type Company, Driver, type Reckless, type TrafficContact } from './driver';
import type { MovingBody } from './motion';
import { BLOCKS, type Crossing, inCity, LANE, roadAt } from './plan';

class CityDriver extends Driver {
  /** Crossing it comes from, the one it drives to, and the one after that. */
  from: Crossing;
  to: Crossing;
  next: Crossing;
  constructor(i: number) {
    super(i);
    this.from = [(i * 2 + 1) % BLOCKS, (i * 3 + 1) % (BLOCKS + 1)];
    this.to = this.next = [this.from[0] + 1, this.from[1]];
  }
}

/** Calm city drivers: they keep to the right lane, brake for others and forgive every bump. */
export class Traffic {
  readonly group = new THREE.Group();
  private readonly list: CityDriver[] = [];
  private readonly rng = makeRng(11);
  onHonk: (x: number, z: number) => void = () => {};

  constructor(count: number) {
    for (let i = 0; i < count; i++) {
      const d = new CityDriver(i);
      this.group.add(d.mesh.root);
      d.next = this.choose(d);
      const p = this.lane(d, 25);
      d.x = p.x;
      d.z = p.z;
      d.yaw = Math.PI / 2;
      this.list.push(d);
    }
  }

  private choose(d: CityDriver): Crossing {
    const [x, z] = d.to;
    const options = (
      [
        [x + 1, z],
        [x - 1, z],
        [x, z + 1],
        [x, z - 1],
      ] as Crossing[]
    ).filter((n) => inCity(n) && !(n[0] === d.from[0] && n[1] === d.from[1]));
    return pick(options, this.rng);
  }
  /** A point in the right lane, `back` metres before the crossing ahead. */
  private lane(d: CityDriver, back: number, a = d.from, b = d.to) {
    const dx = b[0] - a[0],
      dz = b[1] - a[1];
    // The right side of the direction (dx, dz) seen from above.
    return { x: roadAt(b[0]) - dx * back - dz * LANE, z: roadAt(b[1]) - dz * back + dx * LANE, dx, dz };
  }

  get cars(): readonly Driver[] {
    return this.list;
  }

  /** For another computer: every car, and the crossings of its way. */
  pack(): number[][] {
    return this.list.map((d) => [...d.pack(), ...d.from, ...d.to, ...d.next]);
  }
  follow(rows: readonly number[][]) {
    rows.forEach((row, i) => {
      const d = this.list[i],
        [a, b, c, e, f, g] = row.slice(9),
        way = [
          [a, b],
          [c, e],
          [f, g],
        ] as Crossing[];
      if (!d || row.length !== 15 || !way.every((n) => n.every(Number.isInteger) && inCity(n))) return;
      if (d.follow(row)) [d.from, d.to, d.next] = way;
    });
  }

  /**
   * `reckless` are cars that brake for nobody: police and thieves. Returns the car that the player touches.
   */
  update(
    dt: number,
    time: number,
    car: MovingBody,
    reckless: readonly Reckless[] = [],
    { others }: Company = ALONE,
  ): TrafficContact | undefined {
    let contact: TrafficContact | undefined;
    for (const d of this.list) {
      d.settle(dt);
      if (d.dizzy > 0) d.slide(dt);
      else {
        const line = this.lane(d, 0);
        const left = (line.x - d.x) * line.dx + (line.z - d.z) * line.dz;
        // Start turning before the crossing: aim at the lane of the next street.
        if (left < 9) {
          d.from = d.to;
          d.to = d.next;
          d.next = this.choose(d);
        }
        const l = this.lane(d, 0);
        const remaining = (l.x - d.x) * l.dx + (l.z - d.z) * l.dz;
        const turn = d.steer({ x: l.x - l.dx * (remaining - 7), z: l.z - l.dz * (remaining - 7) }, dt);
        let want = Math.min(Math.abs(turn) > 0.35 ? 4.5 : 9.5, d.behindAll(car, 6.5));
        for (const o of reckless) want = Math.min(want, d.behind(o, 9));
        for (const o of others) want = Math.min(want, d.behindAll(o, 6.5));
        // Two cars that wait for each other for too long simply squeeze past.
        if (d.waiting < 5)
          for (const o of this.list) if (o !== d) want = Math.min(want, d.behind(o, 6.5), d.givesWay(o));
        d.waiting = want < 0.5 ? d.waiting + dt : Math.max(0, d.waiting - dt * 2);
        if (d.waiting > 3 && d.waiting - dt <= 3 && Math.hypot(car.x - d.x, car.z - d.z) < 14) this.onHonk(d.x, d.z);
        d.speed = damp(d.speed, want, want < d.speed ? 5 : 1.2, dt);
        d.x += Math.sin(d.yaw) * d.speed * dt;
        d.z += Math.cos(d.yaw) * d.speed * dt;
      }
      for (const o of reckless) if (d.bumpedBy(o)) this.onHonk(d.x, d.z);
      for (const o of this.list) if (o !== d) d.part(o);
      contact = d.touch(car, contact);
      d.show(dt, time, Math.hypot(car.x - d.x, car.z - d.z), 260);
    }
    return contact;
  }
}
