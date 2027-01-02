import type { Game } from '../game/game';
import { beginAgain } from './again';
import { autopilot, hunter, racer } from './autopilot';
import { TestBench } from './testBench';

/** Makes the running game available to the tools as `window.bench`. */
export function openTestBench(game: Game) {
  const bench = Object.assign(new TestBench(game), {
    autopilot,
    hunter,
    racer,
    /** A new game without loading everything again. Nothing of the old one is left, also not what it has saved. */
    again() {
      localStorage.clear();
      // Tools ask the bench for the time, and a game that begins has none.
      Reflect.deleteProperty(window, 'bench');
      openTestBench(beginAgain(game));
    },
  });
  // Tools set this before the page loads, so that no time passes before they take over.
  if ('holdTime' in window) bench.freeze();
  Object.assign(window, { bench });
}
