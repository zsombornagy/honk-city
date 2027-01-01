/**
 * Finds everything that docs/surprises.md tells about, in the real game: cats, the train, walls to drive through, and
 * the mail at night. Spoilers!
 */
import { open } from './browser.mjs';

const out = process.argv[2];
const { page, errors, close } = await open({ paints: !!out || undefined });
const shot = (name) => out && page.screenshot({ path: `${out}/${name}.png` });
let failed = false;
const check = (what, good, seen) => {
  console.log(good ? 'good   ' : 'WRONG  ', what, good ? '' : JSON.stringify(seen));
  failed ||= !good;
};

await page.evaluate(async () => {
  window.plan = await import('/src/world/plan/index.ts');
  bench.play();
  bench.save.dayMode = 'day';
  bench.setHour(13);
  bench.run(0.3);
  /** Stands at a place, seen from the middle of a hiding place: metres to the east and to the south. */
  window.at = (what, east, south, yaw = 0) => {
    const { x, z } = plan.HIDEOUTS[what];
    bench.car.place(x + east, z + south, yaw, plan.land.drawn(x + east, z + south) + 0.3);
    bench.run(0.3, undefined, false);
  };
  /** Rolls straight on at one speed for some seconds. */
  window.roll = (yaw, speed, seconds) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      Object.assign(bench.car, { vx: Math.sin(yaw) * speed, vz: Math.cos(yaw) * speed });
      bench.tick();
    }
  };
  window.found = (id) => bench.save.surprises.includes(id);
  window.menu = async () => {
    bench.pause();
    const names = [...document.querySelectorAll('button')].map((b) => b.textContent);
    bench.play();
    return names.some((n) => n.includes('Surprises'));
  };
});
const honk = async () => {
  await page.keyboard.press('h');
  await page.evaluate(() => bench.run(0.2, undefined, false));
};

check('the menu says nothing before the first one is found', !(await page.evaluate(() => menu())));

const cat = await page.evaluate(() => {
  const [c] = bench.hideouts.cats.cats;
  bench.car.place(c.x + 6, c.z + 6, 0, c.y + 0.3);
  bench.run(0.3, undefined, false);
  return { found: bench.save.surprises.length, money: bench.save.money };
});
await honk();
const after = await page.evaluate(() => ({
  state: bench.hideouts.cats.cats[0].state,
  found: found('cat'),
  money: bench.save.money,
}));
await shot('cat');
check('a cat leaps at a honk, and counts as found', after.state !== 'rest' && after.found, { cat, after });
check('finding something pays a little', after.money > cat.money, { cat, after });
check('now the menu has a page for it', await page.evaluate(() => menu()));

const big = await page.evaluate(() => {
  at('bigCat', 9, 9);
  bench.run(1, undefined, false);
  return { found: found('bigCat'), purr: bench.hideouts.purr };
});
check('the big cat purrs beside a car that stands still', big.found && big.purr > 0.4, big);

const train = await page.evaluate(() => {
  at('train', 0, 0);
  const { train } = bench.hideouts,
    seen = { found: found('train'), least: 9, most: 0 };
  for (let i = 0; i < 40; i++) {
    bench.run(1, undefined, false);
    seen.least = Math.min(seen.least, train.state.speed);
    seen.most = Math.max(seen.most, train.state.speed);
  }
  return seen;
});
check('the train goes round and stops at its station', train.found && train.least < 0.1 && train.most > 5, train);
const blocked = await page.evaluate(() => {
  const { train } = bench.hideouts;
  // On the rails, some metres in front of the engine
  while (train.state.speed < 5) bench.run(0.5, undefined, false);
  const { x, z, yaw } = train.state;
  bench.car.place(x + Math.sin(yaw) * 14, z + Math.cos(yaw) * 14, yaw + 1.57, train.state.y + 0.3);
  let nearest = 99;
  for (let i = 0; i < 80; i++) {
    bench.run(0.1, () => ({ handbrake: true }), false);
    nearest = Math.min(nearest, Math.hypot(train.state.x - bench.car.x, train.state.z - bench.car.z));
  }
  return { speed: train.state.speed, nearest, damage: bench.damage };
});
await shot('train');
check('it brakes for a car on the rails', blocked.speed < 0.3 && blocked.nearest > 2, blocked);
const nose = await page.evaluate(() => {
  const { train } = bench.hideouts;
  bench.changeCar('bus');
  // In the middle of the oval, away from the rails, until the train is on its way
  at('train', 0, 0);
  for (let i = 0; i < 60 && train.state.speed < 5; i++) bench.run(0.5, undefined, false);
  const { x, z, y, yaw } = train.state,
    side = yaw + Math.PI / 2;
  // It is far from this place now, and comes back on its next round. The middle of the bus is beside the rails, its nose above.
  bench.run(6, undefined, false);
  bench.car.place(x - Math.sin(side) * 3.4, z - Math.cos(side) * 3.4, side, y + 0.3);
  let nearest = 99;
  for (let i = 0; i < 500; i++) {
    bench.run(0.1, () => ({ handbrake: true }), false);
    nearest = Math.min(nearest, Math.hypot(train.state.x - x, train.state.z - z));
  }
  const log = { speed: train.state.speed, nearest, damage: bench.damage };
  bench.changeCar('bean');
  return log;
});
check('it brakes for the nose of a bus', nose.speed < 0.3 && nose.nearest > 2 && !nose.damage, nose);
const rammed = await page.evaluate(() => {
  const { train } = bench.hideouts,
    { x, z, yaw } = train.state,
    side = yaw + Math.PI / 2;
  bench.car.place(x - Math.sin(side) * 9, z - Math.cos(side) * 9, side, train.state.y + 0.3);
  let through = false;
  for (let i = 0; i < 90; i++) {
    if (i < 40) Object.assign(bench.car, { vx: Math.sin(side) * 12, vz: Math.cos(side) * 12 });
    bench.tick();
    through ||= Math.hypot(train.state.x - bench.car.x, train.state.z - bench.car.z) < 0.8;
  }
  bench.fix();
  return { through };
});
check('nobody drives through the train', !rammed.through, rammed);

const walls = await page.evaluate(() => {
  at('bricks', 0, -26);
  const { bricks } = bench.hideouts,
    before = bricks.fallen;
  roll(0, 15, 2.6);
  bench.run(3, undefined, false);
  const fallen = bricks.fallen,
    { deepest, hanging } = bricks;
  bench.draw();
  return { before, fallen, deepest, hanging, found: found('bricks'), damage: bench.damage };
});
await shot('bricks');
check(
  'walls of bricks fall down and do no harm',
  walls.found &&
    walls.before === 0 &&
    walls.fallen > 8 &&
    walls.deepest < 0.05 &&
    !walls.hanging &&
    walls.damage < 0.05,
  walls,
);
const cubes = await page.evaluate(() => {
  at('cubes', 0, -20);
  const rebuilt = bench.hideouts.bricks.fallen;
  roll(0, 15, 2);
  bench.run(3, undefined, false);
  bench.draw();
  return { rebuilt, found: found('cubes'), gem: found('gem'), hanging: bench.hideouts.cubes.blocks.hanging };
});
await shot('cubes');
check('the walls are built up when nobody is there', cubes.rebuilt === 0, cubes);
check('there is something in the hill', cubes.found && cubes.gem && !cubes.hanging, cubes);

const yard = await page.evaluate(() => {
  const { x, z, yaw } = plan.HIDEOUTS.yard,
    [s, c] = [Math.sin(yaw), Math.cos(yaw)],
    // `aside` is to the right of the middle, `front` before the wall
    start = (aside, front) => {
      bench.car.place(x + aside * c + front * s, z - aside * s + front * c, yaw + Math.PI, plan.land.drawn(x, z) + 0.3);
      bench.run(0.3, undefined, false);
    },
    inside = () => plan.inYard(bench.car.x, bench.car.z);
  start(6, 15);
  roll(yaw + Math.PI, 9, 1.5);
  const solid = !inside();
  bench.fix();
  start(0, 16);
  roll(yaw + Math.PI, 9, 1.6);
  bench.run(1, () => ({ handbrake: true }), false);
  bench.draw();
  return { solid, inside: inside(), wall: found('wall'), broom: found('broom'), works: bench.hideouts.yard.working };
});
await shot('yard');
check('one part of the wall is none, the rest is', yard.solid && yard.inside && yard.wall && yard.broom, yard);
await honk();
const caught = await page.evaluate(() => bench.hideouts.yard.working);
check('the broom pretends to be ordinary at a honk', yard.works && !caught, { yard, caught });

const mail = await page.evaluate(() => {
  const way = bench.island.onWay('Lake Road', 0.3),
    { owl } = bench.hideouts,
    seen = { day: false, came: 0, letters: 0 };
  const cruise = (seconds) => {
    // Back to the start again and again, so that no bend is in the way
    for (let t = 0; t < seconds && !bench.save.letters; t += 1 / 60) {
      if (Math.hypot(bench.car.x - way.x, bench.car.z - way.z) > 60 && !owl.busy) bench.stand(way, 10);
      const slow = owl.mail,
        to = slow ? Math.atan2(slow.x - bench.car.x, slow.z - bench.car.z) : way.yaw;
      Object.assign(bench.car, { vx: Math.sin(to) * 10, vz: Math.cos(to) * 10 });
      bench.tick();
      if (owl.busy && !seen.came) seen.came = t + 1 / 60;
    }
  };
  bench.stand(way, 10);
  cruise(30);
  seen.day = owl.busy;
  bench.save.dayMode = 'night';
  bench.setHour(23);
  // In the city it is too bright and too loud for it.
  seen.city = 0;
  for (let i = 0; i < 35 * 60; i++) {
    if (i % 600 === 0) bench.place(-219.4, -200, 0, 12);
    bench.car.vz = 12;
    bench.tick();
    if (owl.busy) seen.city++;
  }
  bench.stand(way, 10);
  cruise(50);
  bench.draw();
  return { ...seen, letters: bench.save.letters, found: found('owl') };
});
await shot('mail');
check(
  'mail comes only at night and outside of the city, where it has waited, and can be fetched',
  !mail.day && !mail.city && mail.came > 0 && mail.came < 3 && mail.letters === 1 && mail.found,
  mail,
);

const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('honk-city')).surprises.length);
check('all of it is saved', kept === 9, kept);
await page.evaluate(() => bench.pause());
await page.getByRole('button', { name: /Surprises/ }).click();
await shot('page');
check('the page shows them all', (await page.locator('.task').count()) === 10, await page.locator('.task').count());
check('no errors in the browser', errors.length === 0, errors.slice(0, 3));
await close();
process.exit(failed ? 1 : 0);
