/** A car that somebody could pass closely. */
export interface Passed {
  /** The car itself, to know it again. */
  who: object;
  /** Metres of air between the two cars. Less than nothing when they touch. */
  gap: number;
  /** Metres that it is ahead, seen in the direction in which the player drives. */
  ahead: number;
  /** How fast it drives, and how fast the two come closer or part, m/s. */
  speed: number;
  closing: number;
}
export interface NearMiss {
  coins: number;
  /** The how manyth in a row it is, from 1. */
  row: number;
}

/** So close, in metres of air. In the middle of the lane beside somebody it is 2.3 m, so one has to lean towards them. */
const CLOSE = 1.6;
/** So fast, in m/s: the player, and compared with the other car. Creeping past somebody in a jam is no art. */
const FAST = 20,
  FASTER = 12;
/** A car that stands is no more than a wall. */
const STANDS = 1.5;
/** Seconds until the same car counts again. */
const AGAIN = 25;
/** Seconds until a row is over, and how much the last ones of a long one count. */
const ROW_SECONDS = 9,
  MOST_TIMES = 4;

/** Whoever passes others very closely and very fast gets coins, more for each one in a row. */
export class NearMisses {
  /** How many there were, one after the other. */
  row = 0;
  private left = 0;
  private time = 0;
  /** The closest moment with each car that is still beside or ahead. */
  private readonly closest = new Map<object, { gap: number; closing: number }>();
  private readonly counted = new Map<object, number>();

  /** A crash ends the row, and nobody gets coins for a car that they touch. */
  crash() {
    this.row = this.left = 0;
    for (const c of this.closest.values()) c.gap = -1;
  }
  /** `speed` is that of the player, and `around` every car that is near. */
  update(dt: number, speed: number, around: readonly Passed[]): NearMiss[] {
    const { closest, counted } = this,
      found: NearMiss[] = [];
    this.time += dt;
    this.left -= dt;
    if (this.left <= 0) this.row = 0;
    for (const { who, gap, ahead, speed: other, closing } of around) {
      const known = closest.get(who);
      if (ahead > 0) {
        // Until it is behind, the closest moment counts.
        if (!known) closest.set(who, { gap, closing });
        else if (known.gap >= 0 && gap < known.gap) Object.assign(known, { gap: Math.max(-1, gap), closing });
        if (gap < 0) closest.get(who)!.gap = -1;
        continue;
      }
      if (!known) continue;
      closest.delete(who);
      const least = gap < 0 ? -1 : known.gap < 0 ? -1 : Math.min(known.gap, gap),
        fast = Math.max(closing, known.closing);
      if (least < 0 || least > CLOSE || speed < FAST || fast < FASTER || other < STANDS) continue;
      if (this.time - (counted.get(who) ?? -Infinity) < AGAIN) continue;
      counted.set(who, this.time);
      this.row++;
      this.left = ROW_SECONDS;
      // One for the courage, up to one for how close, and up to two for how fast
      const one = 1 + (1 - least / CLOSE) + Math.min(2, (fast - FASTER) / 25);
      found.push({ coins: Math.max(1, Math.round(one * Math.min(this.row, MOST_TIMES))), row: this.row });
    }
    const here = new Set(around.map((p) => p.who));
    for (const who of closest.keys()) if (!here.has(who)) closest.delete(who);
    return found;
  }
}
