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
  window.run(9, window.pilot);
});
await clean();
await shot('docs/images/taxi.jpg');

await page.evaluate(() => { const g = window.game; g.endJob(''); Object.assign(g.save, { car: 'bean', view: 'inside' }); g.host.changeCar(); g.car.place(-40, 72 + 3.4, Math.PI / 2); g.startJob('pizza'); window.run(3, () => ({ gas: 0.8 })); window.run(0.35, () => ({ gas: 0.5, steer: 0.3 })); });
await clean();
await shot('docs/images/inside.jpg');

await page.evaluate(() => {
  const g = window.game;
  g.endJob(''); Object.assign(g.save, { car: 'rocket', view: 'behind' }); g.host.changeCar();
  g.car.place(-219.4, -200, 0);
  let t = 0; while (!g.police.active && t++ < 60) window.run(0.25, () => ({ gas: 1 }), false);
  window.run(5, () => ({ gas: g.car.speed < 17 ? 0.6 : 0, brake: g.car.speed > 20 ? 0.6 : 0 }), false);
  // Look back at them.
  const p = g.police.cars[0], c = g.car, look = g.look;
  p.place(c.x + 2.2, c.z - 9, c.yaw - 0.12); p.speed = 17;
  g.look = () => { const x = c.x + Math.sin(c.yaw + 0.75) * 6.5, z = c.z + Math.cos(c.yaw + 0.75) * 6.5; g.camera.position.set(x, 2.1, z); g.camera.lookAt((c.x + p.x) / 2, 1, (c.z + p.z) / 2); g.arrow.visible = false; };
  window.run(0.05); g.look = look;
});
await clean();
await shot('docs/images/police.jpg');
await page.evaluate(() => window.game.police.stop());

await page.evaluate(() => { const g = window.game; g.save.money = 450; g.save.cars = ['bean', 'pickup', 'icecream']; g.openGarage(); window.run(0.1); });
await shot('docs/images/garage.jpg');
// The portfolio site uses webp.
for (const [name, from] of [['cover', 'public/cover.jpg'], ['pizza', 'docs/images/pizza.jpg'], ['jump', 'docs/images/jump.jpg'], ['taxi', 'docs/images/taxi.jpg'], ['garage', 'docs/images/garage.jpg'], ['inside', 'docs/images/inside.jpg'], ['police', 'docs/images/police.jpg']]) {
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
