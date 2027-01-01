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
  /** Metres from middle to middle at which the two are one behind the other, and no longer side by side. */
  reach: number;
  /** So much air is usual when everybody stays in their lane. On a narrow road that is little, and no near miss. */
  usual?: number;
}
export interface NearMiss {
  coins: number;
  /** The how manyth in a row it is, from 1. */
  row: number;
}

/** So close, in metres of air. In the middle of the lane beside somebody it is 2.3 m, so one has to lean towards them. */
const CLOSE = 1.6;
/** And no more than this part of the air that is usual there. */
const LEANS = 0.75;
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
  private readonly counted = new WeakMap<object, number>();

  /** A crash ends the row, and nobody gets coins for a car that they touch. */
  crash() {
    this.row = this.left = 0;
    for (const c of this.closest.values()) c.gap = -1;
  }
  /** However gently: nobody gets coins for this car. */
  touched(who: object) {
    this.closest.set(who, { gap: -1, closing: 0 });
  }
  /** `speed` is that of the player, and `around` every car that is near. */
  update(dt: number, speed: number, around: readonly Passed[]): NearMiss[] {
    const { closest, counted } = this,
      found: NearMiss[] = [];
    this.time += dt;
    this.left -= dt;
    if (this.left <= 0) this.row = 0;
    for (const { who, gap, ahead, speed: other, closing, reach, usual = Infinity } of around) {
      const known = closest.get(who);
      if (ahead > -reach) {
        // Until it is behind, all of it, the closest moment counts. Somebody who comes from behind and overtakes is no work of the player.
        if (!known && ahead > 0) closest.set(who, { gap, closing });
        else if (known && known.gap >= 0 && gap < known.gap) Object.assign(known, { gap: Math.max(-1, gap), closing });
        if (known && gap < 0) known.gap = -1;
        continue;
      }
      if (!known) continue;
      closest.delete(who);
      const least = gap < 0 ? -1 : known.gap < 0 ? -1 : Math.min(known.gap, gap),
        fast = Math.max(closing, known.closing);
      if (least < 0 || least > Math.min(CLOSE, usual * LEANS) || speed < FAST || fast < FASTER || other < STANDS)
        continue;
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
