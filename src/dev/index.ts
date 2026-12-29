import type { Game } from '../game/game';
import { autopilot, hunter, racer } from './autopilot';
import { TestBench } from './testBench';

/** Makes the running game available to the tools as `window.bench`. */
export function openTestBench(game: Game) {
  const bench = Object.assign(new TestBench(game), { autopilot, hunter, racer });
  // Tools set this before the page loads, so that no time passes before they take over.
  if ('holdTime' in window) bench.freeze();
  Object.assign(window, { bench });
}
