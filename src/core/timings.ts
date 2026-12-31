/** Where the time went while the game was loading. Everything between two calls of `done` belongs to the later name. */
export class Timings {
  private readonly parts = new Map<string, number>();
  private last = 0;
  /** `now` counts from the moment when the page was asked for, in milliseconds. */
  constructor(private readonly now: () => number = () => performance.now()) {}

  /** What was just finished. The same name may come again: then its times are added up. */
  done(name: string) {
    const now = this.now();
    this.parts.set(name, (this.parts.get(name) ?? 0) + now - this.last);
    this.last = now;
  }
  get total() {
    return this.last;
  }
  /** In the order in which they came first. */
  get list(): { name: string; ms: number }[] {
    return [...this.parts].map(([name, ms]) => ({ name, ms }));
  }
}
export const timings = new Timings();
