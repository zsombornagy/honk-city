// Pictures from the driver's seat of every car: node tools/inside.mjs <folder>
import { open } from './browser.mjs';
const out = process.argv[2];
const { page, errors, close } = await open({ width: 1280, height: 720 });
await page.evaluate(() => { const g = window.game; g.play(); g.save.view = 'inside'; g.save.stats.pizzas = 1; g.startJob('pizza'); });
for (const id of ['bean', 'pickup', 'icecream', 'rocket', 'monster']) {
  await page.evaluate((id) => { const g = window.game; g.save.car = id; g.host.changeCar(); g.car.place(-40, 72 + 3.4, Math.PI / 2); window.run(2.2, () => ({ gas: 0.9, steer: id === 'bean' ? 0 : 0 })); window.run(0.35, () => ({ gas: 0.5, steer: 0.35 })); window.draw(); document.querySelectorAll('.toast').forEach((t) => t.remove()); }, id);
  await page.screenshot({ path: `${out}/in-${id}.png` });
}
console.log('errors', errors, await page.evaluate(() => window.game.renderer.info.render.calls));
await close();
