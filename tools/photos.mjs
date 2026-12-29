// Takes the photos for docs/photos.md and writes that page: npm run photos [-- names that they start with]
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { open, runParts } from './browser.mjs';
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

/**
 * Runs in the page. Returns the new photo, or nothing when it looks like the one from `before`: graphics cards round a
 * little differently each time, and git should only show photos with a real change.
 */
async function takePhoto({ id, hour, before }) {
  const { bench, scene } = window,
    { look } = scene.photos[id],
    W = 640,
    H = 360;
  bench.setHour(hour);
  if (look) {
    const { from, at, fov } = look(bench);
    bench.lookFrom(from, at, fov);
  } else {
    // The mirror only gets a new picture every other time.
    bench.draw();
    bench.draw();
  }
  const paper = () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
    return { canvas, pen: canvas.getContext('2d', { willReadFrequently: true }) };
  };
  // Drawn big and made smaller: that is sharper than drawing it small.
  const { canvas, pen } = paper();
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(document.querySelector('canvas'), 0, 0, W, H);
  const address = canvas.toDataURL('image/webp', 0.78);

  /** The average colours of a photo in squares of `size` pixels. */
  const squares = (data, size) => {
    const wide = W / size,
      sums = new Float32Array(wide * (H / size) * 3);
    for (let i = 0; i < W * H; i++) {
      const at = (Math.floor(Math.floor(i / W) / size) * wide + Math.floor((i % W) / size)) * 3;
      for (let k = 0; k < 3; k++) sums[at + k] += data[i * 4 + k] / size ** 2;
    }
    return sums;
  };
  const read = async (url) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const { pen } = paper();
    pen.drawImage(image, 0, 0);
    return pen.getImageData(0, 0, W, H).data;
  };
  if (before) {
    const [old, now] = [await read(`data:image/webp;base64,${before}`), await read(address)];
    // Small squares find a detail that changed, big ones a little more or less light. Noise reaches 10 and 1.3.
    const differs = ([size, most]) => {
      const a = squares(old, size),
        b = squares(now, size);
      return a.some((v, i) => Math.abs(v - b[i]) > most);
    };
    if (
      ![
        [8, 13],
        [40, 2.2],
      ].some(differs)
    )
      return;
  }
  return address.split(',')[1];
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
  init: () => {
    // Every scene starts like a new game.
    localStorage.clear();
    // The same chance every time: a number that depends only on the time in the game.
    Math.random = () => {
      const v = Math.sin(Math.round((window.bench?.time ?? 0) * 60 + 7) * 12.9898) * 43758.5453;
      return v - Math.floor(v);
    };
  },
});
for (const [n, { scene, group, i }] of scenes.entries()) {
  if (n) {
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
      window.scene.set?.(bench);
      bench.hideUi();
      // The album is public, and these are nicer to find than to read about.
      bench.hideouts.group.visible = false;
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
