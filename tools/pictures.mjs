// Takes the pictures for the README, the link preview and the portfolio: npm run pictures
import { readFile, writeFile } from 'node:fs/promises';
import { open } from './browser.mjs';

const { page, errors, close } = await open({ width: 1600, height: 900, sharp: 1, paints: true });
// Only `shot` paints. Without a graphics card one picture takes seconds, so nothing is painted on the way there: that is the `false` of every `run`.
const shot = async (path, still = false) => {
  await page.waitForTimeout(120);
  if (!still) await page.evaluate(() => window.bench.draw());
  await page.screenshot({ path, type: 'jpeg', quality: 88 });
};
// A number that just jumps for joy, or a menu that is still coming, looks like a mistake in a picture.
await page.addStyleTag({ content: '* { animation: none !important; transition: none !important; }' });
const hour = (h) => page.evaluate((h) => window.bench.setHour(h), h);
const clean = () => page.evaluate(() => window.bench.clearToasts());

// A little before the evening: warm light and long shadows.
await hour(17.2);
await page.evaluate(() => window.bench.run(4, undefined, false));
// Others see it as the preview of a link: buttons cannot be pressed there, a version number is soon wrong, and nobody asks how long loading took.
const buttons = await page.addStyleTag({
  content: '.title .stack, .title .credit, .timings { display: none !important; }',
});
await shot('public/cover.jpg');
await buttons.evaluate((style) => style.remove());

await page.evaluate(() => {
  const bench = window.bench;
  bench.save.money = 85;
  bench.save.stars = [1, 2, 3];
  bench.play();
  bench.startJob('pizza');
  window.bench.run(7, window.bench.autopilot, false);
});
await clean();
await shot('docs/images/pizza.jpg');

const far = await page.evaluate(() => {
  const bench = window.bench;
  bench.changeCar('monster');
  bench.endJob();
  bench.save.stats.pizzas = 1;
  bench.car.place(244, -100, 0);
  let t = 0;
  while (!(bench.car.airborne && bench.car.airTime > 0.45) && t++ < 1200) bench.run(1 / 60, () => ({ gas: 1 }), false);
  return { y: bench.car.y, v: bench.car.speed };
});
await clean();
await shot('docs/images/jump.jpg');
await page.evaluate(() => window.bench.run(3, () => ({ gas: 0 }), false));
console.log('jump', far, await page.evaluate(() => window.bench.save.stats.bestJump));

await page.evaluate(() => {
  const bench = window.bench;
  bench.changeCar('icecream');
  bench.car.place(bench.layout.taxiStand.x - 30, bench.layout.taxiStand.z, Math.PI / 2);
  bench.save.stats.taxi = 1;
  bench.startJob('taxi');
  window.bench.run(9, window.bench.autopilot, false);
});
await clean();
await shot('docs/images/taxi.jpg');

await page.evaluate(() => {
  const bench = window.bench;
  bench.endJob();
  bench.save.view = 'inside';
  bench.changeCar('bean');
  bench.car.place(-40, 72 + 3.4, Math.PI / 2);
  bench.startJob('pizza');
  window.bench.run(3, () => ({ gas: 0.8 }), false);
  window.bench.run(0.35, () => ({ gas: 0.5, steer: 0.3 }), false);
});
await clean();
await shot('docs/images/inside.jpg');

await page.evaluate(() => {
  const bench = window.bench;
  bench.endJob();
  bench.save.view = 'behind';
  bench.changeCar('rocket');
  bench.car.place(-219.4, -200, 0);
  bench.callPolice();
  bench.run(4, () => ({ gas: 0.3 }), false);
  window.bench.run(5, () => ({ gas: bench.car.speed < 17 ? 0.6 : 0, brake: bench.car.speed > 20 ? 0.6 : 0 }), false);
  // Look back at them.
  const p = bench.police.cars[0],
    c = bench.car;
  p.place(c.x + 2.2, c.z - 9, c.yaw - 0.12);
  p.speed = 17;
  bench.run(0.05, undefined, false);
  bench.lookFrom(
    [c.x + Math.sin(c.yaw + 0.75) * 6.5, 2.1, c.z + Math.cos(c.yaw + 0.75) * 6.5],
    [(c.x + p.x) / 2, 1, (c.z + p.z) / 2],
    60,
  );
});
await clean();
await shot('docs/images/police.jpg', true);
await page.evaluate(() => {
  const { bench } = window;
  bench.police.stop();
  bench.changeCar('bean');
  bench.place(150, 219.4, Math.PI / 2);
  bench.run(2.5, () => ({ gas: 0.8 }), false);
  bench.setHour(20.4);
  bench.run(0.05, undefined, false);
});
await clean();
await shot('docs/images/night.jpg');

/** Driving on a road of the big island. */
const onIsland = async (name, road, part, h, car, seconds = 1.2, speed = 14) => {
  await page.evaluate(
    ([road, part, h, car, seconds, speed]) => {
      const { bench } = window;
      bench.changeCar(car);
      bench.setHour(h);
      bench.stand(bench.island.onWay(road, part), speed);
      bench.run(seconds, () => ({ gas: 0.4 }), false);
    },
    [road, part, h, car, seconds, speed],
  );
  // The houses near by are built one by one.
  for (let i = 0; i < 40; i++) await page.evaluate(() => window.bench.run(0.005, undefined, false));
  await clean();
  await shot(`docs/images/${name}.jpg`);
};
await onIsland('mountain', 'Yodel Climb', 0.73, 17.2, 'bean', 0.4);
await onIsland('oldtown', 'Clock Lane', 0.12, 19.4, 'bean', 0.6, 5);
await hour(17.2);

await page.evaluate(() => {
  const bench = window.bench;
  bench.save.money = 450;
  bench.save.cars = ['bean', 'wagon', 'pickup'];
  bench.openGarage();
  window.bench.run(0.1, undefined, false);
});
await page.waitForFunction(() => [...document.querySelectorAll('.card img')].every((i) => i.src));
await shot('docs/images/garage.jpg');
// The portfolio site uses webp.
for (const [name, from] of [
  ['cover', 'public/cover.jpg'],
  ['pizza', 'docs/images/pizza.jpg'],
  ['jump', 'docs/images/jump.jpg'],
  ['taxi', 'docs/images/taxi.jpg'],
  ['garage', 'docs/images/garage.jpg'],
  ['inside', 'docs/images/inside.jpg'],
  ['police', 'docs/images/police.jpg'],
  ['night', 'docs/images/night.jpg'],
  ['mountain', 'docs/images/mountain.jpg'],
  ['oldtown', 'docs/images/oldtown.jpg'],
]) {
  const jpeg = (await readFile(from)).toString('base64');
  const webp = await page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/jpeg;base64,${data}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    c.getContext('2d').drawImage(img, 0, 0);
    return c.toDataURL('image/webp', 0.86).split(',')[1];
  }, jpeg);
  await writeFile(`docs/portfolio/${name}.webp`, Buffer.from(webp, 'base64'));
}
console.log('errors', errors);
await close();
