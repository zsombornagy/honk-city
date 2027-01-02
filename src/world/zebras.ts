import { makeRng } from '../core/math';
import { BLOCK_HALF, BLOCKS, type Crossing, KERB, PITCH, ROAD_HALF, roadAt } from './plan';
import { type Step, streetTop, type Timed } from './walks';

/** The line on which people walk, from the middle of a block. It leads straight over the zebras. */
const LINE = BLOCK_HALF - 1.7;
/** Seconds at the kerb, to look to both sides. In that time cars that are near brake, or are past. */
export const LOOKS = 3;
/** So far behind somebody a car may drive on, in metres. */
const PAST = 2.6;
const NOBODY: readonly OnFoot[] = [];
/** Somebody on a zebra does not stroll. */
const OVER = 1.7;

/** One side of a crossing: the street on that side has a zebra there. `to` is the next crossing along that street. */
export interface Zebra {
  at: Crossing;
  to: Crossing;
}
const keyOf = ({ at, to }: Zebra) => `${at}|${to}`;
/** Somebody at a zebra: metres from the middle of the street, to the east or to the south, and the way they go. */
export interface OnFoot {
  looks: boolean;
  off: number;
  way: 1 | -1;
}

/** A part of a round: some metres in some seconds. */
interface Leg {
  metres: number;
  seconds: number;
  zebra?: Zebra;
}

/**
 * Around two blocks that lie side by side, and over the street between them twice. Where somebody is follows from the time alone. So everybody who plays
 * together sees the same person on the same zebra, and nothing has to be sent.
 */
export class Round implements Timed {
  readonly length: number;
  /** Seconds for once around. */
  readonly lasts: number;
  private readonly legs: Leg[];
  private readonly wide: number;
  private readonly deep: number;
  private readonly x: number;
  private readonly z: number;

  /** `bx`, `bz` are the numbers of the first block. The second one is east of it, or south. */
  constructor(
    bx: number,
    bz: number,
    private readonly east: boolean,
    pace: number,
    private readonly late: number,
  ) {
    const middle = (b: number) => roadAt(b) + PITCH / 2;
    this.x = middle(bx) + (east ? PITCH / 2 : 0);
    this.z = middle(bz) + (east ? 0 : PITCH / 2);
    this.wide = LINE + (east ? PITCH / 2 : 0);
    this.deep = LINE + (east ? 0 : PITCH / 2);
    const long = Math.max(this.wide, this.deep) * 2,
      short = LINE * 2,
      kerb = long / 2 - ROAD_HALF,
      // The street between the two blocks, and its two ends beside them
      ends: [Crossing, Crossing] = east
        ? [
            [bx + 1, bz],
            [bx + 1, bz + 1],
          ]
        : [
            [bx, bz + 1],
            [bx + 1, bz + 1],
          ],
      side = (zebra: Zebra): Leg[] => [
        { metres: kerb, seconds: kerb / pace },
        { metres: 0, seconds: LOOKS, zebra },
        { metres: ROAD_HALF * 2, seconds: (ROAD_HALF * 2) / OVER, zebra },
        { metres: kerb, seconds: kerb / pace },
      ],
      across: Leg = { metres: short, seconds: short / pace },
      first = { at: ends[0], to: ends[1] },
      second = { at: ends[1], to: ends[0] };
    this.legs = [...side(first), across, ...side(second), across];
    this.length = this.legs.reduce((sum, l) => sum + l.metres, 0);
    this.lasts = this.legs.reduce((sum, l) => sum + l.seconds, 0);
  }

  /** The part of the round that somebody is in at this moment, and how long already. */
  private now(time: number) {
    let t = (((time + this.late) % this.lasts) + this.lasts) % this.lasts,
      s = 0;
    for (const leg of this.legs) {
      if (t < leg.seconds) return { leg, t, s };
      t -= leg.seconds;
      s += leg.metres;
    }
    return { leg: this.legs[0], t: 0, s: 0 };
  }
  /** Metres since the beginning of the round. */
  metres(time: number): number {
    const { leg, t, s } = this.now(time);
    return s + (leg.metres * t) / leg.seconds;
  }
  looks(time: number) {
    return !!this.zebra(time)?.looks;
  }
  /** The zebra on which somebody is, or at which they stand and look. */
  zebra(time: number): (OnFoot & { zebra: Zebra }) | undefined {
    const { leg, t, s } = this.now(time);
    if (!leg.zebra) return undefined;
    const way = s < this.length / 2 ? 1 : -1;
    return { zebra: leg.zebra, looks: !leg.metres, off: way * ((leg.metres * t) / leg.seconds - ROAD_HALF), way };
  }
  at(s: number): Step {
    const { east, wide, deep } = this,
      // `u` along the two long sides, which lead over the street, and `v` along the short ones
      long = east ? wide : deep,
      short = LINE,
      d = ((s % this.length) + this.length) % this.length,
      back = d >= this.length / 2,
      half = back ? d - this.length / 2 : d,
      way = back ? -1 : 1,
      onLong = half < long * 2,
      u = way * (onLong ? half - long : long),
      v = way * (onLong ? -short : half - long * 2 - short),
      [du, dv] = onLong ? [way, 0] : [0, way],
      y = onLong ? streetTop(u) : KERB;
    return {
      x: this.x + (east ? u : v),
      z: this.z + (east ? v : u),
      y,
      yaw: east ? Math.atan2(du, dv) : Math.atan2(dv, du),
    };
  }
}

/** Who crosses where. People and traffic look at the same list, and both at the same time. */
export class Zebras {
  /** Seconds that everybody counts together. */
  time = 0;
  readonly rounds: Round[] = [];
  private readonly busy = new Map<string, OnFoot[]>();

  constructor(count: number) {
    const rng = makeRng(53);
    for (let i = 0; i < count; i++) {
      const east = i % 2 === 0,
        a = Math.floor(rng() * (BLOCKS - 1)),
        b = Math.floor(rng() * BLOCKS);
      this.rounds.push(new Round(east ? a : b, east ? b : a, east, 1.2 + rng() * 0.5, rng() * 400));
    }
  }
  update(time: number) {
    this.time = time;
    this.busy.clear();
    for (const r of this.rounds) {
      const now = r.zebra(time);
      if (!now) continue;
      const key = keyOf(now.zebra),
        others = this.busy.get(key);
      if (others) others.push(now);
      else this.busy.set(key, [now]);
    }
  }
  /**
   * Who is on the zebra of the street from `at` to `to`, or about to go, and still has to come past a car in this `lane`: metres from the middle of the street.
   * Behind somebody's back one may drive on.
   */
  on(at: Crossing, to: Crossing, lane: number): readonly OnFoot[] {
    return this.busy.get(keyOf({ at, to }))?.filter((p) => (lane - p.off) * p.way > -PAST) ?? NOBODY;
  }
}
