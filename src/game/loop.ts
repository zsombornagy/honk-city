export interface LoopActions {
  /** True while nothing moves and nothing has to be calculated. */
  mayRest(): boolean;
  /** One frame; `seconds` have passed since the last one. */
  frame(seconds: number): void;
  /** One last picture before the rest. */
  drawStill(): void;
  /** Looks at the keys and the wheel while resting. Returns true to be asked again soon. */
  listen(): boolean;
}

/** Calls the game for every frame, and stops completely when there is nothing to do: a paused game costs no power. */
export class GameLoop {
  awake = false;
  /** Tools set this to let time pass themselves. */
  held = false;
  private last = 0;
  private timer = 0;
  constructor(private readonly game: LoopActions) {}

  wake() {
    if (this.awake) return;
    this.awake = true;
    requestAnimationFrame((t) => {
      this.last = t;
      this.frame(t);
    });
  }
  /** For something that changes while the game rests: a menu that opens, a car in another colour. */
  drawStill() {
    if (!this.awake) this.game.drawStill();
  }
  /** Keys wake the game at once; a wheel sends no events, so it is asked ten times a second. */
  listen = () => {
    clearTimeout(this.timer);
    if (this.awake || document.hidden) return;
    const again = this.game.listen();
    if (!this.game.mayRest()) this.wake();
    else if (again) this.timer = window.setTimeout(this.listen, 100);
  };

  private frame(now: number) {
    if (this.held) return;
    if (this.game.mayRest()) {
      this.awake = false;
      this.drawStill();
      this.listen();
      return;
    }
    requestAnimationFrame((t) => this.frame(t));
    const seconds = Math.max(0, (now - this.last) / 1000);
    this.last = now;
    this.game.frame(seconds);
  }
}
