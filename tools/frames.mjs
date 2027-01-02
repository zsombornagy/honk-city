// What one picture costs in the heaviest moments of the game: npm run frames [-- names]
// Nothing else should run meanwhile. The numbers are milliseconds, so they also show what is hidden behind 60 even
// pictures a second: how much room is left for a slower computer.
import { CAREFUL, newGame, open } from './browser.mjs';
import { MOMENTS } from './frameList.mjs';

/** In the page. `finish` waits until the graphics card is done, so the times of both can be told apart. */
async function measure({ id, frames, before }) {
  const { set, drive } = (await import('/tools/frameList.mjs')).MOMENTS[id],
    { bench } = window,
    gl = document.querySelector('canvas').getContext('webgl2'),
    pixel = new Uint8Array(4),
    finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  bench.play();
  bench.run(0.5, undefined, false);
  set(bench);
  const seen = { world: [], draw: [], card: [], all: [] };
  // The houses near by are built one by one, and new programs come to the graphics card.
  for (let i = 0; i < before; i++) {
    window.each?.();
    bench.run(1 / 60, drive);
  }
  finish();
  for (let i = 0; i < frames; i++) {
    window.each?.();
    const a = performance.now();
    bench.run(1 / 60, drive, false);
    const b = performance.now();
    bench.draw();
    const c = performance.now();
    finish();
    const d = performance.now();
    seen.world.push(b - a);
    seen.draw.push(c - b);
    seen.card.push(d - c);
    seen.all.push(d - a);
    if (i % 30 === 0) await new Promise((done) => setTimeout(done));
  }
  const at = (list, q) => list.toSorted((a, b) => a - b)[Math.floor(list.length * q)];
  return {
    id,
    ...Object.fromEntries(Object.entries(seen).map(([k, list]) => [k, at(list, 0.5)])),
    worst: at(seen.all, 0.98),
    calls: bench.render.calls,
    triangles: bench.render.triangles,
  };
}

const wanted = process.argv.slice(2),
  // The processor needs up to seconds for a picture. Its numbers say nothing about a graphics card, only how much more one thing costs than another.
  many = CAREFUL ? { frames: 12, before: 6 } : { frames: 120, before: 60 },
  names = Object.keys(MOMENTS).filter((n) => !wanted.length || wanted.some((w) => n === w || n.startsWith(`${w}_`)));
const { page, errors, close } = await open({ width: 1920, height: 1080, init: newGame, sharp: 1, paints: true });
console.log(`${'milliseconds at 1920 x 1080'.padEnd(52)}  world   draw   card    all  worst   calls  triangles`);
for (const id of names) {
  // The first page is still untouched.
  if (id !== names[0]) await page.reload();
  await page.waitForFunction(() => window.bench && !document.querySelector('#loading'));
  const { title } = MOMENTS[id],
    r = await page.evaluate(measure, { id, ...many }),
    ms = (n) => n.toFixed(1).padStart(6);
  console.log(
    `${`${id}: ${title}`.padEnd(52)} ${ms(r.world)} ${ms(r.draw)} ${ms(r.card)} ${ms(r.all)} ${ms(r.worst)} ${String(r.calls).padStart(7)} ${r.triangles.toLocaleString('en').padStart(10)}`,
  );
}
if (errors.length) console.error('errors', errors);
await close();
process.exit(errors.length ? 1 : 0);
