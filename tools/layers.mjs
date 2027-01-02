// Takes one picture of the game apart, for docs/rendering.md: npm run layers
//   npm run layers              all pictures, into docs/images/layers, and then what each step costs
//   npm run layers -- costs     only the costs
//   npm run layers -- sun wire  only these pictures
import { mkdir } from 'node:fs/promises';
import { newGame, open } from './browser.mjs';
import { NIGHT, STEPS } from './layerList.mjs';

const FOLDER = 'docs/images/layers',
  wanted = process.argv.slice(2),
  costs = !wanted.length || wanted.includes('costs'),
  steps = Object.keys(STEPS).filter((id) => !wanted.length || wanted.includes(id));
const { page, errors, close } = await open({ width: 960, height: 540, sharp: 1, paints: true, init: newGame });
await page.evaluate(async () => {
  window.layers = await import('/tools/layerList.mjs');
  window.layers.setScene(window.bench);
});
await mkdir(FOLDER, { recursive: true });
// The costs first: nothing has been switched on or off yet.
if (costs) print(await page.evaluate(() => window.layers.measure()));
for (const id of steps.toSorted((a, b) => NIGHT.includes(a) - NIGHT.includes(b))) {
  await page.evaluate((id) => window.layers.show(window.bench, id), id);
  await page.screenshot({ path: `${FOLDER}/${id}.jpg`, type: 'jpeg', quality: 86 });
  console.log(`${id}: ${STEPS[id].title}`);
}
if (errors.length) console.error('errors', errors);
await close();
process.exit(errors.length ? 1 : 0);

function print({ steps, parts, all }) {
  const share = (ms) => (ms < all.ms / 100 ? 'below 1%' : `${Math.round((ms / all.ms) * 100)}%`).padStart(9),
    rest = all.ms - Object.values(steps).reduce((a, b) => a + Math.max(0, b), 0);
  console.log(
    `\nOne picture: ${Math.round(all.ms)} ms, ${all.calls} draw calls, ${all.triangles.toLocaleString('en')} triangles`,
  );
  for (const [name, ms] of Object.entries({ 'The scene itself': rest, ...steps })) console.log(`${share(ms)}  ${name}`);
  console.log('\nSo much less when this part is left out, with its shadows');
  for (const { name, calls, triangles, ms } of parts)
    console.log(
      `${share(ms)}  ${name.padEnd(28)} ${String(calls).padStart(5)} ${triangles.toLocaleString('en').padStart(10)}`,
    );
}
