// Takes the pictures for the README, the link preview and the portfolio: npm run pictures
import { readFile, writeFile } from 'node:fs/promises';
import { open } from './browser.mjs';

const { page, errors, close } = await open({ width: 1600, height: 900 });
const shot = async (path) => {
  await page.waitForTimeout(120);
  await page.evaluate(() => window.draw());
  await page.screenshot({ path, type: 'jpeg', quality: 88 });
};
const clean = () => page.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));

await page.evaluate(() => window.run(4));
await shot('public/cover.jpg');

await page.evaluate(() => { const g = window.game; g.save.money = 85; g.save.stars = [1, 2, 3]; g.play(); g.startJob('pizza'); window.run(7, window.pilot); });
await clean();
await shot('docs/images/pizza.jpg');

const far = await page.evaluate(() => {
  const g = window.game;
  Object.assign(g.save, { car: 'monster' }); g.host.changeCar();
  g.endJob(''); g.save.stats.pizzas = 1;
  g.car.place(244, -100, 0);
  let t = 0;
  while (!(g.car.airborne && g.car.airTime > 0.45) && t++ < 1200) window.run(1 / 60, () => ({ gas: 1 }));
  return { y: g.car.y, v: g.car.speed };
});
await clean();
await shot('docs/images/jump.jpg');
await page.evaluate(() => window.run(3, () => ({ gas: 0 })));
console.log('jump', far, await page.evaluate(() => window.game.save.stats.bestJump));

await page.evaluate(() => {
  const g = window.game;
  Object.assign(g.save, { car: 'icecream' }); g.host.changeCar();
  g.car.place(g.layout.taxiStand.x - 30, g.layout.taxiStand.z, Math.PI / 2);
  g.save.stats.taxi = 1;
  g.startJob('taxi');
  let t = 0;
  while (g.job?.index === 0 && t++ < 900) window.run(0.1, window.pilot);
  window.run(6, window.pilot);
});
await clean();
await shot('docs/images/taxi.jpg');

await page.evaluate(() => { const g = window.game; g.save.money = 450; g.save.cars = ['bean', 'pickup', 'icecream']; g.openGarage(); window.run(0.1); });
await shot('docs/images/garage.jpg');
// The portfolio site uses webp.
for (const [name, from] of [['cover', 'public/cover.jpg'], ['pizza', 'docs/images/pizza.jpg'], ['jump', 'docs/images/jump.jpg'], ['taxi', 'docs/images/taxi.jpg'], ['garage', 'docs/images/garage.jpg']]) {
  const jpeg = (await readFile(from)).toString('base64');
  const webp = await page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/jpeg;base64,${data}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    c.getContext('2d').drawImage(img, 0, 0);
    return c.toDataURL('image/webp', 0.86).split(',')[1];
  }, jpeg);
  await writeFile(`docs/portfolio/${name}.webp`, Buffer.from(webp, 'base64'));
}
console.log('errors', errors);
await close();
