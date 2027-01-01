// Pictures from the driver's seat of every car: node tools/inside.mjs <folder>
import { open } from './browser.mjs';

const out = process.argv[2];
const { page, errors, close } = await open({ width: 1280, height: 720, sharp: 1, paints: true });
await page.evaluate(() => {
  const bench = window.bench;
  bench.play();
  bench.save.view = 'inside';
  bench.save.stats.pizzas = 1;
  bench.startJob('pizza');
});
const only = process.argv.slice(3);
const cars = only.length ? only : await page.evaluate(() => window.bench.carIds);
for (const id of cars) {
  await page.evaluate((id) => {
    const bench = window.bench;
    bench.changeCar(id);
    bench.car.place(-40, 72 + 3.4, Math.PI / 2);
    window.bench.run(2.2, () => ({ gas: 0.9, steer: id === 'bean' ? 0 : 0 }));
    window.bench.run(0.35, () => ({ gas: 0.5, steer: 0.35 }));
    window.bench.draw();
    window.bench.clearToasts();
  }, id);
  await page.screenshot({ path: `${out}/in-${id}.png` });
}
console.log('errors', errors, await page.evaluate(() => window.bench.render.calls));
await close();
