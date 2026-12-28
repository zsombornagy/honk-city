import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import './ui/style.css';
import { Game } from './game/game';
import { SURFACES, surface } from './graphics/textures';
import { failed, loaded, progress } from './ui/loading';
import { City } from './world/city';
import { makeLayout } from './world/plan';

async function start() {
  await progress(0.05, 'Unpacking the traffic lights…');
  // The signs in the city are painted with this font, so it has to be there first.
  await Promise.all(['500', '600', '700'].map((w) => document.fonts.load(`${w} 20px Fredoka`))).catch(() => {});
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
  await progress(1, 'Honk honk!');
  loaded();
}
start().catch(failed);
