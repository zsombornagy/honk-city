// Pictures of the special things in town, to judge them: node tools/scenes.mjs <folder>
import { open } from './browser.mjs';

const out = process.argv[2];
const { page, errors, close } = await open({ width: 1200, height: 700 });
await page.evaluate(() => {
  const bench = window.bench;
  bench.play();
  bench.save.stats.pizzas = 1;
  window.from = (c, a, fov) => {
    bench.hideUi();
    bench.clearToasts();
    bench.lookFrom(c, a, fov);
  };
});
const shot = async (name, f) => {
  await page.evaluate(f);
  await page.screenshot({ path: `${out}/sc-${name}.png` });
};
await shot('police', () => {
  const bench = window.bench;
  bench.car.place(-219.4, -200, 0);
  let t = 0;
  while (!bench.police.active && t++ < 60) window.bench.run(0.25, () => ({ gas: 1 }), false);
  window.bench.run(5, () => ({ gas: 0.1 }), false);
  const p = bench.police.cars[0];
  window.from([p.x + Math.sin(p.yaw + 0.7) * 7, 2.6, p.z + Math.cos(p.yaw + 0.7) * 7], [p.x, 1, p.z]);
  bench.police.stop();
});
await shot('thief', () => {
  const bench = window.bench;
  bench.car.place(100, -147, 1.57);
  bench.startJob('thief');
  window.bench.run(3, undefined, false);
  const p = bench.thief;
  window.from([p.x + Math.sin(p.yaw + 2.4) * 6, 2.8, p.z + Math.cos(p.yaw + 2.4) * 6], [p.x, 1.1, p.z]);
  bench.endJob();
});
await shot('fire', () => {
  const bench = window.bench;
  bench.startJob('fire');
  const s = bench.job.stop.spot;
  bench.car.place(
    s.x,
    s.z,
    Math.abs(bench.job.stop.building.z - s.z) > Math.abs(bench.job.stop.building.x - s.x) ? Math.PI / 2 : 0,
  );
  window.bench.run(1.6, () => ({ handbrake: true }), false);
  const b = bench.job.stop.building;
  window.from([s.x + (s.x - b.x) * 0.5 + 9, 6, s.z + (s.z - b.z) * 0.5 + 9], [(s.x + b.x) / 2, 3, (s.z + b.z) / 2], 62);
  bench.endJob();
});
await shot('fire-station', () => {
  const b = window.bench.layout.fireStation;
  window.from([b.x + 14, 7, b.z - 38], [b.x, 5, b.z], 55);
});
await shot('police-station', () => {
  const b = window.bench.layout.policeStation;
  window.from([b.x + 14, 7, b.z + 38], [b.x, 5, b.z], 55);
});
await shot('pins', () => {
  const a = window.bench.layout.bowlingAlleys[0];
  window.from([a.x - 5, 3, a.z - 11], [a.x, 1, a.z], 50);
});
await shot('taxi', () => {
  const bench = window.bench,
    s = bench.layout.taxiStand;
  bench.car.place(s.x - 14, s.z, Math.PI / 2);
  window.bench.run(0.5, undefined, false);
  window.from([s.x - 12, 3.4, s.z + 5], [s.x, 1.6, s.z - 3], 55);
});
await shot('dents', () => {
  const bench = window.bench,
    c = bench.car,
    b = bench.layout.pizzeria;
  for (const x of [-4, 3]) {
    c.place(b.x + x, b.z + b.d / 2 + 14, Math.PI + 0.2);
    c.vz = -15;
    window.bench.run(1.1, undefined, false);
  }
  c.place(24, 219, Math.PI / 2);
  window.bench.run(0.1);
  window.from([28.2, 2, 223], [24, 0.7, 219], 45);
});
console.log('errors', errors);
await close();
