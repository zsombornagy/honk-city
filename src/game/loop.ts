import { FrameMeter } from '../core/frames';
import { Pace } from './pace';

export interface LoopActions {
  /** True while nothing moves and nothing has to be calculated. */
  mayRest(): boolean;
  /** One frame; `seconds` have passed since the last one. */
  frame(seconds: number): void;
  /** Nothing moves from now on. */
  rest(): void;
  /** One last picture before the rest. */
  drawStill(): void;
  /** Looks at the keys and the wheel while resting. Returns true to be asked again soon. */
  listen(): boolean;
  /** Frames come late: makes the picture easier to draw. Returns false when that is no longer possible. */
  simplify(): boolean;
  /** All has been well for a while: makes it more beautiful again. Returns false when there is nothing to add. */
  enrich(): boolean;
}

/** Calls the game for every frame, and stops completely when there is nothing to do: a paused game costs no power. */
export class GameLoop {
  awake = false;
  /** Tools set this to let time pass themselves. */
  held = false;
  readonly meter = new FrameMeter();
  private readonly pace: Pace;
  private timer = 0;
  constructor(private readonly game: LoopActions) {
    this.pace = new Pace(
      () => game.simplify(),
      () => game.enrich(),
    );
  }

  wake() {
    if (this.awake) return;
    this.awake = true;
    requestAnimationFrame((t) => {
      this.pace.start(t);
      this.frame(t);
    });
  }
  /** Somebody has chosen another picture. */
  judgeAgain() {
    this.pace.judgeAgain();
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
      this.game.rest();
      this.drawStill();
      this.listen();
      return;
    }
    requestAnimationFrame((t) => this.frame(t));
    const seconds = this.pace.next(now);
    // Not this moment of the screen, or the very first one after a rest, when no time has passed yet.
    if (!seconds) return;
    this.meter.add(this.pace.length);
    this.game.frame(seconds);
  }
}
