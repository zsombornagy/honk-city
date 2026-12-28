import { clamp, pick, type Rng } from '../core/math';
import { pathLength, route, type Building, type Layout, type Point, type Spot } from '../world/layout';

export type JobKind = 'pizza' | 'taxi';
export interface Stop { spot: Spot; building: Building; do: 'deliver' | 'pickup' | 'dropoff' }
export interface Result { pay: number; tip: number; stars: number; say: string; perfect: boolean; stop: Stop; done: boolean }

const PIZZA_GOOD = ['Mmm, still hot!', 'You are my hero!', 'Extra cheese! Yes!', 'I will name my cat after you.', 'Fastest pizza ever!'];
const PIZZA_COLD = ['Cold pizza is... also pizza.', 'I got hungry and ate a sock.', 'Did you walk?'];
const PIZZA_BENT = ['Why is it a triangle?', 'My pizza is upside down!', 'Is this pizza or soup?'];
export const TAXI_CHAT = ['I forgot my trousers. Do not look.', 'Are we there yet?', 'My other car is a banana.', 'Can you honk? I love honking.', 'I am late for my nap!', 'I once ate 40 pancakes.', 'Is that seagull following us?', 'Nice car! Does it swim?'];
const TAXI_GOOD = ['Smooth! Like butter!', 'Best taxi in Honk City!', 'Here, buy yourself a hat!'];
const TAXI_BAD = ['My hat is in my shoe now.', 'Is the wobbling over?', 'I think I will walk next time.'];

/** One round of work: a list of stops, a clock for each and something that should not be shaken. */
export class Job {
  readonly stops: Stop[] = [];
  index = 0;
  time = 0;
  limit = 1;
  /** 1 is untouched, 0 is pizza soup or a very dizzy passenger. */
  care = 1;
  earned = 0;

  constructor(readonly kind: JobKind, layout: Layout, private from: Point, rounds: number, private rng: Rng = Math.random) {
    const far = (b: Building, p: Point, min: number, max: number) => {
      const d = pathLength(route(p, b.stop));
      return d > min && d < max;
    };
    let at = from;
    const add = (what: Stop['do'], min: number, max: number) => {
      const free = layout.buildings.filter((b) => b.kind !== 'pizzeria' && b.kind !== 'garage' && !this.stops.some((s) => s.building === b));
      const b = pick(free.filter((f) => far(f, at, min, max)), rng) ?? pick(free, rng);
      this.stops.push({ spot: b.stop, building: b, do: what });
      at = b.stop;
    };
    if (kind === 'pizza') {
      const n = Math.min(5, 2 + Math.floor(rounds / 2));
      for (let i = 0; i < n; i++) add('deliver', 60, 170 + rounds * 45);
    } else {
      add('pickup', 50, 220);
      add('dropoff', 220, 700);
    }
    this.clock();
  }

  get stop() { return this.stops[this.index]; }
  get left() { return Math.max(0, this.limit - this.time); }
  get done() { return this.index >= this.stops.length; }

  private clock() {
    this.time = 0;
    if (this.stop) this.limit = Math.round(pathLength(route(this.from, this.stop.spot)) / 8 + 16);
  }
  update(dt: number) { this.time += dt; }
  /** A bump: small ones are forgiven. */
  bump(speed: number) {
    if (speed > 3) this.care = clamp(this.care - (speed - 2) * 0.03, 0, 1);
  }

  arrive(): Result {
    const stop = this.stop, inTime = this.left > 0, care = this.care;
    const quick = this.left / this.limit;
    let pay = 0, tip = 0, say: string;
    if (stop.do === 'pickup') {
      say = pick(['Taxi! Over here!', 'Finally! Hello!', 'To the moon! Or close to it.'], this.rng);
    } else {
      const distance = pathLength(route(this.from, stop.spot));
      pay = this.kind === 'pizza' ? 8 : Math.round(6 + distance / 22);
      tip = Math.round((inTime ? 3 + quick * 8 : 0) + (care > 0.95 ? 5 : care * 3));
      const lists = this.kind === 'pizza' ? [PIZZA_GOOD, PIZZA_COLD, PIZZA_BENT] : [TAXI_GOOD, TAXI_BAD, TAXI_BAD];
      say = pick(care < 0.5 ? lists[2] : inTime ? lists[0] : lists[1], this.rng);
    }
    const stars = 1 + Number(inTime) + Number(care > 0.6) + Number(care > 0.95) + Number(quick > 0.3);
    this.earned += pay + tip;
    this.index++;
    this.from = stop.spot;
    this.care = 1;
    this.clock();
    return { pay, tip, stars, say, perfect: care > 0.95 && inTime, stop, done: this.done };
  }
}
