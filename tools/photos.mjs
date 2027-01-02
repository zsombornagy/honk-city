// Takes the photos for docs/photos.md and writes that page: npm run photos [-- names that they start with]
// `FRESH=1` loads the game again for every scene and does not only begin again, as in tools/screens.mjs.
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { newGame, open, runParts } from './browser.mjs';
import { album, GROUPS, PHOTOS, TIMES } from './photoList.mjs';

const ALBUM = 'docs/photos',
  FOLDER = process.env.PHOTOS ?? ALBUM,
  WORKERS = 4;
const all = PHOTOS.flatMap((p) => Object.keys(TIMES).map((time) => `${p.id}_${time}`));
const [first, ...rest] = process.argv.slice(2);

if (!process.env.GAME_URL) {
  const wanted = first ? [first, ...rest] : [];
  const names = all.filter((name) => !wanted.length || wanted.some((w) => name.startsWith(w)));
  if (!names.length) {
    console.error(`No photo starts with ${wanted.join(' or ')}`);
    process.exit(1);
  }
  await mkdir(FOLDER, { recursive: true });
  const start = Date.now();
  const good = await runParts(
    process.argv[1],
    Array.from({ length: WORKERS }, (_, i) => i),
    { atOnce: WORKERS, args: (i) => [String(i), ...names] },
  );
  // Another folder may hold files of somebody else, so only the album itself is tidied.
  if (FOLDER === ALBUM) {
    for (const f of await readdir(ALBUM))
      if (f.endsWith('.webp') && !all.includes(f.slice(0, -5))) await rm(`${ALBUM}/${f}`);
    await writeFile('docs/photos.md', album());
  }
  console.log(
    `${names.length} photos taken, the changed ones are listed above, in ${Math.round((Date.now() - start) / 1000)} s`,
  );
  process.exit(good ? 0 : 1);
}

/** Runs in the page. Returns the new photo, or nothing when it looks like the one from `before`. */
async function takePhoto({ id, hour, before }) {
  const { develop } = await import('/tools/develop.mjs'),
    { bench, scene } = window,
    { look } = scene.photos[id];
  bench.setHour(hour);
  if (look) {
    const { from, at, fov } = look(bench);
    bench.lookFrom(from, at, fov);
  } else {
    bench.draw();
  }
  return develop(document.querySelector('canvas'), 640, 360, before);
}

// One of the workers: every fourth scene is its job.
const names = new Set(rest),
  changed = [],
  scenes = GROUPS.flatMap((g, group) => g.scenes.map((scene, i) => ({ scene, group, i })))
    .filter(({ scene }) =>
      Object.keys(scene.photos).some((id) => Object.keys(TIMES).some((t) => names.has(`${id}_${t}`))),
    )
    .filter((_, i) => i % WORKERS === Number(first));
if (!scenes.length) process.exit(0);
const { page, errors, close } = await open({
  // Every scene starts like a new game.
  init: newGame,
  sharp: 1,
  paints: true,
});
for (const [n, { scene, group, i }] of scenes.entries()) {
  if (n && !process.env.FRESH) await page.evaluate(() => window.bench.again());
  else if (n) {
    await page.reload();
    await page.waitForFunction(() => window.bench && !document.querySelector('#loading'));
  }
  await page.evaluate(
    async ([group, i]) => {
      const { GROUPS } = await import('/tools/photoList.mjs'),
        { bench } = window;
      window.scene = GROUPS[group].scenes[i];
      bench.play();
      bench.run(0.5, undefined, false);
      await window.scene.set?.(bench);
      bench.hideUi();
    },
    [group, i],
  );
  for (const id of Object.keys(scene.photos))
    for (const [time, { hour }] of Object.entries(TIMES)) {
      if (!names.has(`${id}_${time}`)) continue;
      const file = `${FOLDER}/${id}_${time}.webp`,
        before = await readFile(file, 'base64').catch(() => undefined);
      const photo = await page.evaluate(takePhoto, { id, hour, before });
      if (!photo) continue;
      await writeFile(file, Buffer.from(photo, 'base64'));
      changed.push(`${id}_${time}`);
    }
}
if (changed.length) console.log(changed.join('\n'));
if (errors.length) console.error('errors', errors);
await close();
process.exit(errors.length ? 1 : 0);
