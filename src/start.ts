import { timings } from './core/timings';
import { Game } from './game/game';
import { Stage } from './game/stage';
import { SURFACES, surface } from './graphics/textures';
import { progress } from './ui/loading';
import { City } from './world/city';
import { makeLayout } from './world/plan';

/** Builds the world and starts the game. The map has to be chosen before this file is loaded: see `main.ts`. */
export async function start() {
  // First of all, because the graphics card can already learn how to draw houses while the next ones are built.
  const stage = new Stage(document.querySelector('canvas')!);
  timings.done('Waking the graphics card');
  for (const [i, kind] of SURFACES.entries()) {
    await progress(
      0.1 + (0.4 * i) / SURFACES.length,
      i < SURFACES.length / 2 ? 'Laying bricks, one by one…' : 'Rolling out the grass…',
    );
    surface(kind);
    timings.done('Painting bricks and grass');
  }
  const city = new City(makeLayout());
  timings.done('Plan of the city');
  for (const { done, what } of city.build()) {
    timings.done(what);
    stage.learn(city.group);
    timings.done('Handing out shaders');
    await progress(0.5 + done * 0.35, done < 0.5 ? 'Building houses…' : 'Baking the pizza on the roof…');
  }
  await progress(0.88, 'Teaching people to jump out of the way…');
  const game = new Game(stage, document.querySelector('#ui')!, city);
  timings.done('Cars, people and menus');
  await progress(0.95, 'Polishing the cars…');
  if (import.meta.env.DEV) (await import('./dev')).openTestBench(game);
  await game.start();
}
