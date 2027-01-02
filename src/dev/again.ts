import { Game } from '../game/game';

/**
 * Begins a new game in the city of the old one. The albums take hundreds of pictures, each of them in a new game, and to load everything again takes half a
 * minute on the processor: most of that is learning the shaders, and those stay with the stage.
 */
export function beginAgain(old: Game): Game {
  const { stage, city } = old,
    { scene } = stage,
    before = document.querySelector('#ui')!,
    ui = before.cloneNode(false) as HTMLElement;
  // Trees that have fallen belong to the city. They come back when nobody is near, and now nobody is.
  old.loose.update(1e6, { x: 1e9, z: 1e9 });
  // The city is the first thing that a game puts on the stage. What was there before belongs to the stage itself.
  scene.remove(...scene.children.slice(scene.children.indexOf(city.group)));
  // The old game still hears the browser. It may answer, but on a page that nobody sees.
  before.replaceWith(ui);
  const game = new Game(stage, ui, city);
  game.advance(1 / 60);
  return game;
}
