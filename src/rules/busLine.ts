/** The bus line of Honk City: whoever drives the bus takes people from one stop to another. Only the rules. The people are in `world/people`. */

/** So many people fit in, and so many coins each of them pays at the end. */
export const SEATS = 12;
export const FARE = 4;
/** Seconds between two who get in or out. */
const STEP = 0.55;

export interface BusNews {
  /** One more gets in, or so many get out and have paid. */
  kind: 'in' | 'out';
  people: number;
  coins: number;
}

export class BusLine {
  /** Who is on board: the number of the stop where each of them got in. */
  riders: number[] = [];
  private next = 0;

  /** The bus is somebody else's now, or there is none any more. */
  leave() {
    this.riders = [];
  }
  /** The bus has left while so many were still on the way to its door. They were the last ones. */
  missed(people: number) {
    this.riders.splice(Math.max(0, this.riders.length - people));
  }
  /**
   * `stop` is the one at which the bus stands at the moment, and `waiting` how many people want to get in there: not those who have just got out. First everybody gets out who has come from another stop,
   * all at once, and then the others get in, one after the other.
   */
  update(dt: number, stop: number | undefined, waiting: number): BusNews | undefined {
    this.next = Math.max(0, this.next - dt);
    if (stop === undefined || this.next) return undefined;
    const out = this.riders.filter((from) => from !== stop).length;
    if (out) {
      this.riders = this.riders.filter((from) => from === stop);
      this.next = STEP * 3;
      return { kind: 'out', people: out, coins: out * FARE };
    }
    if (!waiting || this.riders.length >= SEATS) return undefined;
    this.riders.push(stop);
    this.next = STEP;
    return { kind: 'in', people: 1, coins: 0 };
  }
}
