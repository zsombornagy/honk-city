import { clamp, pick, type Rng } from '../../core/math';
import { type Building, type Layout, type Point, pathLength, route } from '../../world/plan';
import type { JobDefinition, Reward, Stop, Task, Visit } from './types';

/** Seconds that a stop allows for each metre, and to spare. */
const STOP_SPEED = 8,
  STOP_SPARE = 16;
/** Looking for the way takes a while on a map with many roads. Out of more than `MANY` houses only a few are asked. */
const MANY = 300,
  ASKED = 24;

export interface Arrival extends Required<Reward> {
  perfect: boolean;
  stop: Stop;
  done: boolean;
}
export interface JobSetup {
  layout: Layout;
  from: Point;
  level?: number;
  rng?: Rng;
}

/**
 * One round of work: a list of stops, a clock, and perhaps something that should not be shaken. What is
 * special about a job is in its definition; this class only keeps the score. No graphics here.
 */
export class Job {
  readonly stops: Stop[] = [];
  index = 0;
  time = 0;
  limit = 1;
  /** So much longer everything takes in this weather, as a factor from 1 on. The worst of it counts, until the next stop. */
  slower = 1;
  /** 1 is untouched, 0 is pizza soup or a very dizzy passenger. */
  care = 1;
  earned = 0;
  /** People in the car. */
  riders = 0;
  /** Set at the end of a race: 3 gold, 2 silver, 1 bronze, 0 none. */
  medal = 0;
  /** Drift points that are safe, and those of the slide that goes on at this moment. */
  points = 0;
  sliding = 0;
  /** Metres from the start through all stops. */
  readonly length: number;
  private from: Point;
  private readonly rng: Rng;

  constructor(
    readonly definition: JobDefinition,
    { layout, from, level = 0, rng = Math.random }: JobSetup,
  ) {
    // A copy: the car that is handed over here drives on.
    this.from = { x: from.x, z: from.z };
    this.rng = rng;
    this.riders = definition.ridersAtStart?.(level) ?? 0;
    this.plan(layout, level);
    this.length = this.measure();
    this.startClock();
  }

  /** Metres for the clock: in bad weather each of them counts for more. */
  get feelsLike() {
    return this.length * this.slower;
  }
  /** The weather on the road now. When it gets worse, there is more time at once. */
  mind(slower: number) {
    if (slower <= this.slower + 0.01) return;
    this.limit = Math.round((this.limit * slower) / this.slower);
    this.slower = slower;
  }
  get stop() {
    return this.stops[this.index];
  }
  get left() {
    return Math.max(0, this.limit - this.time);
  }
  get done() {
    return this.index >= this.stops.length;
  }
  /** True while something on board minds every bump. */
  get fragile() {
    const { fragile } = this.definition;
    return !!fragile && (fragile.what === 'cargo' || this.riders > 0);
  }

  private plan(layout: Layout, level: number) {
    let at = this.from;
    const add = (task: Task, building: Building) => {
      this.stops.push({ spot: building.stop, building, task });
      at = building.stop;
    };
    this.definition.plan({
      layout,
      level,
      addHouse: (task, min, max) => {
        const direct = (b: Building) => Math.hypot(b.stop.x - at.x, b.stop.z - at.z);
        let homes = layout.homes.filter((b) => !this.stops.some((s) => s.building === b));
        if (homes.length > MANY) {
          // A house further away than that as the crow flies is certainly too far on the road.
          const near = homes.filter((b) => direct(b) > min * 0.6 && direct(b) < max),
            left = near.length ? near : homes;
          homes = Array.from(
            { length: Math.min(ASKED, left.length) },
            () => left.splice(Math.floor(this.rng() * left.length), 1)[0],
          );
        }
        const free = homes.map((b) => ({ b, way: pathLength(route(at, b.stop)), direct: direct(b) }));
        const good = free.filter((f) => f.way >= min && f.way <= max && f.direct > min * 0.6);
        add(task, (good.length ? pick(good, this.rng) : free.reduce((a, c) => (c.way > a.way ? c : a))).b);
      },
      addFar: (task, buildings, min, max) => {
        // Looking for the way takes a while on the big island, so only a few are asked.
        const direct = (b: Building) => Math.hypot(b.stop.x - at.x, b.stop.z - at.z),
          free = buildings.filter((b) => !this.stops.some((s) => s.building === b)),
          near = free.filter((b) => direct(b) > min * 0.6 && direct(b) < max);
        let found = near.length ? near[0] : free.reduce((a, b) => (direct(b) > direct(a) ? b : a));
        for (let i = 0; i < 12 && near.length; i++) {
          found = near.splice(Math.floor(this.rng() * near.length), 1)[0];
          const way = pathLength(route(at, found.stop));
          if (way >= min && way <= max) break;
        }
        add(task, found);
      },
      addBuilding: (building) => add('dropoff', building),
      choose: (list, count) => {
        const left = [...list];
        return Array.from({ length: count }, () => left.splice(Math.floor(this.rng() * left.length), 1)[0]);
      },
      addSpot: (task, spot) => {
        this.stops.push({ spot, task });
        at = spot;
      },
    });
  }
  private measure() {
    let at = this.from,
      sum = 0;
    for (const s of this.stops) {
      sum += pathLength(route(at, s.spot));
      at = s.spot;
    }
    return sum;
  }
  private startClock() {
    this.time = 0;
    if (this.definition.timeLimit) this.limit = this.definition.timeLimit(this);
    else if (this.stop) this.limit = Math.round(pathLength(route(this.from, this.stop.spot)) / STOP_SPEED + STOP_SPARE);
    // For the next stop the weather is asked again.
    if (!this.definition.timeLimit) this.slower = 1;
  }

  update(dt: number) {
    this.time += dt;
  }
  /** Small bumps are forgiven. */
  bump(speed: number) {
    if (speed > 3 && this.fragile) this.care = clamp(this.care - (speed - 2) * 0.03, 0, 1);
  }

  /** Does what there is to do at the current stop, and moves on to the next one. */
  arrive(): Arrival {
    const { definition, stop, care } = this,
      inTime = this.left > 0,
      timeLeft = this.left / this.limit;
    const careful = definition.fragile ? care > 0.95 : true;
    const distance = pathLength(route(this.from, stop.spot)),
      last = this.index === this.stops.length - 1;
    const visit: Visit = {
      job: this,
      stop,
      inTime,
      timeLeft,
      care,
      careful,
      distance,
      last,
      // Whoever comes through rain and ice has earned more.
      tip: () => Math.round(((inTime ? 3 + timeLeft * 9 : 0) + (careful ? 5 : care * 3)) * (1 + (this.slower - 1) * 2)),
      comment: (lines) => pick(care < 0.5 ? lines.shaken : inTime ? lines.good : lines.late, this.rng),
      say: (lines) => pick(lines, this.rng),
    };
    const { pay = 0, tip = 0, say = '', stars } = definition.arrive(visit);
    this.index++;
    this.earned += pay + tip;
    this.from = stop.spot;
    // Whoever is still in the car remembers the bumps; the next pizza is a fresh one.
    if (stop.task !== 'pickup') this.care = 1;
    if (!definition.timeLimit) this.startClock();
    return {
      pay,
      tip,
      say,
      stop,
      done: this.done,
      perfect: careful && inTime,
      stars: stars ?? 1 + Number(inTime) + Number(care > 0.6) + Number(careful) + Number(timeLeft > 0.3),
    };
  }
}
