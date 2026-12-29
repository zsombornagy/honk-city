// The things that happen on the way: police, crashes and repairs, bowling, sounds, and the pause that costs nothing.
import assert from 'node:assert/strict';
import { open } from './browser.mjs';

const out = process.argv[2];
const { page, errors, close } = await open();
const shot = (name) => out && page.screenshot({ path: `${out}/${name}.png` });
const say = (...a) => console.log(...a);

// Speeding brings the police; standing still ends it with a fine, driving off ends it with a reward.
const chase = await page.evaluate(() => {
  const bench = window.bench,
    log = {};
  bench.play();
  bench.save.stats.pizzas = 1;
  bench.save.money = 50;
  bench.save.cars.push('rocket');
  bench.changeCar('rocket');
  bench.car.place(-219.4, -200, 0);
  window.bench.run(3, () => ({ gas: 0.35 }));
  log.slow = bench.police.active;
  bench.car.place(-219.4, -200, 0);
  let t = 0;
  while (!bench.police.active && t++ < 40) window.bench.run(0.25, () => ({ gas: 1 }));
  log.started = bench.police.active;
  log.kmh = Math.round(bench.car.speed * 3.6);
  window.bench.run(2.5, () => ({ gas: 0.3 }));
  return log;
});
await shot('police');
Object.assign(
  chase,
  await page.evaluate(() => {
    const bench = window.bench,
      log = {},
      c = bench.car,
      money = bench.save.money;
    let t = 0;
    while (bench.police.active && t++ < 160)
      window.bench.run(0.25, () => ({ brake: c.speed > 0.5 ? 1 : 0, handbrake: true }), false);
    log.caught = bench.save.stats.caught;
    log.fine = money - bench.save.money;
    log.caughtAfter = t / 4;
    return log;
  }),
);
Object.assign(
  chase,
  await page.evaluate(() => {
    const bench = window.bench,
      log = {},
      c = bench.car;
    window.bench.run(9, () => ({ handbrake: true }));
    // Around the outside of the city, flat out and slower only for the corners.
    c.place(-219.4, -200, 0);
    let t = 0,
      far = 0,
      close = 999;
    const lap = () => {
      const way = Math.round(c.yaw / (Math.PI / 2)),
        k = ((way % 4) + 4) % 4,
        lane = 219.4;
      const [ax, az, ahead] = [
        [-lane, c.z + 24, 214 - c.z],
        [c.x + 24, lane, 214 - c.x],
        [lane, c.z - 24, 214 + c.z],
        [c.x - 24, -lane, 214 + c.x],
      ][k];
      let turn = Math.atan2(ax - c.x, az - c.z) - c.yaw;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      const want = ahead < 18 ? 10 : ahead < 110 ? Math.sqrt(100 + (ahead - 18) * 14) : 60;
      if (ahead < 9) turn = 0.9;
      return {
        gas: c.speed < want ? 1 : 0,
        brake: c.speed > want + 2 ? 1 : 0,
        steer: Math.max(-1, Math.min(1, -turn * 2.4)),
      };
    };
    while (bench.save.stats.escapes === 0 && t++ < 500) {
      if (bench.damage >= 1) bench.fix();
      window.bench.run(0.25, lap, false);
      if (bench.police.active) {
        far = Math.max(far, bench.police.nearest);
        close = Math.min(close, bench.police.nearest);
      }
    }
    log.escapes = bench.save.stats.escapes;
    log.after = t / 4;
    log.far = Math.round(far);
    log.close = Math.round(close);
    log.caughtAgain = bench.save.stats.caught - 1;
    log.kmhMax = Math.round(bench.save.stats.topSpeed);
    bench.police.stop();
    return log;
  }),
);
say('police', chase);
assert(!chase.slow && chase.started && chase.caught === 1 && chase.fine === 10 && chase.escapes === 1);

// Into a wall at full speed, again and again; then one button.
const crash = await page.evaluate(() => {
  const bench = window.bench,
    c = bench.car,
    log = { hits: [], before: bench.save.stats.repairs };
  bench.changeCar('bean');
  bench.police.stop();
  const b = bench.layout.buildings.find((b) => b.kind === 'pizzeria');
  let n = 0;
  while (bench.damage < 1 && n++ < 8) {
    c.place(b.x - 5, b.z + b.d / 2 + 14, Math.PI);
    c.vz = -21;
    window.bench.run(1.2, () => ({}));
    log.hits.push(Number(bench.damage.toFixed(2)));
  }
  log.dented = bench.dented;
  log.wreck = bench.wreck;
  log.button = document.querySelector('.fix').textContent;
  window.bench.run(1, () => ({ gas: 1 }));
  log.stands = Math.abs(c.speed) < 1.5;
  return log;
});
await shot('broken');
await page.evaluate(() => {
  const bench = window.bench;
  bench.save.view = 'inside';
  window.bench.run(0.2);
  window.bench.clearToasts();
});
await shot('broken-inside');
await page.keyboard.press('f');
Object.assign(
  crash,
  await page.evaluate(() => {
    const bench = window.bench;
    bench.save.view = 'behind';
    window.bench.run(1.6);
    const r = { damage: bench.damage, whole: !bench.dented, repairs: bench.save.stats.repairs };
    bench.car.place(-219.4, -100, 0);
    window.bench.run(2, () => ({ gas: 1 }));
    r.drives = bench.car.speed > 5;
    return r;
  }),
);
await shot('fixed');
say('crash', crash);
assert.deepEqual(crash.wreck.glass.sort(), ['back', 'front', 'left', 'right']);
assert(crash.wreck.wheel && crash.wreck.gone.length >= 4 && crash.wreck.loose.length >= 3, 'the car falls apart');
assert(
  crash.dented &&
    crash.stands &&
    crash.damage === 0 &&
    crash.whole &&
    crash.repairs === crash.before + 1 &&
    crash.drives,
);

// The other car gets dents as well, and is whole again when nobody is near.
const other = await page.evaluate(() => {
  const bench = window.bench,
    d = bench.traffic[0];
  bench.place(d.x + Math.sin(d.yaw) * 15, d.z + Math.cos(d.yaw) * 15, d.yaw + Math.PI, 20);
  bench.run(0.8, () => ({ gas: 1 }));
  const log = { dented: d.mesh.wreck !== undefined, mine: bench.damage > 0 };
  bench.place(-d.x, -d.z, 0);
  bench.run(0.2, undefined, false);
  log.whole = d.mesh.wreck === undefined;
  bench.fix();
  bench.run(1.6, undefined, false);
  return log;
});
say('traffic', other);
assert(other.dented && other.mine && other.whole);

const pins = await page.evaluate(() => {
  const bench = window.bench,
    rolls = [];
  // The same ten pins, hit in the middle and at the side, slowly and fast.
  for (const car of ['bean', 'pickup', 'monster'])
    for (const v of [12, 20, 30])
      for (const off of [0, 0.6, 1.4, 2.6]) {
        if (bench.save.car !== car) {
          bench.changeCar(car);
        }
        const a = bench.layout.bowlingAlleys[0],
          before = bench.save.stats.pins;
        bench.resetPins();
        bench.car.place(a.x + off, a.z - 12, 0);
        bench.car.vz = v;
        window.bench.run(18 / v, () => ({ gas: 0.5 }), car === 'bean' && v === 20 && off === 0);
        window.bench.run(3.6, () => ({ brake: bench.car.speed > 1 ? 1 : 0 }), false);
        rolls.push([car, v, off, bench.save.stats.pins - before]);
      }
  return { rolls, strikes: bench.save.stats.strikes };
});
say('bowling', JSON.stringify(pins));
const down = pins.rolls.map((r) => r[3]);
assert(
  down.every((n) => n >= 1 && n <= 10) && down.includes(10) && down.filter((n) => n === 10).length < down.length * 0.8,
);

// Sounds need a real click first.
await page.mouse.click(600, 300);
await page.waitForFunction(() => window.bench.sounds.length >= 28, undefined, { timeout: 8000 }).catch(() => {});
const sounds = await page.evaluate(() => window.bench.sounds.length);
say('sounds ready', sounds);
assert.equal(sounds, 28, '27 recordings and the engine');

// What the review of the wrecks found. The sound has to run for some of it.
const details = await page.evaluate(() => {
  const bench = window.bench,
    c = bench.car,
    log = {},
    road = (speed, id) => {
      bench.endJob();
      if (id) bench.changeCar(id);
      bench.police.stop();
      bench.place(-219.4, -200, 0, speed);
    },
    wall = bench.layout.buildings.find((b) => b.kind === 'shop' && b.facing === 0),
    crash = (speed) => {
      bench.place(wall.x, wall.z + wall.d / 2 + 7, Math.PI, speed);
      bench.run(1.2, undefined, false);
    };
  // A car that is mended while it drives can still brake.
  road(0, 'bean');
  crash(13);
  road(25);
  bench.fix();
  bench.run(1, () => ({ brake: 1 }), false);
  log.brakes = c.speed;
  // A light bump at the back leaves the windows of the doors alone; a broken car has no whole one.
  bench.run(2, undefined, false);
  bench.changeCar('icecream');
  crash(10);
  log.lightGlass = bench.wreck.glass;
  for (let i = 0; i < 6 && bench.damage < 1; i++) crash(20);
  log.brokenGlass = bench.wreck.glass;
  // The brake does not drive a broken car backwards.
  bench.run(2, () => ({ brake: 1 }), false);
  log.creeps = Math.abs(c.speed);
  // Only a bumper that reaches the road scratches along it.
  for (const id of ['pickup', 'monster']) {
    road(0, id);
    for (let i = 0; i < 9 && !bench.wreck?.loose.includes('bumperFront'); i++) crash(id === 'monster' ? 16 : 12);
    road(15);
    bench.run(0.5, () => ({ gas: 0.5 }), false);
    log[id] = [bench.wreck.loose.filter((p) => p.startsWith('bumper')).length, bench.scraping];
  }
  // Backwards the engine works as well.
  road(0, 'bean');
  bench.run(1.5, () => ({ brake: 1 }), false);
  log.backwards = [c.speed, bench.engineRev];
  // A piece of another car starts at that car, and is gone when the car is.
  const before = bench.looseThings.length;
  bench.place(100, -147, 1.57);
  bench.startJob('thief');
  bench.run(0.3, undefined, false);
  const t = bench.thief,
    known = bench.looseThings.length;
  bench.place(t.x + Math.sin(t.yaw) * 6, t.z + Math.cos(t.yaw) * 6, t.yaw + Math.PI, 30);
  for (let i = 0; i < 40 && bench.looseThings.length === known; i++) bench.tick();
  const pieces = bench.looseThings.slice(known);
  log.pieces = pieces.length;
  log.farAway = pieces.filter(
    (p) => Math.hypot(p.x - t.x, p.z - t.z) > 8 && Math.hypot(p.x - c.x, p.z - c.z) > 8,
  ).length;
  bench.endJob();
  bench.changeCar('bean');
  bench.tick();
  log.left = bench.looseThings.length - before;
  return log;
});
say('details', JSON.stringify(details));
assert(details.brakes < 14, 'brakes while it is mended');
assert.deepEqual(details.lightGlass.includes('left') || details.lightGlass.includes('right'), false);
assert(['left', 'right', 'front'].every((s) => details.brokenGlass.includes(s)));
assert(details.creeps < 0.5);
assert(details.pickup[0] > 0 && details.pickup[1] > 0.02 && details.monster[0] > 0 && details.monster[1] < 0.01);
assert(details.backwards[0] < -2 && details.backwards[1] > 0.3);
assert(details.pieces > 0 && details.farAway === 0 && details.left === 0);

// In the menu nothing is calculated or drawn, until somebody drives on.
const rest = await page.evaluate(async () => {
  const bench = window.bench,
    wait = (ms) => new Promise((r) => setTimeout(r, ms));
  bench.changeCar('bean');
  bench.unfreeze();
  const count = async (ms) => {
    const a = bench.render.frames,
      t = bench.time;
    await wait(ms);
    return [bench.render.frames - a, Number((bench.time - t).toFixed(2))];
  };
  const log = { driving: await count(700) };
  bench.pause();
  await wait(200);
  log.paused = await count(1500);
  log.audio = bench.audioState;
  const saved = JSON.parse(localStorage.getItem('honk-city')).stats.repairs;
  log.saved = saved > 0 && saved === bench.save.stats.repairs;
  return log;
});
await page.keyboard.press('ArrowDown');
await page.keyboard.press('ArrowUp');
rest.keys = await page.evaluate(() => [
  window.bench.audioState,
  document.querySelector('.focus')?.textContent,
  window.bench.loopAwake,
]);
await shot('menu');
await page.keyboard.press('Enter');
rest.again = await page.evaluate(async () => {
  const bench = window.bench,
    a = bench.render.frames;
  await new Promise((r) => setTimeout(r, 600));
  return [bench.playing, bench.render.frames - a, bench.audioState];
});
say('pause', JSON.stringify(rest));
assert(
  rest.driving[0] > 10 && rest.paused[0] === 0 && rest.paused[1] === 0 && rest.audio === 'suspended' && rest.saved,
);
assert(
  rest.keys[0] === 'suspended' &&
    rest.keys[2] === false &&
    rest.again[0] &&
    rest.again[1] > 10 &&
    rest.again[2] === 'running',
);
// The news after an update: once for somebody who has played before, never for a new player.
await page.addInitScript(() => {
  const next = sessionStorage.getItem('save-before-loading');
  if (next === null) return;
  sessionStorage.removeItem('save-before-loading');
  localStorage.clear();
  if (next) localStorage.setItem('honk-city', next);
});
const visit = async (save) => {
  if (save !== undefined) await page.evaluate((s) => sessionStorage.setItem('save-before-loading', s), save);
  await page.reload();
  await page.waitForFunction(() => window.bench && !document.querySelector('#loading'));
  return page.locator('.screen h1, .screen h2').first().textContent();
};
const press = async (key) => {
  await page.keyboard.press(key);
  await page.evaluate(() => window.bench.tick());
};
assert.equal(await visit(''), 'HonkCity', 'a new player sees the title');
assert.match(await visit('{"version":1,"money":12}'), /What’s new/, 'an old player sees the news');
await shot('news');
await press('ArrowRight');
await press('ArrowRight');
await press('Enter');
const older = await page.evaluate(async () => (await import('/src/rules/releases.ts')).RELEASES[1].version);
assert.equal(await page.locator('.screen .btn.on').textContent(), older, 'older news with the keys only');
await press('Escape');
assert.match(await page.locator('.screen h1').textContent(), /Honk/, 'the title comes after the news');
await shot('news-title');
assert.equal(await visit(), 'HonkCity', 'the news comes only once');
await page.evaluate(() => {
  window.bench.play();
  window.bench.tick();
  window.bench.pause();
});
await page.getByText('What’s new').click();
assert.match(await page.locator('.screen h2').textContent(), /What’s new/, 'the menu has the news too');
await shot('news-menu');
say('news good');
assert.deepEqual(errors, []);
console.log('All good');
await close();
