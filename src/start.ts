import { Game } from './game/game';
import { SURFACES, surface } from './graphics/textures';
import { progress } from './ui/loading';
import { City } from './world/city';
import { makeLayout } from './world/plan';

/** Builds the world and starts the game. The map has to be chosen before this file is loaded: see `main.ts`. */
export async function start() {
  for (const [i, kind] of SURFACES.entries()) {
    await progress(
      0.1 + (0.4 * i) / SURFACES.length,
      i < SURFACES.length / 2 ? 'Laying bricks, one by one…' : 'Rolling out the grass…',
    );
    surface(kind);
  }
  const city = new City(makeLayout());
  for (const done of city.build())
    await progress(0.5 + done * 0.35, done < 0.5 ? 'Building houses…' : 'Baking the pizza on the roof…');
  await progress(0.88, 'Teaching people to jump out of the way…');
  const game = new Game(document.querySelector('canvas')!, document.querySelector('#ui')!, city);
  await progress(0.95, 'Polishing the cars…');
  if (import.meta.env.DEV) (await import('./dev')).openTestBench(game);
  await game.start();
}
