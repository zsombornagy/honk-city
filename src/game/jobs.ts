import { clamp, pick, type Rng } from '../core/math';
import { LANE, PITCH, pathLength, roadAt, route, type Building, type Layout, type Point, type Spot } from '../world/layout';

export type JobKind = 'pizza' | 'taxi' | 'bus' | 'ambulance' | 'fire' | 'ducks' | 'thief' | 'race';
export type Task = 'deliver' | 'pickup' | 'dropoff' | 'hose' | 'through' | 'bump';
export interface Stop { spot: Spot; building?: Building; do: Task }
export interface Result { pay: number; tip: number; stars: number; say: string; perfect: boolean; stop: Stop; done: boolean }

export interface JobInfo { icon: string; name: string; about: string; color: number; /** What must not be shaken. */ care?: string }
export const JOBS: Record<JobKind, JobInfo> = {
  pizza: { icon: '🍕', name: 'Pizza delivery', about: 'Bring hot pizza to hungry people.', color: 0xffa726, care: '🍕' },
  taxi: { icon: '🚕', name: 'Taxi', about: 'Somebody is waiting at the taxi sign. Take them where they want to go.', color: 0xffd23e, care: '😀' },
  bus: { icon: '🎒', name: 'School bus', about: 'Fetch the children and bring them to school.', color: 0xff9f1c, care: '😀' },
  ambulance: { icon: '🚑', name: 'Ambulance', about: 'Fetch people with very silly problems.', color: 0xff6b6b, care: '🤕' },
  fire: { icon: '🚒', name: 'Fire brigade', about: 'Three houses are on fire! Your car has a hose.', color: 0xff4d2e },
  ducks: { icon: '🦆', name: 'Duck rescue', about: 'The ducks ran away. Drive through them to pick them up.', color: 0xffe066 },
  thief: { icon: '🚓', name: 'Catch the thief', about: 'Somebody stole all the socks! Bump the car three times.', color: 0x3d7bff },
  race: { icon: '🏁', name: 'Race', about: 'Through all the gates, as fast as you can. No police!', color: 0xffffff },
};

/** Crossings to pass, as road numbers. Medal times come from an average speed in m/s: gold, silver, bronze. */
export interface Race { id: string; name: string; start: [number, number]; gates: [number, number][]; lap: boolean; speeds: [number, number, number] }
export const RACES: Race[] = [
  { id: 'block', name: 'Fountain Dash', start: [1, 0], gates: [[1, 2], [3, 2], [3, 0], [1, 0]], lap: true, speeds: [14, 11, 8] },
  { id: 'zigzag', name: 'Zigzag Zoom', start: [5, 4], gates: [[5, 5], [4, 5], [4, 4], [3, 4], [3, 3], [2, 3], [2, 2], [1, 2], [1, 1], [0, 1], [0, 0]], lap: false, speeds: [11, 9, 7] },
  { id: 'tour', name: 'Grand Tour', start: [6, 2], gates: [[6, 4], [6, 6], [3, 6], [0, 6], [0, 3], [0, 0], [3, 0], [6, 0]], lap: true, speeds: [19, 15, 11] },
];
export const raceStart = (r: Race): Spot => ({ x: roadAt(r.start[0]) - LANE, z: roadAt(r.start[1]) + PITCH / 2, label: r.name });
export const MEDALS = ['', '🥉', '🥈', '🥇'];

const GOOD = {
  pizza: ['Mmm, still hot!', 'You are my hero!', 'Extra cheese! Yes!', 'I will name my cat after you.', 'Fastest pizza ever!'],
  taxi: ['Smooth! Like butter!', 'Best taxi in Honk City!', 'Here, buy yourself a hat!'],
  bus: ['Again! Again!', 'Best school bus ever!', 'We are early? Oh no!'],
  ambulance: ['The doctor says: plop! Fixed.', 'I feel better already!', 'You drive like an angel.'],
};
const LATE = {
  pizza: ['Cold pizza is... also pizza.', 'I got hungry and ate a sock.', 'Did you walk?'],
  taxi: ['Did we go around the world?', 'I grew a beard on the way.'],
  bus: ['We missed maths! Thank you!', 'The bell rang without us.'],
  ambulance: ['It got better on the way here.', 'I read the whole newspaper.'],
};
const SHAKEN = {
  pizza: ['Why is it a triangle?', 'My pizza is upside down!', 'Is this pizza or soup?'],
  taxi: ['My hat is in my shoe now.', 'Is the spinning over?', 'I think I will walk next time.'],
  bus: ['My sandwich is in my hair!', 'That was a rollercoaster!'],
  ambulance: ['Now my other foot is stuck too!', 'I see little birds.'],
};
type Rides = keyof typeof GOOD;
const HELLO = {
  bus: ['Good morning, bus!', 'I forgot my homework!', 'Can I sit in front?', 'My sandwich is a dinosaur!'],
  ambulance: ['My head is stuck in a bucket!', 'I sneezed my socks off!', 'I swallowed a whistle! Tweeet!', 'I glued my hand to a cheese!', 'My hiccups are backwards!'],
};
export const CHAT: Record<Rides, string[]> = {
  pizza: [],
  taxi: ['I forgot my trousers. Do not look.', 'Are we there yet?', 'My other car is a banana.', 'Can you honk? I love honking.', 'I am late for my nap!', 'I once ate 40 pancakes.', 'Is that seagull following us?', 'Nice car! Does it swim?'],
  bus: ['Are we there yet?', 'She started it!', 'Can we go to the beach?', 'I can see my house!', 'La la la la la!'],
  ambulance: ['Is it far? Asking for my foot.', 'Tweeet! Sorry.', 'Do hospitals have pudding?', 'Turn on the siren! Please!'],
};

/** Nobody wants to drive just around the corner: the shortest and longest way to the next stop, in metres. */
const FAR: Record<Exclude<JobKind, 'race' | 'thief'>, [number, number]> = {
  pizza: [230, 430], taxi: [420, 900], bus: [190, 480], ambulance: [320, 750], fire: [260, 620], ducks: [150, 320],
};

/** One round of work: a list of stops, a clock, and perhaps something that should not be shaken. */
export class Job {
  readonly stops: Stop[] = [];
  index = 0;
  time = 0;
  limit = 1;
  /** 1 is untouched, 0 is pizza soup or a very dizzy passenger. */
  care = 1;
  earned = 0;
  /** People in the car. */
  riders = 0;
  /** Set at the end of a race: 3 gold, 2 silver, 1 bronze, 0 none. */
  medal = 0;
  readonly info: JobInfo;

  constructor(readonly kind: JobKind, layout: Layout, private from: Point, rounds = 0, private rng: Rng = Math.random, readonly race?: Race) {
    this.info = JOBS[kind];
    let at = from;
    const add = (what: Task, min: number, max: number) => {
      const free = layout.buildings.filter((b) => (b.kind === 'house' || b.kind === 'shop' || b.kind === 'tower') && !this.stops.some((s) => s.building === b))
        .map((b) => ({ b, way: pathLength(route(at, b.stop)), direct: Math.hypot(b.stop.x - at.x, b.stop.z - at.z) }));
      const good = free.filter((f) => f.way >= min && f.way <= max && f.direct > min * 0.6);
      const { b } = good.length ? pick(good, rng) : free.reduce((a, c) => (c.way > a.way ? c : a));
      this.stops.push({ spot: b.stop, building: b, do: what });
      at = b.stop;
    };
    const to = (b: Building) => { this.stops.push({ spot: b.stop, building: b, do: 'dropoff' }); at = b.stop; };
    const [min, max] = kind === 'race' || kind === 'thief' ? [0, 0] : FAR[kind];
    switch (kind) {
      case 'pizza': for (let i = 0, n = Math.min(5, 2 + Math.floor(rounds / 2)); i < n; i++) add('deliver', min, max + Math.min(rounds, 8) * 40); break;
      // Whoever waits at the taxi sign gets in at once. Later two share the taxi.
      case 'taxi': this.riders = rounds >= 3 ? 2 : 1; for (let i = 0; i < this.riders; i++) add('dropoff', min, max); break;
      case 'bus': for (let i = 0; i < 4; i++) add('pickup', min, max); to(layout.school); break;
      case 'ambulance': for (let i = 0; i < 2; i++) { add('pickup', min, max); to(layout.hospital); } break;
      case 'fire': for (let i = 0; i < 3; i++) add('hose', min, max); break;
      case 'ducks': for (let i = 0; i < 6; i++) add('through', min, max); break;
      case 'thief': { const spot = { x: from.x, z: from.z, label: 'the thief' }; for (let i = 0; i < 3; i++) this.stops.push({ spot, do: 'bump' }); break; }
      case 'race':
        for (const [i, j] of race!.gates) this.stops.push({ spot: { x: roadAt(i), z: roadAt(j), label: race!.name }, do: 'through' });
        if (race!.lap) this.stops.push({ spot: raceStart(race!), do: 'through' });
    }
    this.clock();
  }

  get stop() { return this.stops[this.index]; }
  get left() { return Math.max(0, this.limit - this.time); }
  get done() { return this.index >= this.stops.length; }
  /** One clock for the whole job instead of one for each stop. */
  private get whole() { return this.kind === 'ducks' || this.kind === 'thief' || this.kind === 'race'; }
  get length() {
    let at = this.from, sum = 0;
    for (const s of this.stops) { sum += pathLength(route(at, s.spot)); at = s.spot; }
    return sum;
  }
  /** Slowest time in seconds for a medal. */
  medalTime(medal: 1 | 2 | 3) { return Math.round(this.raceLength / this.race!.speeds[3 - medal]) + 3; }
  private raceLength = 0;

  private clock() {
    this.time = 0;
    if (this.kind === 'race') { this.raceLength = this.length; this.limit = this.medalTime(1); }
    else if (this.kind === 'thief') this.limit = 150;
    else if (this.whole) this.limit = Math.round(this.length / 7.5 + 20);
    else if (this.stop) this.limit = Math.round(pathLength(route(this.from, this.stop.spot)) / 8 + 16);
  }
  update(dt: number) { this.time += dt; }
  /** A bump: small ones are forgiven. */
  bump(speed: number) {
    if (speed > 3 && this.info.care && (this.riders || this.kind === 'pizza')) this.care = clamp(this.care - (speed - 2) * 0.03, 0, 1);
  }

  /** What to do now, in a few words. */
  get title(): string {
    const { icon } = this.info, n = this.index + 1, all = this.stops.length;
    switch (this.stop.do) {
      case 'deliver': return `${icon} Pizza ${n} of ${all}`;
      case 'pickup': return this.kind === 'bus' ? `${icon} Fetch child ${n} of ${all - 1}` : `${icon} Fetch the patient`;
      case 'dropoff': return this.kind === 'taxi' ? `${icon} Take your passenger` : this.kind === 'bus' ? '🏫 Now to school!' : '🏥 Quick, to the hospital!';
      case 'hose': return `${icon} Put out fire ${n} of ${all}`;
      case 'bump': return `${icon} Bump the thief: ${this.index} of ${all}`;
      case 'through': return this.kind === 'race' ? `${icon} Gate ${n} of ${all}` : `${icon} Duck ${n} of ${all}`;
    }
  }

  arrive(): Result {
    const stop = this.stop, inTime = this.left > 0, care = this.care, quick = this.left / this.limit;
    const way = pathLength(route(this.from, stop.spot)), careful = this.info.care ? care > 0.95 : true;
    let pay = 0, tip = 0, say = '';
    const ride = () => {
      const k = this.kind as Rides;
      return pick(care < 0.5 ? SHAKEN[k] : inTime ? GOOD[k] : LATE[k], this.rng);
    };
    const bonus = () => Math.round((inTime ? 3 + quick * 9 : 0) + (careful ? 5 : care * 3));
    this.index++;
    switch (stop.do) {
      case 'pickup': this.riders++; say = pick(HELLO[this.kind as keyof typeof HELLO], this.rng); break;
      case 'deliver': pay = Math.round(6 + way / 40); tip = bonus(); say = ride(); break;
      case 'dropoff': pay = this.kind === 'bus' ? 36 : Math.round(8 + way / 28); tip = bonus(); say = ride(); this.riders = this.kind === 'taxi' ? this.riders - 1 : 0; break;
      case 'hose': pay = 14; tip = Math.round(inTime ? 3 + quick * 9 : 0); say = pick(['Hooray! My house is wet!', 'You saved my toast!', 'Thank you, fire hero!', 'I only wanted to bake a cake.'], this.rng); break;
      case 'bump': if (this.done) { pay = 40; tip = Math.round(quick * 25); say = 'OK, OK! Here are the socks!'; } else say = pick(['Hey! Mind my car!', 'My socks! I mean... your socks!', 'You will never catch me!'], this.rng); break;
      case 'through':
        if (this.kind === 'ducks') { pay = 5; tip = this.done && inTime ? 15 : 0; }
        else if (this.done) {
          this.medal = ([3, 2, 1] as const).find((m) => this.time <= this.medalTime(m)) ?? 0;
          pay = [8, 20, 35, 60][this.medal];
        }
    }
    const stars = this.kind === 'race' ? 2 + this.medal : 1 + Number(inTime) + Number(care > 0.6) + Number(careful) + Number(quick > 0.3);
    this.earned += pay + tip;
    this.from = stop.spot;
    // Whoever is still in the car remembers the bumps; the next pizza is a fresh one.
    if (stop.do !== 'pickup') this.care = 1;
    if (!this.whole) this.clock();
    return { pay, tip, stars, say, perfect: careful && inTime, stop, done: this.done };
  }
}
