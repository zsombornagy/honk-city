// Takes the pictures for docs/screens.md and writes that page: npm run screens [-- names that they start with]
// All pictures come from one loaded game that begins again for each. `FRESH=1` loads it every time: then nothing can be left from the one before.
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { newGame, open, runParts } from './browser.mjs';
import { ALL_SCREENS, SIZES, screenAlbum } from './screenList.mjs';

const ALBUM = 'docs/screens',
  FOLDER = process.env.SCREENS ?? ALBUM,
  /** A phone is turned once for each screen, which is much faster than to load everything again. The screens are dealt out. */
  WORKERS = ['computer', 'phone upright'].flatMap((sizes) => [0, 1].map((n) => `${sizes}:${n}`));
const all = ALL_SCREENS.flatMap(({ id }) => Object.keys(SIZES).map((size) => `${id}_${size}`));
const [first, ...rest] = process.argv.slice(2);

if (!process.env.GAME_URL) {
  const wanted = first ? [first, ...rest] : [];
  const names = all.filter((name) => !wanted.length || wanted.some((w) => name.startsWith(w)));
  if (!names.length) {
    console.error(`No screen starts with ${wanted.join(' or ')}`);
    process.exit(1);
  }
  await mkdir(FOLDER, { recursive: true });
  const start = Date.now();
  const good = await runParts(process.argv[1], WORKERS, { args: (worker) => [worker, ...names] });
  // Another folder may hold files of somebody else, so only the album itself is tidied.
  if (FOLDER === ALBUM) {
    for (const f of await readdir(ALBUM))
      if (f.endsWith('.webp') && !all.includes(f.slice(0, -5))) await rm(`${ALBUM}/${f}`);
    await writeFile('docs/screens.md', screenAlbum());
  }
  console.log(
    `${names.length} pictures taken, the changed ones are listed above, in ${Math.round((Date.now() - start) / 1000)} s`,
  );
  process.exit(good ? 0 : 1);
}

const [sizes, worker] = first.split(':'),
  wanted = (id) => sizes.split(' ').filter((size) => rest.includes(`${id}_${size}`)),
  { page: options } = SIZES[sizes.split(' ')[0]],
  sharp = options.sharp ?? 1,
  mine = ALL_SCREENS.filter(({ id }) => wanted(id).length).filter((_, i) => i % 2 === Number(worker)),
  changed = [],
  wrong = [];
if (!mine.length) process.exit(0);

const { page, errors, close } = await open({ ...options, sharp, paints: true, init: newGame });
const settle = () => {
  window.pads = [];
  navigator.getGamepads = () => window.pads;
  // A menu that is still coming, or a number that jumps for joy, would be different in every picture.
  const still = new CSSStyleSheet();
  // The times of loading are different every time, too.
  still.replaceSync(`*, *::before, *::after { animation: none !important; transition: none !important; }
    .timings td:last-child { color: transparent; }`);
  document.adoptedStyleSheets = [still];
};
// On the page that is there already, and on every one after it
await page.evaluate(settle);
await page.addInitScript(settle);
/** Saves what is seen now, on a screen of this size. */
async function take(id, size, empty) {
  const { width, height } = SIZES[size].page,
    name = `${id}_${size}`,
    file = `${FOLDER}/${name}.webp`;
  await page.setViewportSize({ width, height });
  if (!empty)
    await page.evaluate(async (end) => {
      const { further } = await import('/tools/screenList.mjs');
      // The game hears of the new size with the next picture of the browser.
      await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
      if (end) further();
      window.bench.draw();
    }, id.endsWith('_end'));
  const shot = (await page.screenshot()).toString('base64'),
    before = await readFile(file, 'base64').catch(() => undefined);
  const picture = await page.evaluate(
    async ([shot, W, H, before]) => {
      const { develop, picture } = await import('/tools/develop.mjs');
      return develop(await picture(`data:image/png;base64,${shot}`), W, H, before, 0.8);
    },
    [shot, width * sharp, height * sharp, before],
  );
  if (!picture) return;
  await writeFile(file, Buffer.from(picture, 'base64'));
  changed.push(name);
}

const url = page.url(),
  loaded = () => page.waitForFunction(() => window.bench && !document.querySelector('#loading'));
/** The game is there, and the next screen can begin in it. After a mistake, or after the loading screen, it is loaded again. */
let ready = true;
for (const { id, loading } of mine) {
  try {
    await page.setViewportSize(SIZES[wanted(id)[0]].page);
    const here = ready;
    ready = false;
    if (loading) {
      // The first script runs, and the game itself never comes, or gets lost on the way.
      await page.route('**/src/start.ts', (route) => loading.lost && route.abort());
      await page.goto(url, { waitUntil: 'commit' });
      await page.waitForFunction((lost) => {
        const bar = document.querySelector('#loading');
        return lost ? bar?.getAttribute('role') === 'alert' : bar?.getAttribute('aria-valuenow') === '5';
      }, loading.lost);
      await page.evaluate(() => document.fonts.ready.then(() => {}));
    } else {
      if (here && !process.env.FRESH)
        await page.evaluate(() => {
          window.pads = [];
          window.bench.again();
        });
      else {
        await page.goto(url);
        await loaded();
      }
      await page.evaluate(async (id) => {
        const { ALL_SCREENS } = await import('/tools/screenList.mjs'),
          { bench } = window;
        if (!id.startsWith('start_')) {
          bench.play();
          bench.run(0.3);
        }
        await ALL_SCREENS.find((s) => s.id === id).set(bench);
      }, id);
    }
    for (const size of wanted(id)) await take(id, size, !!loading);
    ready = !loading;
  } catch (e) {
    wrong.push(`${id} (${sizes}): ${String(e.message).split('\n')[0]}`);
  }
  if (loading) {
    await page.unroute('**/src/start.ts');
    // The browser itself complains about the script that did not come, and so does the game.
    errors.length = 0;
  }
}
if (changed.length) console.log(changed.join('\n'));
for (const text of [...wrong, ...errors]) console.error('WRONG', text);
await close();
process.exit(wrong.length + errors.length ? 1 : 0);
