import type { Game } from '../game/game';
import { beginAgain } from './again';
import { autopilot, hunter, racer } from './autopilot';
import { TestBench } from './testBench';

/** The test bench with everything that it can do: also robots that drive, and a new game. */
export class Bench extends TestBench {
  readonly autopilot = autopilot;
  readonly hunter = hunter;
  readonly racer = racer;
  /** A new game without loading everything again. Nothing of the old one is left, also not what it has saved. */
  again() {
    localStorage.clear();
    // Tools ask the bench for the time, and a game that begins has none.
    Reflect.deleteProperty(window, 'bench');
    openTestBench(beginAgain(this.game));
  }
}

/** Makes the running game available to the tools as `window.bench`. */
export function openTestBench(game: Game) {
  const bench = new Bench(game);
  // Tools set this before the page loads, so that no time passes before they take over.
  if ('holdTime' in window) bench.freeze();
  Object.assign(window, { bench });
}
