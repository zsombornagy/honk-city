import type { PlaceMap } from './format';

let chosen: PlaceMap | undefined;
let asked = false;

/**
 * Which map is played. The land, the roads and the houses are planned once, when their files are loaded, so this has to be
 * called before any of them: `src/main.ts` does, and loads the rest of the game after it. Another map means loading the
 * page again.
 */
export function choosePlace(map: PlaceMap | undefined) {
  if (asked) throw new Error('The world is planned already: too late for another map.');
  chosen = map;
}
/** The real place that is played, or undefined in Honk City. */
export function chosenPlace(): PlaceMap | undefined {
  asked = true;
  return chosen;
}
