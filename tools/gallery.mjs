// Close-up pictures of the cars and buildings, to judge them: node tools/gallery.mjs <folder> [cars|city]
import { open } from './browser.mjs';

const [out, what = 'cars', ...only] = process.argv.slice(2);
const { page, errors, close } = await open({ width: 1400, height: 800, sharp: 1, paints: true });
await page.evaluate(() => {
  const bench = window.bench;
  bench.play();
  window.bench.run(0.5);
  bench.hideUi();
});
const shoot = async (name, cam, at, fov = 40) => {
  await page.evaluate(([c, a, f]) => window.bench.lookFrom(c, a, f), [cam, at, fov]);
  await page.screenshot({ path: `${out}/${name}.png` });
};
if (what === 'cars') {
  const cars = only.length ? only : await page.evaluate(() => window.bench.carIds);
  for (const id of cars) {
    await page.evaluate((id) => {
      const bench = window.bench;
      bench.changeCar(id);
      bench.car.place(24, 216, Math.PI / 2);
      window.bench.run(0.05);
    }, id);
    // As far away as the car is big
    const { up, far } = await page.evaluate(() => {
      const { length, hoseHeight } = window.bench.spec;
      return { up: hoseHeight * 0.48, far: Math.max(length / 4.1, hoseHeight / 1.9) };
    });
    await shoot(`car-${id}-front`, [24 + 4.4 * far, up + 1 * far, 216 + 4.4 * far], [24, up, 216]);
    await shoot(`car-${id}-back`, [24 - 5 * far, up + 1.3 * far, 216 + 3.4 * far], [24, up, 216]);
  }
} else {
  const l = await page.evaluate(() => {
    const at = (k) => {
      const b = window.bench.layout.blocks.find((b) => b.kind === k);
      return [b.x, b.z];
    };
    return {
      r: at('houses'),
      s: at('shops'),
      t: at('towers'),
      P: at('pizzeria'),
      G: at('garage'),
      H: at('hospital'),
      S: at('school'),
      F: at('fountainSquare'),
    };
  });
  for (const [k, [x, z]] of Object.entries(l))
    await shoot(
      `city-${k === k.toUpperCase() ? k + 'x' : k}`,
      k === 'H' ? [x + 34, 9, z - 48] : k === 'S' ? [x - 52, 9, z + 26] : [x + 26, k === 't' ? 12 : 6, z + 48],
      [x, k === 't' ? 14 : 4, z],
      55,
    );
  const near = await page.evaluate(() => {
    const l = window.bench.layout,
      f = (k, n) => {
        const b = l.buildings.filter((b) => b.kind === k && b.facing === 0)[n];
        return [b.x, b.z + b.d / 2];
      };
    return {
      shopA: f('shop', 0),
      shopB: f('shop', 4),
      shopC: f('shop', 8),
      houseA: f('house', 0),
      houseB: f('house', 5),
      houseC: f('house', 9),
      towerA: f('tower', 1),
      pizza: f('pizzeria', 0),
    };
  });
  for (const [k, [x, z]] of Object.entries(near))
    await shoot(`near-${k}`, [x - 7, 2.6, z + (k === 'towerA' ? 16 : 13)], [x, k === 'towerA' ? 7 : 3.6, z], 58);
  await shoot('city-street', [0, 3, 110], [0, 7, 40], 60);
  await shoot('city-above', [150, 75, 150], [0, 0, 0], 50);
}
console.log(
  'errors',
  errors,
  await page.evaluate(() => {
    return window.bench.render;
  }),
);
await close();
