/** Something that is done again and again, but not more often than every so many seconds. */
export class Rhythm {
  private last = -Infinity;
  constructor(private readonly seconds: number) {}
  /** Is it time again? Then the waiting begins anew. */
  due(now: number): boolean {
    if (now - this.last < this.seconds) return false;
    this.last = now;
    return true;
  }
  /** Time at once. */
  reset() {
    this.last = -Infinity;
  }
}
