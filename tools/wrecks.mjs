// Pictures of every car after a light crash and when it is broken, from behind, from the side and from inside:
// node tools/wrecks.mjs <folder> [cars...]
import { readdirSync, readFileSync } from 'node:fs';
import { open, runParts } from './browser.mjs';

// Every file of the catalog that describes a car
const CARS = readdirSync(new URL('../src/vehicles/catalog', import.meta.url))
  .filter((f) =>
    readFileSync(new URL(`../src/vehicles/catalog/${f}`, import.meta.url), 'utf8').includes(': CarDefinition = {'),
  )
  .map((f) => f.replace('.ts', ''));
const [out, ...cars] = process.argv.slice(2);
if (cars.length !== 1) {
  const all = cars.length ? cars : CARS;
  process.exit((await runParts(process.argv[1], all, { atOnce: 3, args: (car) => [out, car] })) ? 0 : 1);
}
const { page, errors, close } = await open({ width: 960, height: 540, sharp: 1, paints: true });
await page.evaluate(() => {
  window.bench.play();
  // Only the button to fix the car stays.
  document.head.append(
    Object.assign(document.createElement('style'), {
      textContent: '.job, .purse, .map, .dash, .toasts, .chip:not(.fix) { opacity: 0 }',
    }),
  );
});
for (const id of cars) {
  for (const state of ['dented', 'broken']) {
    const info = await page.evaluate(
      ([id, state]) => {
        const { bench } = window,
          c = bench.car,
          b = bench.layout.buildings.find((b) => b.kind === 'shop' && b.facing === 0);
        bench.save.view = 'behind';
        bench.changeCar(id);
        // Straight into the wall, until it has had enough.
        for (let n = 0; n < 9 && (state === 'dented' ? bench.damage < 0.35 : bench.damage < 1); n++) {
          c.place(b.x, b.z + b.d / 2 + 14, Math.PI + 0.15);
          c.vx = Math.sin(c.yaw) * (state === 'dented' ? 13 : 20);
          c.vz = Math.cos(c.yaw) * (state === 'dented' ? 13 : 20);
          bench.run(n && state === 'dented' ? 0.9 : 1.1, undefined, false);
        }
        bench.run(1.6, () => ({ handbrake: true }));
        bench.clearToasts();
        return JSON.stringify([bench.damage.toFixed(2), bench.wreck]);
      },
      [id, state],
    );
    console.log(id, state, info);
    await page.screenshot({ path: `${out}/${id}-${state}-1behind.png` });
    await page.evaluate(() => {
      const { bench } = window,
        c = bench.car,
        size = c.spec.length / 3.5;
      bench.lookFrom([c.x + 4.5 * size, 1.9 * size, c.z + 1.5 * size], [c.x, 0.8 * size, c.z], 50);
    });
    await page.screenshot({ path: `${out}/${id}-${state}-2side.png` });
    await page.evaluate(() => {
      const { bench } = window;
      bench.save.view = 'inside';
      bench.run(0.1);
      bench.clearToasts();
    });
    await page.screenshot({ path: `${out}/${id}-${state}-3inside.png` });
  }
}
console.log('errors', errors);
await close();
